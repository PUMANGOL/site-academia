import Link from "next/link";
import type { ReportRequestRow } from "@/app/actions/admin/reports";
import {
	DataTable,
	EmptyState,
	Section,
	StatusBadge,
	type DataTableColumn,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import { formatDateTime } from "@/lib/backoffice-period";
import { canRequestReport, reportDefinitionMap } from "@/lib/reports";
import { RefreshRequestsButton, RequestAgainButton } from "./request-buttons";

const STATUS: Record<ReportRequestRow["status"], { label: string; tone: StatusTone; icon: string }> = {
	pending: { label: "Na fila", tone: "info", icon: "ph-hourglass-medium" },
	processing: { label: "A preparar", tone: "warning", icon: "ph-gear" },
	sent: { label: "Enviado", tone: "success", icon: "ph-check" },
	failed: { label: "Não enviado", tone: "danger", icon: "ph-warning" },
};

// "Os meus pedidos de relatório": os últimos pedidos de quem está a ver e o estado do envio.
export function MyReportRequests({
	rows,
	role,
	email,
	canSeeEmails,
}: {
	rows: readonly ReportRequestRow[];
	role: string;
	email: string;
	// Só o administrador abre a fila de e-mails para ver porque falhou.
	canSeeEmails: boolean;
}) {
	const columns: DataTableColumn<ReportRequestRow>[] = [
		{
			key: "relatorio",
			header: "Relatório",
			main: true,
			cell: (row) => (
				<>
					<span className="bo-cell-title">{reportDefinitionMap.get(row.report)?.label ?? "Relatório"}</span>
					<span className="bo-cell-sub">
						{row.filterSummary.length ? row.filterSummary.join(" · ") : "Sem filtros: todos os registos"}
					</span>
				</>
			),
		},
		{ key: "pedido", header: "Pedido em", nowrap: true, cell: (row) => formatDateTime(row.createdAt) },
		{
			key: "estado",
			header: "Estado",
			nowrap: true,
			cell: (row) => (
				<StatusBadge tone={STATUS[row.status].tone} icon={STATUS[row.status].icon}>
					{STATUS[row.status].label}
				</StatusBadge>
			),
		},
		{
			key: "enviado",
			header: "Enviado em",
			nowrap: true,
			cell: (row) =>
				row.sentAt ? formatDateTime(row.sentAt) : <span className="bo-muted">{row.status === "failed" ? "—" : "Ainda não"}</span>,
		},
		{
			key: "accoes",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (row) =>
				row.status === "failed" && canRequestReport(role, row.report) ? (
					<RequestAgainButton
						report={row.report}
						filters={row.filters}
						label={reportDefinitionMap.get(row.report)?.label ?? "pedido"}
					/>
				) : null,
		},
	];

	const failed = rows.some((row) => row.status === "failed");
	const waiting = rows.some((row) => row.status === "pending" || row.status === "processing");

	return (
		<Section
			id="os-meus-pedidos"
			title="Os meus pedidos de relatório"
			description={`Os últimos 10 relatórios que pediu e o estado do envio para ${email}.`}
			actions={rows.length ? <RefreshRequestsButton /> : null}
		>
			{rows.length === 0 ? (
				<EmptyState
					icon="ph-file-xls"
					title="Ainda não pediu relatórios"
					description="Escolha um relatório em «Exportar para Excel», no fim de cada separador: o ficheiro chega ao seu e-mail e o envio passa a aparecer aqui."
					compact
				/>
			) : (
				<DataTable
					caption="Os meus pedidos de relatório, do mais recente para o mais antigo"
					columns={columns}
					rows={rows}
					rowKey={(row) => row.id}
					stickyHeader={false}
					footer={
						!waiting && !failed ? undefined : <span className="bo-text-13 bo-muted">
							{waiting
								? "«Na fila» e «A preparar»: o ficheiro costuma chegar em poucos minutos. Use «Actualizar» para ver o estado mais recente. "
								: ""}
							{failed ? (
								canSeeEmails ? (
									<>
										Os que não foram enviados podem ser pedidos de novo; o motivo está em{" "}
										<Link href="/backoffice/emails?estado=failed">E-mails</Link>.
									</>
								) : (
									"Os que não foram enviados podem ser pedidos de novo; se voltar a falhar, avise o administrador do sistema."
								)
							) : null}
						</span>
					}
				/>
			)}
		</Section>
	);
}
