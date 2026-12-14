"use client";

import { useId, useState, useTransition } from "react";
import { setRequestOutcome, setRequestStatus } from "@/app/actions/admin/company-requests";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, Field } from "@/app/backoffice/components/ui";
import type { LeadOutcome } from "@/db/schema/types";
import { LEAD_OUTCOMES, leadOutcomeLabels } from "@/lib/leads";

// Janelas das acções que precisam de explicação: fechar com resultado e reabrir.
// São usadas pela página do pedido e pelas acções rápidas da lista e do quadro.

const REASON_MAX = 1000;

const outcomeHints: Record<LeadOutcome, string> = {
	won: "O pedido deu origem a uma inscrição, a uma proposta aceite ou a outro negócio fechado.",
	lost: "Houve contacto, mas a pessoa ou a empresa não avançou.",
	unqualified: "Não era um pedido real: engano, teste, contacto repetido ou fora do âmbito da Academia.",
};

type OutcomeChoice = LeadOutcome | "none";

export type DialogLead = {
	id: string;
	contactName: string;
	isClosed: boolean;
	outcome: LeadOutcome | null;
	outcomeReason?: string | null;
};

// Regista o resultado (e fecha o pedido) ou fecha sem resultado.
export function OutcomeDialog({
	open,
	onClose,
	lead,
	onDone,
}: {
	open: boolean;
	onClose: () => void;
	lead: DialogLead;
	// Chamado depois de gravar, com a frase a mostrar a quem fez a acção.
	onDone: (message: string) => void;
}) {
	const id = useId();
	const [pending, startTransition] = useTransition();
	const [choice, setChoice] = useState<OutcomeChoice | "">(lead.outcome ?? "");
	const [reason, setReason] = useState(lead.outcomeReason ?? "");
	const [error, setError] = useState("");
	// Num pedido já fechado só faz sentido escolher um resultado; fechar sem resultado é para os abertos.
	const choices: OutcomeChoice[] = lead.isClosed ? LEAD_OUTCOMES : [...LEAD_OUTCOMES, "none"];
	const title = lead.isClosed ? (lead.outcome ? "Alterar o resultado" : "Registar o resultado") : "Fechar o pedido";

	function submit() {
		if (!choice) {
			setError("Escolha o resultado do pedido.");
			return;
		}
		setError("");
		startTransition(async () => {
			const result =
				choice === "none"
					? await setRequestStatus(lead.id, "closed")
					: await setRequestOutcome(lead.id, choice, reason);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			onDone(
				choice === "none"
					? `Pedido de ${lead.contactName} fechado sem resultado.`
					: lead.isClosed
						? `Resultado do pedido de ${lead.contactName}: ${leadOutcomeLabels[choice].toLowerCase()}.`
						: `Pedido de ${lead.contactName} fechado como ${leadOutcomeLabels[choice].toLowerCase()}.`
			);
			onClose();
		});
	}

	return (
		<AdminModal
			open={open}
			onClose={pending ? () => {} : onClose}
			title={title}
			description={
				lead.isClosed
					? `Pedido de ${lead.contactName}. O resultado anterior fica guardado na cronologia.`
					: `Pedido de ${lead.contactName}. Registar um resultado fecha o pedido.`
			}
			closeOnBackdrop={false}
			footer={
				<>
					<button type="button" className="admin-btn admin-btn-outline" onClick={onClose} disabled={pending}>
						Cancelar
					</button>
					<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-primary" onClick={submit} disabled={pending}>
						{pending ? "A guardar…" : lead.isClosed ? "Guardar resultado" : "Fechar o pedido"}
					</button>
				</>
			}
		>
			<div className="admin-form-stack">
				<fieldset className="bo-pedidos-choices">
					<legend className="admin-label">Resultado</legend>
					{choices.map((value, index) => (
						<label key={value} className="bo-pedidos-choice">
							<input
								type="radio"
								className="form-check-input"
								name={`${id}-resultado`}
								value={value}
								checked={choice === value}
								onChange={() => {
									setChoice(value);
									setError("");
									// O motivo guardado explica o resultado anterior: não passa, sem querer, para outro resultado.
									const stored = lead.outcomeReason ?? "";
									if (stored && value !== lead.outcome && reason === stored) setReason("");
									else if (stored && value === lead.outcome && !reason) setReason(stored);
								}}
								// O foco abre na opção marcada (o resultado já registado), para o leitor de
								// ecrã a anunciar e o Espaço não marcar outra sem querer; sem nenhuma, na primeira.
								data-autofocus={(choice ? value === choice : index === 0) ? true : undefined}
							/>
							<span>
								<strong>{value === "none" ? "Fechar sem resultado" : leadOutcomeLabels[value]}</strong>
								<span className="bo-pedidos-choice-hint">
									{value === "none"
										? "Para pedidos que só pediam informação (brochura, catálogo). Pode registar o resultado mais tarde."
										: outcomeHints[value]}
								</span>
							</span>
						</label>
					))}
				</fieldset>

				{choice && choice !== "none" ? (
					<Field
						label="Motivo ou nota sobre o resultado"
						htmlFor={`${id}-motivo`}
						hint={`Opcional. Fica visível no pedido e segue no Excel. ${reason.length}/${REASON_MAX} caracteres.`}
					>
						<textarea
							id={`${id}-motivo`}
							className="admin-input"
							rows={3}
							maxLength={REASON_MAX}
							value={reason}
							onChange={(event) => setReason(event.target.value)}
							aria-describedby={`${id}-motivo-ajuda`}
						/>
					</Field>
				) : null}

				{error ? <Alert tone="danger">{error}</Alert> : null}
			</div>
		</AdminModal>
	);
}

// Reabrir um pedido fechado: o resultado deixa de valer, por isso pede confirmação.
export function ReopenDialog({
	open,
	onClose,
	lead,
	onDone,
}: {
	open: boolean;
	onClose: () => void;
	lead: DialogLead;
	onDone: (message: string) => void;
}) {
	const [pending, startTransition] = useTransition();
	const [error, setError] = useState("");

	function submit() {
		setError("");
		startTransition(async () => {
			const result = await setRequestStatus(lead.id, "in_progress");
			if (!result.ok) {
				setError(result.error);
				return;
			}
			onDone(`Pedido de ${lead.contactName} reaberto: está de novo em tratamento.`);
			onClose();
		});
	}

	return (
		<AdminModal
			open={open}
			onClose={pending ? () => {} : onClose}
			title="Reabrir o pedido?"
			description={`Pedido de ${lead.contactName}.`}
			size="sm"
			footer={
				<>
					<button type="button" className="admin-btn admin-btn-outline" onClick={onClose} disabled={pending}>
						Cancelar
					</button>
					<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-primary" onClick={submit} disabled={pending}>
						{pending ? "A reabrir…" : "Reabrir"}
					</button>
				</>
			}
		>
			<div className="bo-stack-sm">
				<p>
					O pedido volta ao estado «Em tratamento» e a data de fecho é apagada.
					{lead.outcome ? (
						<>
							{" "}
							O resultado registado (<strong>{leadOutcomeLabels[lead.outcome]}</strong>) deixa de valer: fica
							guardado na cronologia, mas o pedido passa a contar como não fechado nos indicadores.
						</>
					) : null}
				</p>
				{error ? <Alert tone="danger">{error}</Alert> : null}
			</div>
		</AdminModal>
	);
}
