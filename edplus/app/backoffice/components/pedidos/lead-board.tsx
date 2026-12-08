import Link from "next/link";
import { Avatar, StatusBadge, buildHref, formatNumber } from "@/app/backoffice/components/ui";
import type { LeadBoardColumn, LeadListRow } from "@/db/queries/backoffice";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import { formatAge } from "@/lib/backoffice-period";
import { LEADS_PATH, leadHrefWith, type LeadListState } from "./params";
import { LeadOutcomeBadge, ResponseBadge, responseState } from "./parts";
import { LeadQuickActions } from "./quick-actions";

// Vista "Quadro": uma coluna por estado. Os pedidos mudam de coluna com os botões e o
// menu de cada cartão (não depende de arrastar).

const columnHints: Record<CompanyRequestStatus, string> = {
	new: "À espera da primeira resposta; os mais antigos primeiro.",
	in_progress: "Com a equipa; os alterados há menos tempo primeiro.",
	closed: "Com ou sem resultado; os fechados há menos tempo primeiro.",
};

const emptyColumn: Record<CompanyRequestStatus, string> = {
	new: "Nenhum pedido novo com estes filtros.",
	in_progress: "Nenhum pedido em tratamento com estes filtros.",
	closed: "Nenhum pedido fechado com estes filtros.",
};

const badgeTone = { new: "info", in_progress: "warning", closed: "neutral" } as const;

function LeadCard({
	row,
	state,
	me,
	now,
}: {
	row: LeadListRow;
	state: LeadListState;
	me: { id: string; name: string } | null;
	now: Date;
}) {
	const href = leadHrefWith(row.id, state.query);
	const response = responseState(row, now);

	return (
		<li>
			<article className="bo-board-card bo-pedidos-card">
				<div className="bo-pedidos-badges">
					<StatusBadge tone="neutral">{row.kindLabel}</StatusBadge>
					{row.outcome ? <LeadOutcomeBadge outcome={row.outcome} /> : null}
					{/* Só o que ainda espera resposta: o atraso de um pedido já respondido vê-se na página dele. */}
					{response.kind === "waiting" ? <ResponseBadge state={response} /> : null}
				</div>
				<div>
					<h3 className="bo-pedidos-card-title">
						<Link href={href}>{row.contactName}</Link>
					</h3>
					{row.company || row.email !== row.contactName ? (
						<p className="bo-pedidos-card-line">{row.company ?? row.email}</p>
					) : null}
				</div>
				<p className="bo-pedidos-card-line">
					<i className="ph ph-graduation-cap" aria-hidden />
					<span className="bo-truncate">{row.courseTitle ?? row.programme ?? "Sem programa indicado"}</span>
				</p>
				<div className="bo-pedidos-card-foot">
					<span className="bo-pedidos-card-owner">
						{row.assignee ? (
							<>
								<Avatar name={row.assignee.name} size="sm" />
								<span className="bo-truncate">{row.assignee.name}</span>
							</>
						) : (
							<>
								<i className="ph ph-user-circle-dashed" aria-hidden />
								<span>Sem responsável</span>
							</>
						)}
					</span>
					<span className="bo-pedidos-card-age" title="Há quanto tempo o pedido chegou">
						<span className="sr-only">Recebido </span>
						{formatAge(row.createdAt, now)}
					</span>
				</div>
				{me ? (
					<LeadQuickActions
						variant="card"
						me={me}
						detailHref={href}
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
			</article>
		</li>
	);
}

export function LeadBoard({
	columns,
	state,
	me,
	now,
}: {
	columns: LeadBoardColumn[];
	state: LeadListState;
	// Quem está em sessão, só para quem tem leads.manage (sem isto os cartões não têm acções).
	me: { id: string; name: string } | null;
	now: Date;
}) {
	return (
		<div className="bo-board bo-pedidos-board">
			{columns.map((column) => {
				const hidden = column.total - column.rows.length;
				const listHref = buildHref(LEADS_PATH, state.query, { vista: null, estado: column.status, pagina: null });
				return (
					<section key={column.status} className="bo-board-column" aria-labelledby={`quadro-${column.status}`}>
						<div className="bo-board-head">
							<h2 id={`quadro-${column.status}`} className="bo-pedidos-column-title">
								{column.label}
							</h2>
							<StatusBadge tone={badgeTone[column.status]}>
								{formatNumber(column.total)}
								<span className="sr-only"> {column.total === 1 ? "pedido" : "pedidos"}</span>
							</StatusBadge>
						</div>
						<p className="bo-pedidos-column-hint">{columnHints[column.status]}</p>
						{column.rows.length === 0 ? (
							<p className="bo-pedidos-column-empty">{emptyColumn[column.status]}</p>
						) : (
							<ul className="bo-pedidos-cards">
								{column.rows.map((row) => (
									<LeadCard key={row.id} row={row} state={state} me={me} now={now} />
								))}
							</ul>
						)}
						{hidden > 0 ? (
							<Link href={listHref} className="admin-btn admin-btn-ghost admin-btn-sm bo-pedidos-column-more">
								Ver os {formatNumber(column.total)} em lista
								<i className="ph ph-arrow-right" aria-hidden />
							</Link>
						) : null}
					</section>
				);
			})}
		</div>
	);
}
