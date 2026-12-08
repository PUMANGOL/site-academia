"use server";

import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, emailJobs, user } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { EMAIL_PRIORITY } from "@/lib/mail/jobs";
import { enqueueEmail } from "@/lib/mail/queue";
import {
	NO_ASSIGNEE,
	REPORT_EXPORT_PERMISSION,
	canRequestReport,
	cleanReportFilters,
	describeKindFilter,
	describeOutcomeFilter,
	describePeriod,
	describeStatusFilter,
	isReportType,
	reportDefinitionMap,
	roleLabels,
	type ReportFilters,
	type ReportType,
} from "@/lib/reports";
import { ActionError, actionFailure, isRecord, quoted, type ActionResult } from "./shared";

const FILTER_KEYS = ["from", "to", "courseId", "status", "role", "kind", "outcome", "assignee"] as const;

// Os filtros vêm do browser: só seguem para a validação os campos conhecidos e em texto.
function stringFilters(input: unknown): ReportFilters {
	const filters: ReportFilters = {};
	if (!isRecord(input)) return filters;
	for (const key of FILTER_KEYS) {
		const value = input[key];
		if (typeof value === "string") filters[key] = value.slice(0, 100);
	}
	return filters;
}

async function describeFilters(type: ReportType, filters: ReportFilters) {
	const summary: string[] = [];
	if (filters.courseId) {
		const [course] = await db
			.select({ title: courses.title })
			.from(courses)
			.where(eq(courses.id, filters.courseId))
			.limit(1);
		if (!course) throw new ActionError("Programa não encontrado.", "courseId");
		summary.push(`Programa: ${course.title.pt}`);
	}
	const statusLine = describeStatusFilter(type, filters.status);
	if (statusLine) summary.push(statusLine);
	const kindLine = describeKindFilter(filters.kind);
	if (kindLine) summary.push(kindLine);
	const outcomeLine = describeOutcomeFilter(filters.outcome);
	if (outcomeLine) summary.push(outcomeLine);
	if (filters.assignee === NO_ASSIGNEE) {
		summary.push("Responsável: Sem responsável");
	} else if (filters.assignee) {
		// O nome entra no resumo (e-mail, folha, "os meus pedidos"); o id fica nos filtros.
		const [person] = await db
			.select({ name: user.name })
			.from(user)
			.where(eq(user.id, filters.assignee))
			.limit(1);
		if (!person) throw new ActionError("Responsável não encontrado.", "assignee");
		summary.push(`Responsável: ${person.name}`);
	}
	if (filters.role) summary.push(`Perfil: ${roleLabels[filters.role]}`);
	return summary;
}

// Coloca o relatório na fila de e-mails: o worker gera o Excel e envia-o para o e-mail de
// quem o pediu. Exige reports.export e a permissão de consulta dos dados do relatório
// (lib/reports.ts, reportPermissions): pedidos -> leads.view, inscrições -> enrolments.view,
// cursos -> courses.view, utilizadores -> users.view.
export async function requestReport(
	type: ReportType,
	input: ReportFilters
): Promise<ActionResult<{ email: string; duplicate: boolean }>> {
	try {
		const session = await assertPermission(REPORT_EXPORT_PERMISSION);
		if (!isReportType(type)) throw new ActionError("Tipo de relatório desconhecido.");
		if (!canRequestReport(session.user.role, type)) {
			throw new ActionError("O seu perfil não tem acesso aos dados deste relatório.");
		}

		let filters: ReportFilters;
		try {
			filters = cleanReportFilters(type, stringFilters(input));
		} catch (error) {
			// As mensagens de cleanReportFilters são escritas para o utilizador.
			throw new ActionError(error instanceof Error ? error.message : "Filtros inválidos.");
		}

		const filterSummary = await describeFilters(type, filters);
		const requestedAt = new Date();
		// O mesmo pedido, pela mesma pessoa, no mesmo minuto só gera um e-mail (duplo clique).
		const minute = requestedAt.toISOString().slice(0, 16);
		const queued = await enqueueEmail({
			template: "admin_report",
			to: session.user.email,
			payload: {
				name: session.user.name,
				report: type,
				filters,
				filterSummary,
				requestedAt: requestedAt.toISOString(),
				// O worker e a repetição do envio voltam a verificar o acesso desta conta.
				requestedBy: session.user.id,
			},
			priority: EMAIL_PRIORITY.normal,
			dedupeKey: `admin_report:${session.user.id}:${type}:${JSON.stringify(filters)}:${minute}`,
		});
		const duplicate = queued.length === 0;

		if (!duplicate) {
			const label = reportDefinitionMap.get(type)?.label ?? type;
			const details = [describePeriod(filters), ...filterSummary].join("; ");
			await logAudit(session, {
				action: "report.request",
				entityType: "report",
				entityId: type,
				summary: `Pediu o relatório ${quoted(label)} em Excel (${details}).`,
				metadata: { report: type, filters, emailJobId: queued[0].id },
			});
		}
		return { ok: true, email: session.user.email, duplicate };
	} catch (error) {
		return actionFailure("requestReport", error, "Não foi possível pedir o relatório.");
	}
}

export type ReportRequestRow = {
	id: string;
	report: ReportType;
	filterSummary: string[];
	// Filtros tal como foram pedidos (para pedir o mesmo relatório outra vez).
	filters: ReportFilters;
	status: "pending" | "processing" | "sent" | "failed";
	createdAt: string;
	sentAt: string | null;
};

// Últimos pedidos de relatório de quem está a ver (estado do envio, sem detalhes técnicos).
// Lança "Não autorizado." sem a permissão reports.view.
export async function listMyReportRequests(): Promise<ReportRequestRow[]> {
	const session = await assertPermission("reports.view");
	const rows = await db
		.select({
			id: emailJobs.id,
			payload: emailJobs.payload,
			status: emailJobs.status,
			createdAt: emailJobs.createdAt,
			sentAt: emailJobs.sentAt,
		})
		.from(emailJobs)
		.where(and(eq(emailJobs.template, "admin_report"), eq(emailJobs.to, session.user.email)))
		.orderBy(desc(emailJobs.createdAt))
		.limit(10);

	return rows.map((row) => {
		const payload = row.payload as { report: ReportType; filterSummary?: string[]; filters?: ReportFilters };
		return {
			id: row.id,
			report: payload.report,
			filterSummary: [
				...(payload.filters?.from || payload.filters?.to ? [describePeriod(payload.filters)] : []),
				...(payload.filterSummary ?? []),
			],
			filters: payload.filters ?? {},
			status: row.status,
			createdAt: row.createdAt.toISOString(),
			sentAt: row.sentAt?.toISOString() ?? null,
		};
	});
}
