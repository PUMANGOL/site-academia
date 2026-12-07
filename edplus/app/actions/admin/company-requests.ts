"use server";

import { asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
	companyRequests,
	requestEvents,
	user,
	type CompanyRequestStatus,
	type LeadOutcome,
	type RequestEventData,
	type RequestEventType,
} from "@/db/schema";
import { assertPermission, type BackofficeSession } from "@/lib/admin-auth";
import { logAudit, type AuditEntry } from "@/lib/audit";
import { isLeadOutcome, leadCompany, leadOutcomeLabels } from "@/lib/leads";
import { ROLE_LABELS, can, rolesWith } from "@/lib/permissions";
import { companyRequestStatusLabels } from "@/lib/reports";
import { ActionError, actionFailure, isRecord, isUuid, quoted, type ActionResult, type Tx } from "./shared";

// Tratamento dos pedidos recebidos pelo site (SPEC, secção 2):
// - first_response_at fica com a data da primeira vez que a equipa muda o estado,
//   atribui um responsável ou regista um resultado;
// - closed_at é preenchido ao fechar e limpo ao reabrir;
// - handled_by é sempre a última pessoa que alterou o pedido;
// - cada alteração deixa um registo em request_events (a cronologia do pedido).
// Duas regras mantêm os indicadores coerentes: registar um resultado fecha o pedido,
// e reabrir um pedido fechado limpa o resultado (o anterior fica na cronologia).

const STATUSES: CompanyRequestStatus[] = ["new", "in_progress", "closed"];
const NOTE_MAX = 4000;
const REASON_MAX = 1000;
const BULK_MAX = 200;

function isStatus(value: unknown): value is CompanyRequestStatus {
	return STATUSES.includes(value as CompanyRequestStatus);
}

type RequestRow = typeof companyRequests.$inferSelect;

// O que se pede para alterar. Um campo em falta (undefined) não é tocado.
type RequestChange = {
	status?: CompanyRequestStatus;
	assignedTo?: string | null;
	outcome?: { value: LeadOutcome | null; reason: string | null };
	note?: string;
	// Campo antigo "Notas internas" do modal da listagem (texto único, substituído).
	internalNotes?: string | null;
};

type TimelineEvent = { type: RequestEventType; data: RequestEventData };

// Quem fez o pedido, para as frases do registo de actividade.
function requesterOf(row: RequestRow) {
	return leadCompany(row.companyName) ?? row.contactName;
}

const assigneeRolesLabel = rolesWith("leads.manage")
	.map((role) => ROLE_LABELS[role])
	.join(" ou ");

// Só quem pode tratar pedidos pode ser responsável por um.
async function loadAssignee(tx: Tx, userId: string) {
	const [row] = await tx
		.select({ id: user.id, name: user.name, role: user.role, banned: user.banned })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	if (!row) throw new ActionError("Utilizador não encontrado.", "assignedTo");
	if (!can(row.role, "leads.manage")) {
		throw new ActionError(
			`${row.name} não pode ser responsável por pedidos: só contas com o perfil ${assigneeRolesLabel}.`,
			"assignedTo"
		);
	}
	if (row.banned) throw new ActionError(`A conta de ${row.name} está bloqueada.`, "assignedTo");
	return row;
}

async function userNames(tx: Tx, ids: (string | null)[]) {
	const wanted = [...new Set(ids.filter((id): id is string => !!id))];
	if (!wanted.length) return new Map<string, string>();
	const rows = await tx.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, wanted));
	return new Map(rows.map((row) => [row.id, row.name]));
}

// Aplica uma alteração a um pedido já bloqueado (SELECT ... FOR UPDATE) e grava a
// cronologia. Devolve os registos criados; lista vazia = nada mudou.
async function applyChange(
	tx: Tx,
	session: BackofficeSession,
	row: RequestRow,
	change: RequestChange,
	names: Map<string, string>
): Promise<TimelineEvent[]> {
	const now = new Date();
	const set: Partial<typeof companyRequests.$inferInsert> = {};
	const events: TimelineEvent[] = [];
	// Conta como primeira resposta da equipa?
	let responded = false;
	let nextStatus = change.status;
	let outcome = row.outcome;

	if (change.outcome !== undefined) {
		const value = change.outcome.value;
		const reason = value ? change.outcome.reason : null;
		if (value !== row.outcome || reason !== row.outcomeReason) {
			set.outcome = value;
			set.outcomeReason = reason;
			outcome = value;
			events.push({ type: "outcome", data: { outcome: value, reason, previous: row.outcome } });
			if (value) {
				responded = true;
				// Um pedido com resultado está concluído.
				nextStatus ??= "closed";
			}
		}
	}

	if (nextStatus !== undefined && nextStatus !== row.status) {
		set.status = nextStatus;
		events.push({ type: "status", data: { from: row.status, to: nextStatus } });
		responded = true;
		if (nextStatus === "closed") {
			set.closedAt = now;
		} else if (row.status === "closed") {
			set.closedAt = null;
			// Reabrir: o resultado deixa de valer.
			if (outcome) {
				set.outcome = null;
				set.outcomeReason = null;
				events.push({ type: "outcome", data: { outcome: null, reason: null, previous: outcome, reopened: true } });
			}
		}
	}

	if (change.assignedTo !== undefined && change.assignedTo !== row.assignedTo) {
		set.assignedTo = change.assignedTo;
		events.push({
			type: "assigned",
			data: {
				from: row.assignedTo,
				to: change.assignedTo,
				fromName: row.assignedTo ? (names.get(row.assignedTo) ?? null) : null,
				toName: change.assignedTo ? (names.get(change.assignedTo) ?? null) : null,
			},
		});
		if (change.assignedTo) responded = true;
	}

	if (change.note) {
		events.push({ type: "note", data: { text: change.note } });
	}

	if (change.internalNotes !== undefined && change.internalNotes !== row.internalNotes) {
		set.internalNotes = change.internalNotes;
		if (change.internalNotes) {
			events.push({ type: "note", data: { text: change.internalNotes, field: "internal_notes" } });
		}
	}

	if (!events.length && !Object.keys(set).length) return [];

	set.handledBy = session.user.id;
	if (responded && !row.firstResponseAt) set.firstResponseAt = now;
	await tx.update(companyRequests).set(set).where(eq(companyRequests.id, row.id));

	if (events.length) {
		await tx.insert(requestEvents).values(
			events.map((event, index) => ({
				requestId: row.id,
				actorId: session.user.id,
				actorName: session.user.name.slice(0, 180),
				type: event.type,
				data: event.data,
				// Um milissegundo de diferença mantém a ordem dos registos da mesma acção.
				createdAt: new Date(now.getTime() + index),
			}))
		);
	}
	return events;
}

// Frase do registo de actividade para cada registo da cronologia.
function auditEntryFor(row: RequestRow, event: TimelineEvent): AuditEntry {
	const who = requesterOf(row);
	const base = { entityType: "lead" as const, entityId: row.id, metadata: { ...event.data, kind: row.kind } };
	switch (event.type) {
		case "status":
			return {
				...base,
				action: "lead.status",
				summary: `Alterou o estado do pedido de ${who} de ${quoted(companyRequestStatusLabels[String(event.data.from)])} para ${quoted(companyRequestStatusLabels[String(event.data.to)])}.`,
			};
		case "assigned":
			return {
				...base,
				action: "lead.assign",
				summary: event.data.to
					? `Atribuiu o pedido de ${who} a ${event.data.toName ?? "outro utilizador"}.`
					: `Retirou o responsável do pedido de ${who}.`,
			};
		case "outcome":
			return {
				...base,
				action: "lead.outcome",
				summary: event.data.outcome
					? `Registou o resultado ${quoted(leadOutcomeLabels[event.data.outcome as LeadOutcome])} no pedido de ${who}.`
					: `Limpou o resultado do pedido de ${who}.`,
			};
		default:
			return {
				...base,
				action: "lead.note",
				// O texto da nota fica na cronologia do pedido, não no registo de actividade.
				metadata: { kind: row.kind },
				summary: `Adicionou uma nota ao pedido de ${who}.`,
			};
	}
}

function revalidateRequests() {
	// "layout": a listagem, a página de cada pedido e o contador do menu lateral.
	revalidatePath("/backoffice", "layout");
}

// Altera um pedido dentro de uma transacção, com cronologia e registo de actividade.
async function changeRequest(session: BackofficeSession, id: string, change: RequestChange) {
	await db.transaction(async (tx) => {
		const [row] = await tx.select().from(companyRequests).where(eq(companyRequests.id, id)).for("update").limit(1);
		if (!row) throw new ActionError("Pedido não encontrado.");

		if (change.assignedTo) await loadAssignee(tx, change.assignedTo);
		const names = await userNames(tx, [row.assignedTo, change.assignedTo ?? null]);

		const events = await applyChange(tx, session, row, change, names);
		for (const event of events) {
			await logAudit(session, auditEntryFor(row, event), tx);
		}
	});
	revalidateRequests();
}

function assertRequestId(id: unknown): asserts id is string {
	if (!isUuid(id)) throw new ActionError("Pedido inválido.");
}

// Muda o estado. Fechar preenche closed_at; reabrir limpa-o (e limpa o resultado).
export async function setRequestStatus(id: string, status: CompanyRequestStatus): Promise<ActionResult> {
	try {
		const session = await assertPermission("leads.manage");
		assertRequestId(id);
		if (!isStatus(status)) throw new ActionError("Estado inválido.", "status");
		await changeRequest(session, id, { status });
		return { ok: true };
	} catch (error) {
		return actionFailure("setRequestStatus", error, "Não foi possível alterar o estado do pedido.");
	}
}

// Atribui o pedido a um responsável (userId = null retira o responsável).
export async function assignRequest(id: string, userId: string | null): Promise<ActionResult> {
	try {
		const session = await assertPermission("leads.manage");
		assertRequestId(id);
		if (userId !== null && (typeof userId !== "string" || !userId || userId.length > 80)) {
			throw new ActionError("Utilizador inválido.", "assignedTo");
		}
		await changeRequest(session, id, { assignedTo: userId });
		return { ok: true };
	} catch (error) {
		return actionFailure("assignRequest", error, "Não foi possível atribuir o pedido.");
	}
}

// Regista o resultado comercial (com motivo opcional) e fecha o pedido; outcome = null limpa-o.
export async function setRequestOutcome(
	id: string,
	outcome: LeadOutcome | null,
	reason?: string
): Promise<ActionResult> {
	try {
		const session = await assertPermission("leads.manage");
		assertRequestId(id);
		if (outcome !== null && !isLeadOutcome(outcome)) throw new ActionError("Resultado inválido.", "outcome");
		const cleanReason = typeof reason === "string" ? reason.trim().slice(0, REASON_MAX) : "";
		await changeRequest(session, id, { outcome: { value: outcome, reason: cleanReason || null } });
		return { ok: true };
	} catch (error) {
		return actionFailure("setRequestOutcome", error, "Não foi possível registar o resultado do pedido.");
	}
}

// Acrescenta uma nota à cronologia do pedido.
export async function addRequestNote(id: string, note: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("leads.manage");
		assertRequestId(id);
		const text = typeof note === "string" ? note.trim() : "";
		if (!text) throw new ActionError("Escreva a nota.", "note");
		if (text.length > NOTE_MAX) throw new ActionError(`A nota não pode ter mais de ${NOTE_MAX} caracteres.`, "note");
		await changeRequest(session, id, { note: text });
		return { ok: true };
	} catch (error) {
		return actionFailure("addRequestNote", error, "Não foi possível guardar a nota.");
	}
}

export type BulkRequestChange = {
	status?: CompanyRequestStatus;
	// undefined = não mexe; null = retira o responsável.
	assignedTo?: string | null;
};

// Altera o estado e/ou o responsável de vários pedidos de uma vez (tudo ou nada).
// `updated` é o número de pedidos que mudaram de facto.
export async function bulkUpdateRequests(
	ids: string[],
	change: BulkRequestChange
): Promise<ActionResult<{ updated: number }>> {
	try {
		const session = await assertPermission("leads.manage");
		if (!Array.isArray(ids) || !ids.length) throw new ActionError("Seleccione pelo menos um pedido.");
		if (ids.length > BULK_MAX) throw new ActionError(`Seleccione no máximo ${BULK_MAX} pedidos de cada vez.`);
		if (!ids.every(isUuid)) throw new ActionError("Pedido inválido.");
		if (!isRecord(change)) throw new ActionError("Dados inválidos.");

		const { status, assignedTo } = change;
		if (status !== undefined && !isStatus(status)) throw new ActionError("Estado inválido.", "status");
		if (
			assignedTo !== undefined &&
			assignedTo !== null &&
			(typeof assignedTo !== "string" || !assignedTo || assignedTo.length > 80)
		) {
			throw new ActionError("Utilizador inválido.", "assignedTo");
		}
		if (status === undefined && assignedTo === undefined) {
			throw new ActionError("Escolha o estado ou o responsável a aplicar.");
		}
		const uniqueIds = [...new Set(ids.map((id) => id.toLowerCase()))];

		const updated = await db.transaction(async (tx) => {
			// Sempre pela mesma ordem, para duas alterações em conjunto não se bloquearem uma à outra.
			const rows = await tx
				.select()
				.from(companyRequests)
				.where(inArray(companyRequests.id, uniqueIds))
				.orderBy(asc(companyRequests.id))
				.for("update");
			if (rows.length !== uniqueIds.length) throw new ActionError("Há pedidos seleccionados que já não existem.");

			const assignee = assignedTo ? await loadAssignee(tx, assignedTo) : null;
			const names = await userNames(tx, [...rows.map((row) => row.assignedTo), assignedTo ?? null]);

			const changedIds: string[] = [];
			for (const row of rows) {
				const events = await applyChange(tx, session, row, { status, assignedTo }, names);
				if (events.length) changedIds.push(row.id);
			}
			if (!changedIds.length) return 0;

			const parts: string[] = [];
			if (status !== undefined) parts.push(`estado ${quoted(companyRequestStatusLabels[status])}`);
			if (assignedTo !== undefined) {
				parts.push(assignee ? `responsável ${assignee.name}` : "sem responsável");
			}
			await logAudit(
				session,
				{
					action: "lead.bulk",
					entityType: "lead",
					summary:
						changedIds.length === 1
							? `Alterou 1 pedido em conjunto: ${parts.join(", ")}.`
							: `Alterou ${changedIds.length} pedidos em conjunto: ${parts.join(", ")}.`,
					metadata: { ids: changedIds, status: status ?? null, assignedTo: assignedTo ?? null },
				},
				tx
			);
			return changedIds.length;
		});
		revalidateRequests();
		return { ok: true, updated };
	} catch (error) {
		return actionFailure("bulkUpdateRequests", error, "Não foi possível alterar os pedidos.");
	}
}

// Usado pelo modal da listagem de pedidos: estado e "Notas internas" num só passo.
// O estado segue as regras de setRequestStatus; as notas substituem o texto guardado
// e ficam também na cronologia.
export async function updateCompanyRequest(
	id: string,
	input: { status: CompanyRequestStatus; internalNotes: string }
): Promise<ActionResult> {
	try {
		const session = await assertPermission("leads.manage");
		assertRequestId(id);
		if (!isRecord(input)) throw new ActionError("Dados inválidos.");
		if (!isStatus(input.status)) throw new ActionError("Estado inválido.", "status");
		const notes = typeof input.internalNotes === "string" ? input.internalNotes.trim().slice(0, NOTE_MAX) : "";
		await changeRequest(session, id, { status: input.status, internalNotes: notes || null });
		return { ok: true };
	} catch (error) {
		return actionFailure("updateCompanyRequest", error, "Não foi possível actualizar o pedido.");
	}
}
