"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
	addRequestNote,
	assignRequest,
	setRequestOutcome,
	setRequestStatus,
} from "@/app/actions/admin/company-requests";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, Field } from "@/app/backoffice/components/ui";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import type { LeadOutcome } from "@/db/schema/types";
import { leadOutcomeLabels } from "@/lib/leads";
import { OutcomeDialog, ReopenDialog, type DialogLead } from "./dialogs";
import { leadStatusLabels } from "./parts";

// Acções da página de um pedido (só para quem tem leads.manage): responsável, estado,
// resultado e notas. Cada bloco mostra o seu estado de espera e o seu erro; o aviso de
// sucesso é comum e fica no topo do painel.

type ActionOutcome = { ok: true } | { ok: false; error: string };

export type ActionLead = {
	id: string;
	contactName: string;
	status: CompanyRequestStatus;
	outcome: LeadOutcome | null;
	outcomeReason: string | null;
	assigneeId: string | null;
	assigneeName: string | null;
};

const NOBODY = "";

export function LeadActions({
	lead,
	staff,
	me,
}: {
	lead: ActionLead;
	// Quem pode ser responsável (contas activas com o perfil Administrador ou Gestor comercial).
	staff: readonly { id: string; name: string; roleLabel: string }[];
	me: { id: string };
}) {
	const router = useRouter();
	const id = useId();
	const [pending, startTransition] = useTransition();
	const [busy, setBusy] = useState<"assign" | "status" | "clear" | null>(null);
	const [message, setMessage] = useState("");
	const [errors, setErrors] = useState<{ assign?: string; status?: string }>({});
	const [chosen, setChosen] = useState(lead.assigneeId ?? NOBODY);
	const [dialog, setDialog] = useState<"outcome" | "reopen" | "clear" | null>(null);

	const dialogLead: DialogLead = {
		id: lead.id,
		contactName: lead.contactName,
		isClosed: lead.status === "closed",
		outcome: lead.outcome,
		outcomeReason: lead.outcomeReason,
	};
	// O responsável actual pode já não estar na lista (mudou de perfil ou foi bloqueado).
	const currentMissing = lead.assigneeId !== null && !staff.some((person) => person.id === lead.assigneeId);
	const assignChanged = chosen !== (lead.assigneeId ?? NOBODY);

	function done(text: string) {
		setMessage(text);
		setErrors({});
		router.refresh();
	}

	function run(block: "assign" | "status", action: () => Promise<ActionOutcome>, text: string, after?: () => void) {
		setMessage("");
		setErrors({});
		setBusy(block);
		startTransition(async () => {
			const result = await action();
			setBusy(null);
			if (!result.ok) {
				setErrors({ [block]: result.error });
				return;
			}
			after?.();
			done(text);
		});
	}

	const assign = (userId: string | null) =>
		run(
			"assign",
			() => assignRequest(lead.id, userId),
			userId === null
				? "O pedido ficou sem responsável."
				: userId === me.id
					? "O pedido está agora atribuído a si."
					: `Pedido atribuído a ${staff.find((person) => person.id === userId)?.name ?? "outra pessoa"}.`,
			() => setChosen(userId ?? NOBODY)
		);

	const moveTo = (status: CompanyRequestStatus) =>
		run("status", () => setRequestStatus(lead.id, status), `Estado alterado para «${leadStatusLabels[status]}».`);

	function clearOutcome() {
		setMessage("");
		setBusy("clear");
		startTransition(async () => {
			const result = await setRequestOutcome(lead.id, null);
			setBusy(null);
			if (!result.ok) {
				setErrors({ status: result.error });
				setDialog(null);
				return;
			}
			setDialog(null);
			done("Resultado retirado. O pedido continua fechado.");
		});
	}

	return (
		<div className="bo-pedidos-actions">
			<div aria-live="polite" aria-atomic="true">
				{message ? <Alert tone="success">{message}</Alert> : null}
			</div>

			<section className="bo-pedidos-action" aria-labelledby={`${id}-responsavel-titulo`}>
				<h3 id={`${id}-responsavel-titulo`} className="bo-pedidos-action-title">
					Atribuir responsável
				</h3>
				<Field
					label="Quem acompanha o pedido"
					htmlFor={`${id}-responsavel`}
					error={errors.assign}
					hint="Só contas activas com o perfil Administrador ou Gestor comercial."
				>
					<select
						id={`${id}-responsavel`}
						className="admin-input form-select"
						value={chosen}
						onChange={(event) => setChosen(event.target.value)}
						disabled={pending}
						aria-describedby={errors.assign ? `${id}-responsavel-erro` : `${id}-responsavel-ajuda`}
					>
						<option value={NOBODY}>Sem responsável</option>
						{currentMissing && lead.assigneeId ? (
							<option value={lead.assigneeId}>{lead.assigneeName ?? "Conta removida"} (já não trata pedidos)</option>
						) : null}
						{staff.map((person) => (
							<option key={person.id} value={person.id}>
								{person.name} — {person.roleLabel}
							</option>
						))}
					</select>
				</Field>
				<div className="bo-cluster">
					<button
						type="button"
						className="admin-btn admin-btn-outline admin-btn-sm"
						onClick={() => assign(chosen === NOBODY ? null : chosen)}
						disabled={pending || !assignChanged}
					>
						{busy === "assign" ? "A guardar…" : chosen === NOBODY && lead.assigneeId ? "Retirar o responsável" : "Atribuir"}
					</button>
					{lead.assigneeId !== me.id ? (
						<button
							type="button"
							className="admin-btn admin-btn-outline admin-btn-sm"
							onClick={() => assign(me.id)}
							disabled={pending}
						>
							<i className="ph ph-user-plus" aria-hidden />
							Atribuir a mim
						</button>
					) : null}
				</div>
			</section>

			<section className="bo-pedidos-action" aria-labelledby={`${id}-estado-titulo`}>
				<h3 id={`${id}-estado-titulo`} className="bo-pedidos-action-title">
					{lead.status === "closed" ? "Resultado e reabertura" : "Mudar estado e registar resultado"}
				</h3>
				<div className="bo-pedidos-action-buttons">
					{lead.status === "new" ? (
						<button
							type="button"
							className="admin-btn admin-btn-primary admin-btn-sm"
							onClick={() => moveTo("in_progress")}
							disabled={pending}
						>
							<i className="ph ph-play" aria-hidden />
							{busy === "status" ? "A guardar…" : "Iniciar tratamento"}
						</button>
					) : null}
					{lead.status !== "closed" ? (
						<button
							type="button"
							className={`admin-btn admin-btn-sm ${lead.status === "in_progress" ? "admin-btn-primary" : "admin-btn-outline"}`}
							onClick={() => setDialog("outcome")}
							disabled={pending}
						>
							<i className="ph ph-flag-checkered" aria-hidden />
							Registar resultado…
						</button>
					) : null}
					{lead.status === "in_progress" ? (
						<button
							type="button"
							className="admin-btn admin-btn-outline admin-btn-sm"
							onClick={() => moveTo("new")}
							disabled={pending}
						>
							<i className="ph ph-arrow-left" aria-hidden />
							{busy === "status" ? "A guardar…" : "Voltar a «Novo»"}
						</button>
					) : null}
					{lead.status === "closed" ? (
						<>
							<button
								type="button"
								className="admin-btn admin-btn-primary admin-btn-sm"
								onClick={() => setDialog("outcome")}
								disabled={pending}
							>
								<i className="ph ph-flag-checkered" aria-hidden />
								{lead.outcome ? "Alterar resultado…" : "Registar resultado…"}
							</button>
							<button
								type="button"
								className="admin-btn admin-btn-outline admin-btn-sm"
								onClick={() => setDialog("reopen")}
								disabled={pending}
							>
								<i className="ph ph-arrow-counter-clockwise" aria-hidden />
								Reabrir…
							</button>
							{lead.outcome ? (
								<button
									type="button"
									className="admin-btn admin-btn-ghost admin-btn-sm"
									onClick={() => setDialog("clear")}
									disabled={pending}
								>
									Retirar o resultado…
								</button>
							) : null}
						</>
					) : null}
				</div>
				{errors.status ? (
					<p className="bo-field-error" role="alert">
						<i className="ph ph-warning-circle" aria-hidden />
						{errors.status}
					</p>
				) : null}
				<p className="admin-help">
					{lead.status === "closed"
						? "Reabrir devolve o pedido a «Em tratamento» e o resultado deixa de valer (fica na cronologia)."
						: "Registar um resultado (ganho, perdido ou não qualificado) fecha o pedido. Também pode fechá-lo sem resultado."}
				</p>
			</section>

			{dialog === "outcome" ? (
				<OutcomeDialog open onClose={() => setDialog(null)} lead={dialogLead} onDone={done} />
			) : null}
			{dialog === "reopen" ? (
				<ReopenDialog open onClose={() => setDialog(null)} lead={dialogLead} onDone={done} />
			) : null}
			{dialog === "clear" && lead.outcome ? (
				<AdminModal
					open
					onClose={pending ? () => {} : () => setDialog(null)}
					title="Retirar o resultado?"
					size="sm"
					footer={
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={() => setDialog(null)} disabled={pending}>
								Cancelar
							</button>
							<button type="button" className="admin-btn admin-btn-danger" onClick={clearOutcome} disabled={pending}>
								{busy === "clear" ? "A retirar…" : "Retirar o resultado"}
							</button>
						</>
					}
				>
					<p>
						O pedido de {lead.contactName} deixa de contar como <strong>{leadOutcomeLabels[lead.outcome].toLowerCase()}</strong>{" "}
						e continua fechado, sem resultado. O resultado anterior fica guardado na cronologia.
					</p>
				</AdminModal>
			) : null}
		</div>
	);
}

const NOTE_MAX = 4000;

// Nota para a equipa, acrescentada à cronologia do pedido.
export function LeadNoteForm({ leadId }: { leadId: string }) {
	const router = useRouter();
	const id = useId();
	const [pending, startTransition] = useTransition();
	const [note, setNote] = useState("");
	const [error, setError] = useState("");
	const [saved, setSaved] = useState(false);

	function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaved(false);
		if (!note.trim()) {
			setError("Escreva a nota.");
			return;
		}
		setError("");
		startTransition(async () => {
			const result = await addRequestNote(leadId, note);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setNote("");
			setSaved(true);
			router.refresh();
		});
	}

	return (
		<form className="bo-pedidos-note" onSubmit={submit} noValidate>
			<Field
				label="Adicionar nota"
				htmlFor={`${id}-nota`}
				error={error}
				hint={`Só a equipa vê as notas. Uma nota, só por si, não conta como primeira resposta. ${note.length}/${NOTE_MAX} caracteres.`}
			>
				<textarea
					id={`${id}-nota`}
					className={`admin-input${error ? " admin-input-error" : ""}`}
					rows={3}
					maxLength={NOTE_MAX}
					value={note}
					onChange={(event) => {
						setNote(event.target.value);
						setSaved(false);
						if (error) setError("");
					}}
					placeholder="Ex.: liguei às 10h, pede proposta com datas em Fevereiro."
					aria-invalid={error ? true : undefined}
					aria-describedby={error ? `${id}-nota-erro` : `${id}-nota-ajuda`}
					disabled={pending}
				/>
			</Field>
			<div className="bo-cluster">
				<button aria-busy={pending || undefined} type="submit" className="admin-btn admin-btn-outline admin-btn-sm" disabled={pending}>
					<i className="ph ph-note-pencil" aria-hidden />
					{pending ? "A guardar…" : "Guardar nota"}
				</button>
				<span role="status" className="bo-pedidos-saved">
					{saved ? (
						<>
							<i className="ph ph-check-circle" aria-hidden />
							Nota guardada na cronologia.
						</>
					) : null}
				</span>
			</div>
		</form>
	);
}
