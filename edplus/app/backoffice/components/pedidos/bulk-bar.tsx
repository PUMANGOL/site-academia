"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { bulkUpdateRequests, type BulkRequestChange } from "@/app/actions/admin/company-requests";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert } from "@/app/backoffice/components/ui";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import { useLeadFeedback } from "./feedback";
import { leadStatusLabels } from "./parts";

// Faixa das acções em lote da lista: atribuir um responsável e/ou mudar o estado dos
// pedidos seleccionados. Lê as caixas de selecção da tabela do mesmo cartão (campo "ids").

const KEEP = "";
const NOBODY = "none";
const STATUSES: CompanyRequestStatus[] = ["new", "in_progress", "closed"];

type StaffOption = { id: string; name: string };

const plural = (count: number) => (count === 1 ? "1 pedido" : `${count} pedidos`);

export function LeadBulkBar({ staff, name = "ids" }: { staff: readonly StaffOption[]; name?: string }) {
	const router = useRouter();
	const feedback = useLeadFeedback();
	const fieldId = useId();
	const anchor = useRef<HTMLDivElement>(null);
	const [pending, startTransition] = useTransition();
	const [ids, setIds] = useState<string[]>([]);
	const [assignee, setAssignee] = useState(KEEP);
	const [status, setStatus] = useState<CompanyRequestStatus | "">(KEEP);
	const [confirming, setConfirming] = useState(false);
	const [error, setError] = useState("");

	const boxes = () => {
		const card = anchor.current?.closest(".bo-table-card");
		return card ? [...card.querySelectorAll<HTMLInputElement>(`tbody input[type="checkbox"][name="${name}"]`)] : [];
	};

	useEffect(() => {
		const card = anchor.current?.closest(".bo-table-card");
		if (!card) return;
		const read = () =>
			setIds(
				[...card.querySelectorAll<HTMLInputElement>(`tbody input[type="checkbox"][name="${name}"]`)]
					.filter((box) => box.checked)
					.map((box) => box.value)
			);
		card.addEventListener("change", read);
		read();
		return () => card.removeEventListener("change", read);
	}, [name]);

	function clearSelection() {
		const all = boxes();
		all.forEach((box) => {
			box.checked = false;
		});
		// A caixa "seleccionar tudo" e o realce das linhas acertam-se com este evento.
		all[0]?.dispatchEvent(new Event("change", { bubbles: true }));
		setIds([]);
	}

	const hasChange = assignee !== KEEP || status !== KEEP;
	const assigneeName =
		assignee === NOBODY ? "sem responsável" : (staff.find((person) => person.id === assignee)?.name ?? "");

	function apply() {
		const change: BulkRequestChange = {};
		if (status !== KEEP) change.status = status;
		if (assignee !== KEEP) change.assignedTo = assignee === NOBODY ? null : assignee;
		setError("");
		startTransition(async () => {
			const result = await bulkUpdateRequests(ids, change);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			const unchanged = ids.length - result.updated;
			feedback.success(
				result.updated === 0
					? "Nada mudou: os pedidos seleccionados já estavam assim."
					: `${plural(result.updated)} ${result.updated === 1 ? "alterado" : "alterados"}${
							unchanged > 0 ? ` (${unchanged === 1 ? "1 já estava" : `${unchanged} já estavam`} assim)` : ""
						}.`
			);
			setConfirming(false);
			setAssignee(KEEP);
			setStatus(KEEP);
			clearSelection();
			router.refresh();
		});
	}

	return (
		<div ref={anchor}>
			{ids.length > 0 ? (
				<div className="bo-bulk-bar bo-pedidos-bulk" role="group" aria-label="Alterar os pedidos seleccionados">
					<strong className="bo-pedidos-bulk-count" role="status">
						{plural(ids.length)} {ids.length === 1 ? "seleccionado" : "seleccionados"}
					</strong>
					<div className="bo-pedidos-bulk-field">
						<label htmlFor={`${fieldId}-responsavel`}>Responsável</label>
						<select
							id={`${fieldId}-responsavel`}
							className="admin-input admin-input-sm form-select"
							value={assignee}
							onChange={(event) => setAssignee(event.target.value)}
							disabled={pending}
						>
							<option value={KEEP}>Não alterar</option>
							{staff.map((person) => (
								<option key={person.id} value={person.id}>
									{person.name}
								</option>
							))}
							<option value={NOBODY}>Sem responsável</option>
						</select>
					</div>
					<div className="bo-pedidos-bulk-field">
						<label htmlFor={`${fieldId}-estado`}>Estado</label>
						<select
							id={`${fieldId}-estado`}
							className="admin-input admin-input-sm form-select"
							value={status}
							onChange={(event) => setStatus(event.target.value as CompanyRequestStatus | "")}
							disabled={pending}
						>
							<option value={KEEP}>Não alterar</option>
							{STATUSES.map((value) => (
								<option key={value} value={value}>
									{leadStatusLabels[value]}
								</option>
							))}
						</select>
					</div>
					<div className="bo-cluster">
						<button
							type="button"
							className="admin-btn admin-btn-primary admin-btn-sm"
							onClick={() => {
								setError("");
								setConfirming(true);
							}}
							disabled={!hasChange || pending}
						>
							Aplicar
						</button>
						<button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={clearSelection} disabled={pending}>
							Limpar selecção
						</button>
					</div>
					{!hasChange ? (
						<span className="bo-pedidos-bulk-hint">Escolha o responsável, o estado ou ambos.</span>
					) : null}
				</div>
			) : null}

			{confirming ? (
				<AdminModal
					open
					onClose={pending ? () => {} : () => setConfirming(false)}
					title={`Alterar ${plural(ids.length)}?`}
					size="sm"
					footer={
						<>
							<button
								type="button"
								className="admin-btn admin-btn-outline"
								onClick={() => setConfirming(false)}
								disabled={pending}
							>
								Cancelar
							</button>
							<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-primary" onClick={apply} disabled={pending}>
								{pending ? "A aplicar…" : "Aplicar"}
							</button>
						</>
					}
				>
					<div className="bo-stack-sm">
						<ul className="bo-pedidos-bulk-summary">
							{assignee !== KEEP ? (
								<li>
									Responsável: <strong>{assigneeName}</strong>
								</li>
							) : null}
							{status !== KEEP ? (
								<li>
									Estado: <strong>{leadStatusLabels[status]}</strong>
								</li>
							) : null}
						</ul>
						{status === "closed" ? (
							<p className="bo-muted bo-text-13">
								Os pedidos ficam fechados sem resultado. O resultado (ganho, perdido ou não qualificado) regista-se
								em cada pedido.
							</p>
						) : null}
						{status === "new" || status === "in_progress" ? (
							<p className="bo-muted bo-text-13">
								Os pedidos que estiverem fechados são reabertos e o resultado que tinham deixa de valer (fica na
								cronologia).
							</p>
						) : null}
						<p className="bo-muted bo-text-13">
							A alteração aplica-se a todos ou a nenhum: se um pedido já não existir, nada é alterado.
						</p>
						{error ? <Alert tone="danger">{error}</Alert> : null}
					</div>
				</AdminModal>
			) : null}
		</div>
	);
}
