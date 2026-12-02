"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateCompanyRequest } from "@/app/actions/admin/company-requests";
import { requestReport } from "@/app/actions/admin/reports";
import AdminBadge from "@/app/backoffice/components/admin-badge";
import AdminModal from "@/app/backoffice/components/admin-modal";
import {
	AdminFilterBar,
	AdminFilterEmptyRow,
	AdminFilterSearch,
	AdminFilterSelect,
	matchesSearch,
} from "@/app/backoffice/components/admin-filters";
import type { CompanyRequestStatus, LeadKind } from "@/db/schema";
import { formatLeadParticipants, leadCompany, leadKindClass, leadKindLabels } from "@/lib/leads";
import { companyRequestStatusLabels, trainingModalityLabels } from "@/lib/reports";

export type CompanyRequestRow = {
	id: string;
	kind: LeadKind;
	programme: string | null;
	origin: string | null;
	companyName: string;
	contactName: string;
	jobTitle: string | null;
	email: string;
	phone: string | null;
	sector: string | null;
	participants: number | null;
	trainingAreas: string;
	modality: string;
	message: string | null;
	status: CompanyRequestStatus;
	internalNotes: string | null;
	handledByName: string | null;
	createdAt: Date;
};

const statusVariant: Record<CompanyRequestStatus, "default" | "warning" | "muted"> = {
	new: "default",
	in_progress: "warning",
	closed: "muted",
};

const statusOptions = Object.entries(companyRequestStatusLabels).map(([value, label]) => ({ value, label }));
const kindOptions = Object.entries(leadKindLabels).map(([value, label]) => ({ value, label }));
const dateFormat = new Intl.DateTimeFormat("pt-PT", { dateStyle: "medium", timeStyle: "short" });

export default function CompanyRequestsTable({ requests }: { requests: CompanyRequestRow[] }) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState("");
	const [kind, setKind] = useState("");
	const [open, setOpen] = useState<CompanyRequestRow | null>(null);
	const [draftStatus, setDraftStatus] = useState<CompanyRequestStatus>("new");
	const [notes, setNotes] = useState("");
	const [error, setError] = useState("");
	const [exportMessage, setExportMessage] = useState("");

	const filtered = requests.filter(
		(row) =>
			matchesSearch(search, row.companyName, row.contactName, row.email, row.trainingAreas, row.sector, row.programme) &&
			(!status || row.status === status) &&
			(!kind || row.kind === kind)
	);

	function openRequest(row: CompanyRequestRow) {
		setOpen(row);
		setDraftStatus(row.status);
		setNotes(row.internalNotes ?? "");
		setError("");
	}

	function save() {
		if (!open) return;
		startTransition(async () => {
			const result = await updateCompanyRequest(open.id, { status: draftStatus, internalNotes: notes });
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setOpen(null);
			router.refresh();
		});
	}

	function exportExcel() {
		startTransition(async () => {
			// Leva os filtros de tipo e estado escolhidos na lista (a pesquisa fica de fora).
			const result = await requestReport("companyRequests", {
				...(status ? { status } : {}),
				...(kind ? { kind } : {}),
			});
			setExportMessage(
				result.ok ? `O Excel vai ser enviado para ${result.email} dentro de instantes.` : result.error
			);
		});
	}

	return (
		<>
			<div className="d-flex flex-wrap align-items-center justify-content-end gap-2 mb-3">
				{exportMessage ? <span className="admin-help mb-0">{exportMessage}</span> : null}
				<button type="button" className="admin-btn admin-btn-outline" onClick={exportExcel} disabled={pending}>
					<i className="ph ph-microsoft-excel-logo" aria-hidden /> Exportar para Excel
				</button>
			</div>

			{requests.length === 0 ? (
				<div className="admin-empty">
					Ainda não há pedidos. Os pedidos enviados pelos formulários do site aparecem aqui.
				</div>
			) : (
				<>
					<AdminFilterBar
						shown={filtered.length}
						total={requests.length}
						hasFilters={Boolean(search || status || kind)}
						onClear={() => {
							setSearch("");
							setStatus("");
							setKind("");
						}}
					>
						<AdminFilterSearch
							value={search}
							onChange={setSearch}
							placeholder="Pesquisar por empresa, contacto, email ou programa"
						/>
						<AdminFilterSelect label="Tipo de pedido" value={kind} onChange={setKind} options={kindOptions} />
						<AdminFilterSelect label="Estado" value={status} onChange={setStatus} options={statusOptions} />
					</AdminFilterBar>
					<div className="admin-table-wrap">
						<table className="admin-table">
							<thead>
								<tr>
									<th>Pedido</th>
									<th>Empresa</th>
									<th>Contacto</th>
									<th>Estado</th>
									<th>Recebido</th>
									<th className="text-end">Acções</th>
								</tr>
							</thead>
							<tbody>
								{filtered.length === 0 ? <AdminFilterEmptyRow colSpan={6} /> : null}
								{filtered.map((row) => (
									<tr key={row.id}>
										<td>
											<p className="mb-0 fw-medium">{leadKindLabels[row.kind]}</p>
											<p className="mb-0 small text-muted">{leadKindClass[row.kind]}</p>
										</td>
										<td>
											<p className={`mb-0 fw-medium${leadCompany(row.companyName) ? "" : " text-muted"}`}>
												{leadCompany(row.companyName) ?? "Não indicada"}
											</p>
											<p className="mb-0 small text-muted text-truncate" style={{ maxWidth: 320 }}>
												{row.programme ?? row.trainingAreas}
											</p>
										</td>
										<td>
											<p className="mb-0">{row.contactName}</p>
											<p className="mb-0 small text-muted">{row.email}</p>
										</td>
										<td>
											<AdminBadge variant={statusVariant[row.status]}>
												{companyRequestStatusLabels[row.status]}
											</AdminBadge>
										</td>
										<td>{dateFormat.format(row.createdAt)}</td>
										<td className="text-end">
											<button
												type="button"
												className="admin-btn admin-btn-outline admin-btn-sm"
												onClick={() => openRequest(row)}
											>
												Abrir
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</>
			)}

			<AdminModal
				open={open !== null}
				onClose={() => setOpen(null)}
				title={open ? `Pedido de ${leadCompany(open.companyName) ?? open.contactName}` : ""}
				size="lg"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={() => setOpen(null)}>
							Fechar
						</button>
						<button type="button" className="admin-btn admin-btn-primary" onClick={save} disabled={pending}>
							{pending ? "A guardar..." : "Guardar"}
						</button>
					</>
				}
			>
				{open ? (
					<div className="admin-form-stack">
						<dl className="request-details">
							<dt>Pedido</dt>
							<dd>
								{leadKindLabels[open.kind]} · {leadKindClass[open.kind]}
							</dd>
							{open.programme ? (
								<>
									<dt>Programa ou tema</dt>
									<dd>{open.programme}</dd>
								</>
							) : null}
							{open.origin ? (
								<>
									<dt>Página de origem</dt>
									<dd>{open.origin}</dd>
								</>
							) : null}
							<dt>Contacto</dt>
							<dd>
								{open.contactName}
								{open.jobTitle ? ` · ${open.jobTitle}` : ""}
							</dd>
							<dt>Email</dt>
							<dd>
								<a href={`mailto:${open.email}`}>{open.email}</a>
							</dd>
							{open.phone ? (
								<>
									<dt>Telefone</dt>
									<dd>
										<a href={`tel:${open.phone}`}>{open.phone}</a>
									</dd>
								</>
							) : null}
							{open.sector ? (
								<>
									<dt>Sector</dt>
									<dd>{open.sector}</dd>
								</>
							) : null}
							<dt>Participantes</dt>
							<dd>{formatLeadParticipants(open) ?? "Não indicado"}</dd>
							<dt>Modalidade</dt>
							<dd>{trainingModalityLabels[open.modality] ?? open.modality}</dd>
							<dt>Necessidade ou tema</dt>
							<dd className="cms-pre-line">{open.trainingAreas}</dd>
							{open.message ? (
								<>
									<dt>Mensagem</dt>
									<dd className="cms-pre-line">{open.message}</dd>
								</>
							) : null}
							<dt>Recebido</dt>
							<dd>
								{dateFormat.format(open.createdAt)}
								{open.handledByName ? ` · última actualização por ${open.handledByName}` : ""}
							</dd>
						</dl>
						<div className="admin-form-grid">
							<div>
								<label className="admin-label" htmlFor="request-status">
									Estado
								</label>
								<select
									id="request-status"
									className="admin-input form-select"
									value={draftStatus}
									onChange={(event) => setDraftStatus(event.target.value as CompanyRequestStatus)}
								>
									{statusOptions.map((option) => (
										<option key={option.value} value={option.value}>
											{option.label}
										</option>
									))}
								</select>
							</div>
						</div>
						<div>
							<label className="admin-label" htmlFor="request-notes">
								Notas internas
							</label>
							<textarea
								id="request-notes"
								className="admin-input form-control"
								rows={4}
								value={notes}
								onChange={(event) => setNotes(event.target.value)}
								placeholder="Ex.: proposta enviada a 12/10, aguarda resposta."
							/>
						</div>
						{error ? <p className="admin-alert-error mb-0">{error}</p> : null}
					</div>
				) : null}
			</AdminModal>
		</>
	);
}
