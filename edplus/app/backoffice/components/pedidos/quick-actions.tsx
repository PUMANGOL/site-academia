"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { assignRequest, setRequestStatus } from "@/app/actions/admin/company-requests";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownLabel,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import type { LeadOutcome } from "@/db/schema/types";
import { OutcomeDialog, ReopenDialog, type DialogLead } from "./dialogs";
import { useLeadFeedback } from "./feedback";
import { leadStatusLabels } from "./parts";

// Acções rápidas de um pedido na lista (só o menu) e no quadro (botão de avançar + menu).
// Só é desenhado para quem tem leads.manage; a acção no servidor volta a verificar.

export type QuickLead = {
	id: string;
	contactName: string;
	kindLabel: string;
	status: CompanyRequestStatus;
	outcome: LeadOutcome | null;
	// Motivo já registado: o diálogo do resultado parte dele (sem ele, guardar apagava-o).
	outcomeReason: string | null;
	assigneeId: string | null;
};

export function LeadQuickActions({
	lead,
	me,
	detailHref,
	variant,
}: {
	lead: QuickLead;
	// Quem está em sessão, para "Atribuir a mim".
	me: { id: string; name: string };
	detailHref: string;
	variant: "row" | "card";
}) {
	const router = useRouter();
	const feedback = useLeadFeedback();
	const [pending, startTransition] = useTransition();
	const [error, setError] = useState("");
	const [dialog, setDialog] = useState<"close" | "reopen" | null>(null);
	const dialogLead: DialogLead = {
		id: lead.id,
		contactName: lead.contactName,
		isClosed: lead.status === "closed",
		outcome: lead.outcome,
		outcomeReason: lead.outcomeReason,
	};

	function done(message: string) {
		setError("");
		feedback.success(message);
		router.refresh();
	}

	function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, message: string) {
		setError("");
		feedback.clear();
		startTransition(async () => {
			const result = await action();
			if (!result.ok) {
				setError(result.error);
				return;
			}
			done(message);
		});
	}

	const moveTo = (status: Exclude<CompanyRequestStatus, "closed">) =>
		run(
			() => setRequestStatus(lead.id, status),
			`Pedido de ${lead.contactName} passou para «${leadStatusLabels[status]}».`
		);
	const assignToMe = () => run(() => assignRequest(lead.id, me.id), `Pedido de ${lead.contactName} atribuído a si.`);
	const unassign = () => run(() => assignRequest(lead.id, null), `Pedido de ${lead.contactName} ficou sem responsável.`);

	// O passo seguinte mais provável fica à vista no cartão do quadro.
	const next =
		lead.status === "new"
			? { label: "Iniciar tratamento", icon: "ph-play", onClick: () => moveTo("in_progress") }
			: lead.status === "in_progress"
				? { label: "Fechar…", icon: "ph-check", onClick: () => setDialog("close") }
				: { label: "Reabrir…", icon: "ph-arrow-counter-clockwise", onClick: () => setDialog("reopen") };

	return (
		<div className={variant === "card" ? "bo-pedidos-quick is-card" : "bo-pedidos-quick"}>
			{variant === "card" ? (
				<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-outline admin-btn-sm" onClick={next.onClick} disabled={pending}>
					<i className={`ph ${next.icon}`} aria-hidden />
					{/* O texto vai num <span>: sem ele o kit trata o botão como só de ícone. */}
					<span>{pending ? "A guardar…" : next.label}</span>
					<span className="sr-only"> — pedido de {lead.contactName}</span>
				</button>
			) : null}

			<AdminDropdown
				label={`Acções do pedido de ${lead.contactName}`}
				trigger={
					<button
						type="button"
						className="admin-btn admin-btn-ghost admin-btn-sm admin-btn-icon"
						aria-label={`Mais acções para o pedido de ${lead.contactName}`}
						disabled={pending}
					>
						<i className="ph ph-dots-three-vertical" aria-hidden />
					</button>
				}
			>
				<AdminDropdownLabel title={lead.contactName} subtitle={lead.kindLabel} />
				<AdminDropdownSeparator />
				<AdminDropdownItem href={detailHref}>
					<i className="ph ph-arrow-square-out" aria-hidden />
					Abrir o pedido
				</AdminDropdownItem>
				{lead.assigneeId !== me.id ? (
					<AdminDropdownItem onSelect={assignToMe}>
						<i className="ph ph-user-plus" aria-hidden />
						Atribuir a mim
					</AdminDropdownItem>
				) : null}
				{lead.assigneeId ? (
					<AdminDropdownItem onSelect={unassign}>
						<i className="ph ph-user-minus" aria-hidden />
						Retirar o responsável
					</AdminDropdownItem>
				) : null}
				<AdminDropdownSeparator />
				{lead.status !== "new" && lead.status !== "closed" ? (
					<AdminDropdownItem onSelect={() => moveTo("new")}>
						<i className="ph ph-arrow-left" aria-hidden />
						Mover para «Novo»
					</AdminDropdownItem>
				) : null}
				{lead.status === "new" ? (
					<AdminDropdownItem onSelect={() => moveTo("in_progress")}>
						<i className="ph ph-play" aria-hidden />
						Mover para «Em tratamento»
					</AdminDropdownItem>
				) : null}
				{lead.status === "closed" ? (
					<>
						<AdminDropdownItem onSelect={() => setDialog("close")}>
							<i className="ph ph-flag-checkered" aria-hidden />
							{lead.outcome ? "Alterar o resultado…" : "Registar o resultado…"}
						</AdminDropdownItem>
						<AdminDropdownItem onSelect={() => setDialog("reopen")}>
							<i className="ph ph-arrow-counter-clockwise" aria-hidden />
							Reabrir…
						</AdminDropdownItem>
					</>
				) : (
					<AdminDropdownItem onSelect={() => setDialog("close")}>
						<i className="ph ph-check" aria-hidden />
						Fechar (com ou sem resultado)…
					</AdminDropdownItem>
				)}
			</AdminDropdown>

			{error ? (
				<p className="bo-pedidos-quick-error" role="alert">
					<i className="ph ph-warning-circle" aria-hidden />
					{error}
				</p>
			) : null}

			{dialog === "close" ? (
				<OutcomeDialog open onClose={() => setDialog(null)} lead={dialogLead} onDone={done} />
			) : null}
			{dialog === "reopen" ? (
				<ReopenDialog open onClose={() => setDialog(null)} lead={dialogLead} onDone={done} />
			) : null}
		</div>
	);
}
