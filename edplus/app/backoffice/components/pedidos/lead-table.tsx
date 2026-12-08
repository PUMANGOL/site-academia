import Link from "next/link";
import type { ReactNode } from "react";
import { DataTable, EmptyState, type DataTableColumn } from "@/app/backoffice/components/ui";
import type { LeadListRow, Paged } from "@/db/queries/backoffice";
import { FIRST_RESPONSE_SLA_LABEL, formatAge, formatDate, formatDateTime } from "@/lib/backoffice-period";
import { LeadBulkBar } from "./bulk-bar";
import { LEADS_PATH, leadHrefWith, type LeadListState } from "./params";
import { LeadOutcomeBadge, LeadStatusBadge, responseState } from "./parts";
import { LeadQuickActions } from "./quick-actions";

// Hora (Luanda) de um instante: formatDateTime dá "3 Dez 2026, 14:05".
const timeOf = (iso: string) => formatDateTime(iso).split(", ").pop() ?? "";

// Vista "Lista" dos pedidos: tabela paginada no servidor, com selecção para as acções em lote.

export function LeadTable({
	list,
	state,
	toolbar,
	empty,
	manage,
	now,
}: {
	list: Paged<LeadListRow>;
	state: LeadListState;
	// Barra de pesquisa e filtros (e os filtros activos), por cima da tabela.
	toolbar: ReactNode;
	empty: { title: string; description: string; action?: ReactNode };
	// Presente só para quem tem leads.manage: quem está em sessão e quem pode ser responsável.
	manage: { me: { id: string; name: string }; staff: { id: string; name: string }[] } | null;
	now: Date;
}) {
	const columns: DataTableColumn<LeadListRow>[] = [
		{
			key: "contacto",
			header: "Contacto",
			sortKey: "contact",
			className: "bo-pedidos-cell-contact",
			cell: (row) => (
				<>
					<Link href={leadHrefWith(row.id, state.query)} className="bo-cell-title bo-truncate" title={row.contactName}>
						{row.contactName}
					</Link>
					<span className="bo-cell-sub bo-truncate" title={row.company ?? row.email}>
						{row.company ?? row.email}
					</span>
				</>
			),
		},
		{
			key: "tipo",
			header: "Tipo e programa",
			sortKey: "kind",
			className: "bo-pedidos-cell-kind",
			cell: (row) => (
				<>
					<span className="bo-strong">{row.kindLabel}</span>
					<span className="bo-cell-sub bo-truncate" title={row.courseTitle ?? row.programme ?? undefined}>
						{row.courseTitle ?? row.programme ?? "Sem programa indicado"}
					</span>
				</>
			),
		},
		{
			key: "estado",
			header: "Estado",
			sortKey: "status",
			nowrap: true,
			cell: (row) => (
				<span className="bo-pedidos-badges is-stacked">
					<LeadStatusBadge status={row.status} />
					{row.outcome ? <LeadOutcomeBadge outcome={row.outcome} /> : null}
				</span>
			),
		},
		{
			key: "responsavel",
			header: "Responsável",
			sortKey: "assignee",
			nowrap: true,
			cell: (row) => row.assignee?.name ?? <span className="bo-muted">Sem responsável</span>,
		},
		{
			key: "recebido",
			header: "Recebido",
			sortKey: "created",
			nowrap: true,
			cell: (row) => (
				<>
					<span title={formatDateTime(row.createdAt)}>{formatDate(row.createdAt)}</span>
					<span className="bo-cell-sub">
						{timeOf(row.createdAt)} · {formatAge(row.createdAt, now)}
					</span>
				</>
			),
		},
		{
			key: "resposta",
			header: <span title={`Tempo até à primeira resposta da equipa. Objectivo: ${FIRST_RESPONSE_SLA_LABEL}.`}>1.ª resposta</span>,
			sortKey: "firstResponse",
			nowrap: true,
			cell: (row) => {
				const response = responseState(row, now);
				return response.kind === "answered" ? (
					<>
						{response.text}
						{response.within ? (
							<span className="bo-cell-sub">Dentro do prazo</span>
						) : (
							<span className="bo-cell-sub bo-pedidos-flag is-warning">
								<i className="ph ph-clock-countdown" aria-hidden />
								Fora do prazo
							</span>
						)}
					</>
				) : (
					<>
						<span className="bo-muted">Por responder</span>
						{response.overdue ? (
							<span className="bo-cell-sub bo-pedidos-flag is-danger">
								<i className="ph ph-warning" aria-hidden />
								Fora do prazo
							</span>
						) : (
							<span className="bo-cell-sub">{response.hours === 0 ? "Chegou fora do horário" : `há ${response.text}`}</span>
						)}
					</>
				);
			},
		},
		{
			key: "accoes",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (row) => (
				<span className="bo-pedidos-row-actions">
					<Link
						href={leadHrefWith(row.id, state.query)}
						className="admin-btn admin-btn-outline admin-btn-sm"
						aria-label={`Abrir o pedido de ${row.contactName}`}
					>
						Abrir
					</Link>
					{manage ? (
						<LeadQuickActions
							variant="row"
							me={manage.me}
							detailHref={leadHrefWith(row.id, state.query)}
							lead={{
								id: row.id,
								contactName: row.contactName,
								kindLabel: row.kindLabel,
								status: row.status,
								outcome: row.outcome,
								outcomeReason: row.outcomeReason,
								assigneeId: row.assignee?.id ?? null,
							}}
						/>
					) : null}
				</span>
			),
		},
	];

	return (
		<DataTable
			caption="Pedidos recebidos pelo site, com os filtros aplicados"
			className="bo-pedidos-table"
			columns={columns}
			rows={list.rows}
			rowKey={(row) => row.id}
			sort={state.sort}
			basePath={LEADS_PATH}
			searchParams={state.query}
			pagination={{ page: list.page, pageSize: list.pageSize, total: list.total, itemLabel: ["pedido", "pedidos"] }}
			toolbar={toolbar}
			// A faixa recomeça quando as linhas mudam (outra página, outro filtro): a selecção não passa de umas para as outras.
			bulkBar={manage ? <LeadBulkBar key={list.rows.map((row) => row.id).join(",")} staff={manage.staff} /> : null}
			selectable={
				manage
					? { name: "ids", value: (row) => row.id, label: (row) => `o pedido de ${row.contactName}` }
					: undefined
			}
			empty={<EmptyState plain icon="ph-tray" title={empty.title} description={empty.description} action={empty.action} />}
		/>
	);
}
