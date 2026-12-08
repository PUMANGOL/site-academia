import Link from "next/link";
import { redirect } from "next/navigation";
import { SistemaFeedback } from "@/app/backoffice/components/sistema/feedback";
import { EMAILS_PATH, plural } from "@/app/backoffice/components/sistema/labels";
import { RetryEmailButton } from "@/app/backoffice/components/sistema/retry-email";
import {
	Alert,
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Panel,
	PeriodFilter,
	Section,
	StatusBadge,
	TableToolbar,
	buildHref,
	formatNumber,
	formatPercent,
	paramValue,
	parsePage,
	parseSort,
	type DataTableColumn,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import { BarsChart } from "@/app/backoffice/components/ui/charts";
import {
	EMAIL_STATUSES,
	emailStatusLabels,
	emailTemplateLabels,
	getEmailQueueKpis,
	getEmailTemplateOptions,
	getEmailTrend,
	getEmailsByTemplate,
	isEmailStatus,
	listEmailJobs,
	listFailedEmails,
	listWaitingEmails,
	type EmailJobRow,
	type EmailJobSortKey,
} from "@/db/queries/backoffice";
import type { EmailJobStatus } from "@/db/schema/emails";
import { requirePermission } from "@/lib/admin-auth";
import { formatAge, formatDate, formatDateTime, formatDuration, parsePeriod } from "@/lib/backoffice-period";
import { can } from "@/lib/permissions";

export const metadata = {
	title: "E-mails",
};

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const SORT_KEYS: readonly EmailJobSortKey[] = ["created", "sent", "to", "template", "status", "attempts"];
// Um e-mail à espera há mais do que isto merece atenção (o envio normal leva segundos).
const STALE_MINUTES = 30;
const PANEL_LIMIT = 8;

const STATUS_TONES: Record<EmailJobStatus, StatusTone> = {
	pending: "warning",
	processing: "info",
	sent: "success",
	failed: "danger",
};

const GRANULARITY_TEXT = { day: "Por dia", week: "Por semana", month: "Por mês" } as const;

// "43 s", "2 min", "1 h 5 min".
function formatSeconds(seconds: number | null): string | null {
	if (seconds === null) return null;
	if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
	return formatDuration(seconds / 3600);
}

// Para o nome acessível do botão e para os avisos: "Confirmação de inscrição para ana@exemplo.com".
const describe = (row: EmailJobRow) => `«${row.templateLabel}» para ${row.to}`;

function EmailStatus({ row }: { row: EmailJobRow }) {
	return (
		<StatusBadge tone={STATUS_TONES[row.status]} dot>
			{row.statusLabel}
		</StatusBadge>
	);
}

export default async function EmailsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("emails.view");
	const role = session.user.role;
	const canManage = can(role, "emails.manage");
	const canOpenLeads = can(role, "leads.view");
	const params = await searchParams;
	const now = new Date();

	// --- Filtros do histórico ---
	const period = parsePeriod(params);
	const statusParam = paramValue(params, "estado");
	const status: EmailJobStatus | null = isEmailStatus(statusParam) ? statusParam : null;
	const q = paramValue(params, "q");
	const templateParam = paramValue(params, "modelo");
	const sort = parseSort(params, SORT_KEYS, { key: "created", direction: "desc" });
	const page = parsePage(params);

	const [kpis, byTemplate, failed, waiting, trend, templates] = await Promise.all([
		getEmailQueueKpis(now),
		getEmailsByTemplate(),
		listFailedEmails(PANEL_LIMIT),
		listWaitingEmails(PANEL_LIMIT),
		getEmailTrend(period, { now }),
		getEmailTemplateOptions(),
	]);
	// Só modelos conhecidos ou presentes na fila (um valor estranho no endereço é ignorado).
	const template =
		templateParam && (templates.some((option) => option.value === templateParam) || templateParam in emailTemplateLabels)
			? templateParam
			: null;
	const list = await listEmailJobs(
		{ status, template, search: q || null, period },
		{ by: sort.key, direction: sort.direction },
		{ page, pageSize: PAGE_SIZE }
	);
	// Página para lá da última (a lista encolheu depois de uma acção, ou uma ligação antiga):
	// volta à última página que existe, em vez de uma tabela vazia.
	if (list.rows.length === 0 && list.total > 0 && list.page > list.pageCount) {
		redirect(buildHref(EMAILS_PATH, params, { pagina: list.pageCount > 1 ? list.pageCount : null }));
	}
	const hasFilters = Boolean(status || template || q);
	const query = { ...params, modelo: template ?? undefined, estado: status ?? undefined };

	// --- Saúde da fila ---
	const waitingCount = kpis.pending + kpis.processing;
	const stale = kpis.oldestPendingMinutes !== null && kpis.oldestPendingMinutes > STALE_MINUTES;
	const oldestWait = kpis.oldestPendingMinutes === null ? null : formatDuration(kpis.oldestPendingMinutes / 60);
	const delivery = formatSeconds(kpis.avgDeliverySeconds);

	// E-mails do estado filtrado que ficam fora do período escolhido (os KPIs contam todos).
	const statusTotals: Record<EmailJobStatus, number> = {
		pending: kpis.pending,
		processing: kpis.processing,
		sent: kpis.sent,
		failed: kpis.failed,
	};
	const outside = status && period.key !== "tudo" && !q && !template ? Math.max(0, statusTotals[status] - list.total) : 0;

	const historyHref = (overrides: Record<string, string | null>) =>
		`${buildHref(EMAILS_PATH, null, { periodo: "tudo", ...overrides })}#historico`;

	// --- Histórico ---
	const columns: DataTableColumn<EmailJobRow>[] = [
		{
			key: "gerado",
			header: "Gerado em",
			sortKey: "created",
			nowrap: true,
			cell: (row) => (
				<>
					<span className="bo-strong">{formatDate(row.createdAt)}</span>
					<span className="bo-cell-sub">{formatDateTime(row.createdAt).split(", ").pop()}</span>
				</>
			),
		},
		{
			key: "modelo",
			header: "Modelo",
			sortKey: "template",
			main: true,
			cell: (row) => {
				// O pedido do site que gerou o e-mail abre-se a partir do assunto (poupa uma coluna).
				const leadHref = row.requestId && canOpenLeads ? `/backoffice/pedidos/${row.requestId}` : null;
				return (
					<>
						<span className="bo-cell-title">{row.templateLabel}</span>
						{leadHref ? (
							<Link href={leadHref} className="bo-cell-sub bo-sistema-sub-link">
								<i className="ph ph-tray" aria-hidden />
								<span>{row.subject ? `Sobre: ${row.subject}` : "Pedido do site"}</span>
								<span className="sr-only"> (abrir o pedido)</span>
							</Link>
						) : row.subject ? (
							<span className="bo-cell-sub">Sobre: {row.subject}</span>
						) : null}
					</>
				);
			},
		},
		{
			key: "para",
			header: "Destinatário",
			sortKey: "to",
			clip: true,
			className: "bo-sistema-mail-to",
			cell: (row) => <span title={row.to}>{row.to}</span>,
		},
		{
			key: "estado",
			header: "Estado",
			sortKey: "status",
			nowrap: true,
			cell: (row) => (
				<>
					<EmailStatus row={row} />
					{row.status === "sent" && row.sentAt ? (
						<span className="bo-cell-sub" title={`Enviado em ${formatDateTime(row.sentAt)}`}>
							Enviado {formatAge(row.sentAt, now)}
						</span>
					) : row.status === "failed" ? (
						<span className="bo-cell-sub bo-sistema-reason bo-sistema-mail-reason" title={row.lastError ?? undefined}>
							{row.lastError ?? "Sem mensagem de erro registada"}
						</span>
					) : (
						<span className="bo-cell-sub">À espera {formatAge(row.createdAt, now)}</span>
					)}
				</>
			),
		},
		{
			key: "tentativas",
			header: "Tentativas",
			sortKey: "attempts",
			numeric: true,
			cell: (row) => `${formatNumber(row.attempts)} de ${formatNumber(row.maxAttempts)}`,
		},
		...(canManage
			? [
					{
						key: "accoes",
						header: <span className="sr-only">Acções</span>,
						actions: true,
						cell: (row: EmailJobRow) =>
							row.status === "failed" ? <RetryEmailButton id={row.id} description={describe(row)} compact /> : null,
					},
				]
			: []),
	];

	const clearHref = `${buildHref(EMAILS_PATH, null, {
		periodo: paramValue(params, "periodo"),
		de: paramValue(params, "de"),
		ate: paramValue(params, "ate"),
	})}#historico`;
	const empty = hasFilters ? (
		<EmptyState
			plain
			icon="ph-magnifying-glass"
			title="Nenhum e-mail corresponde aos filtros"
			description={`Retire um dos filtros ou alargue o período (${period.label.toLowerCase()}).`}
			action={
				<Link href={clearHref} className="admin-btn admin-btn-outline">
					Limpar os filtros
				</Link>
			}
		/>
	) : (
		<EmptyState
			plain
			icon="ph-envelope-simple"
			title="Nenhum e-mail gerado neste período"
			description={
				period.key === "tudo"
					? "Os e-mails enviados pelo site (confirmações, avisos, catálogos, relatórios) aparecem aqui."
					: "Escolha um período mais longo. Os e-mails enviados são apagados ao fim de 90 dias."
			}
			action={
				period.key !== "tudo" ? (
					<Link href={historyHref({})} className="admin-btn admin-btn-outline">
						Ver desde o início
					</Link>
				) : undefined
			}
		/>
	);

	return (
		<div className="bo-sistema">
			<PageHeader
				title="E-mails"
				description="Fila de envio dos e-mails do site e do backoffice: o que está à espera, o que falhou e o histórico dos últimos 90 dias."
			/>

			<div className="bo-stack">
				{kpis.failed > 0 || stale ? (
					<Alert tone="warning" title="A fila precisa de atenção">
						{kpis.failed > 0
							? `${plural(kpis.failed, "e-mail esgotou", "e-mails esgotaram")} as tentativas de envio: veja o erro de cada um e use «Tentar de novo» depois de resolver a causa. `
							: ""}
						{stale
							? `O e-mail mais antigo espera há ${oldestWait}: se o número de pendentes não descer, confirme que o serviço de envio está a funcionar.`
							: ""}
					</Alert>
				) : (
					<Alert tone="success" title="A fila está em dia">
						Nenhum e-mail falhado e nenhum à espera há mais de {STALE_MINUTES} minutos.
					</Alert>
				)}

				<KpiGrid columns={6} label="Saúde da fila de e-mails">
					<KpiCard
						label="Pendentes"
						value={kpis.pending}
						icon="ph-hourglass-medium"
						tone="yellow"
						highlight
						href={historyHref({ estado: "pending" })}
						hint={
							kpis.pending === 0
								? "Nenhum e-mail à espera."
								: `${plural(kpis.retrying, "à espera de nova tentativa", "à espera de nova tentativa")} · ${plural(kpis.unpublished, "ainda por entregar", "ainda por entregar")} ao serviço de envio.`
						}
					/>
					<KpiCard
						label="A enviar"
						value={kpis.processing}
						icon="ph-paper-plane-tilt"
						tone="blue"
						href={historyHref({ estado: "processing" })}
						hint="Entregues ao serviço de envio neste momento."
					/>
					<KpiCard
						label="Falhados"
						value={kpis.failed}
						icon={kpis.failed > 0 ? "ph-warning-octagon" : "ph-check-circle"}
						tone="green"
						alert={kpis.failed > 0 ? "danger" : undefined}
						href={historyHref({ estado: "failed" })}
						hint={`${kpis.failed > 0 ? "Precisam de nova tentativa. " : "Nenhum envio por resolver. "}${
							kpis.failureRate7d === null
								? "Sem envios nos últimos 7 dias."
								: `${plural(kpis.failed7d, "falha", "falhas")} nos últimos 7 dias (${formatPercent(kpis.failureRate7d)} dos envios).`
						}`}
					/>
					<KpiCard
						label="Espera mais longa"
						value={oldestWait}
						icon="ph-timer"
						tone="teal"
						alert={stale ? "warning" : undefined}
						hint={
							kpis.oldestPendingAt
								? `${stale ? `Mais de ${STALE_MINUTES} minutos à espera. ` : ""}E-mail gerado em ${formatDateTime(kpis.oldestPendingAt)}.`
								: "Nenhum e-mail à espera."
						}
					/>
					<KpiCard
						label="Enviados em 24 horas"
						value={kpis.sent24h}
						icon="ph-check-circle"
						tone="green"
						href={historyHref({ estado: "sent", ordenar: "sent", dir: "desc" })}
						hint={`${formatNumber(kpis.sent7d)} nos últimos 7 dias. Guardados: ${formatNumber(kpis.sent)} (apagam-se ao fim de 90 dias).`}
					/>
					<KpiCard
						label="Tempo até ao envio"
						value={delivery}
						icon="ph-clock"
						tone="blue"
						hint={delivery ? "Média entre gerar o e-mail e enviá-lo, nos últimos 7 dias." : "Sem envios nos últimos 7 dias."}
					/>
				</KpiGrid>

				<div className="bo-grid">
					<Panel
						className="bo-col-7"
						flush
						title="Falhados"
						description="Esgotaram as tentativas. Os mais recentes primeiro, com o erro devolvido."
						footer={
							kpis.failed > 0 ? (
								<>
									<span>
										{failed.length} de {plural(kpis.failed, "e-mail falhado", "e-mails falhados")}
									</span>
									<Link href={historyHref({ estado: "failed" })} className="admin-btn admin-btn-ghost admin-btn-sm">
										Ver todos no histórico
									</Link>
								</>
							) : undefined
						}
					>
						{/* O aviso envolve a secção inteira, também o estado vazio: ao repetir o último
						    falhado, a lista dá lugar ao estado vazio e a confirmação tem de ficar visível. */}
						<SistemaFeedback>
							{failed.length === 0 ? (
								<EmptyState
									plain
									compact
									icon="ph-check-circle"
									title="Nenhum e-mail falhado"
									description="Quando um envio esgotar as tentativas, aparece aqui com o erro."
								/>
							) : (
								<ul className="bo-list bo-sistema-mail-list">
									{failed.map((row) => (
										<li key={row.id}>
											<span className="bo-sistema-mail-icon is-failed" aria-hidden>
												<i className="ph ph-warning-octagon" />
											</span>
											<div className="bo-list-main">
												<span className="bo-list-title">{row.templateLabel}</span>
												<span className="bo-list-meta" title={row.to}>
													Para {row.to}
													{row.subject ? ` · sobre ${row.subject}` : ""}
												</span>
												<span className="bo-sistema-mail-error" title={row.lastError ?? undefined}>
													{row.lastError ?? "Sem mensagem de erro registada."}
												</span>
												<span className="bo-list-meta">
													Gerado {formatAge(row.createdAt, now)} · {formatNumber(row.attempts)} de{" "}
													{plural(row.maxAttempts, "tentativa", "tentativas")}
												</span>
											</div>
											{canManage ? (
												<div className="bo-list-aside">
													<RetryEmailButton id={row.id} description={describe(row)} />
												</div>
											) : null}
										</li>
									))}
								</ul>
							)}
						</SistemaFeedback>
					</Panel>

					<Panel
						className="bo-col-5"
						flush
						title="À espera há mais tempo"
						description="Pendentes e a enviar, do mais antigo para o mais recente."
						footer={
							waitingCount > 0 ? (
								<>
									<span>
										{waiting.length} de {plural(waitingCount, "e-mail à espera", "e-mails à espera")}
									</span>
									<Link href={historyHref({ estado: "pending" })} className="admin-btn admin-btn-ghost admin-btn-sm">
										Ver pendentes
									</Link>
								</>
							) : undefined
						}
					>
						{waiting.length === 0 ? (
							<EmptyState
								plain
								compact
								icon="ph-check-circle"
								title="Nenhum e-mail à espera"
								description="Os e-mails gerados saem normalmente em segundos."
							/>
						) : (
							<ul className="bo-list bo-sistema-mail-list">
								{waiting.map((row) => (
									<li key={row.id}>
										<span className={`bo-sistema-mail-icon is-${row.status}`} aria-hidden>
											<i className={`ph ${row.status === "processing" ? "ph-paper-plane-tilt" : "ph-hourglass-medium"}`} />
										</span>
										<div className="bo-list-main">
											<span className="bo-list-title">{row.templateLabel}</span>
											<span className="bo-list-meta" title={row.to}>
												{row.statusLabel} · para {row.to}
												{row.attempts > 0 ? ` · ${formatNumber(row.attempts)}.ª tentativa falhou` : ""}
											</span>
										</div>
										<span className="bo-list-aside" title={`Gerado em ${formatDateTime(row.createdAt)}`}>
											{formatAge(row.createdAt, now)}
										</span>
									</li>
								))}
							</ul>
						)}
					</Panel>

					<Panel
						flush
						title="Por modelo"
						description="Todos os e-mails guardados, por tipo de mensagem e estado actual."
					>
						{byTemplate.length === 0 ? (
							<EmptyState plain compact icon="ph-envelope-simple" title="Ainda não há e-mails na fila" />
						) : (
							<div className="bo-table-scroll">
								<table className="admin-table bo-table bo-table-compact">
									<caption className="sr-only">E-mails por modelo e por estado</caption>
									<thead>
										<tr>
											<th scope="col">Modelo</th>
											<th scope="col" className="bo-cell-num">
												Pendentes
											</th>
											<th scope="col" className="bo-cell-num">
												A enviar
											</th>
											<th scope="col" className="bo-cell-num">
												Enviados
											</th>
											<th scope="col" className="bo-cell-num">
												Falhados
											</th>
											<th scope="col" className="bo-cell-num">
												Total
											</th>
											<th scope="col">Último envio</th>
										</tr>
									</thead>
									<tbody>
										{byTemplate.map((row) => (
											<tr key={row.template}>
												<th scope="row" className="bo-sistema-template">
													<Link href={historyHref({ modelo: row.template })} className="bo-cell-title">
														{row.label}
													</Link>
												</th>
												<td className="bo-cell-num">{formatNumber(row.pending)}</td>
												<td className="bo-cell-num">{formatNumber(row.processing)}</td>
												<td className="bo-cell-num">{formatNumber(row.sent)}</td>
												<td className={`bo-cell-num${row.failed > 0 ? " bo-sistema-failed" : ""}`}>
													{formatNumber(row.failed)}
												</td>
												<td className="bo-cell-num bo-strong">{formatNumber(row.total)}</td>
												<td className="bo-cell-nowrap">
													{row.lastSentAt ? (
														<span title={formatDateTime(row.lastSentAt)}>{formatAge(row.lastSentAt, now)}</span>
													) : (
														<span className="bo-muted">Nenhum enviado</span>
													)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}
					</Panel>
				</div>

				<Section
					id="historico"
					title="Volume e histórico"
					description={`E-mails gerados no período (${period.label.toLowerCase()}), pelo estado em que estão agora.`}
				>
					<div className="bo-stack">
						<PeriodFilter period={period} basePath={EMAILS_PATH} searchParams={query} />
						<Panel headingLevel={3} title="E-mails gerados" description={`${GRANULARITY_TEXT[trend.granularity]}, pelo estado actual.`}>
							<BarsChart
								title="E-mails gerados ao longo do período, por estado actual"
								data={trend.points}
								series={[
									{ key: "sent", label: "Enviados", color: 2 },
									{ key: "waiting", label: "À espera", color: 6 },
									{ key: "failed", label: "Falhados", color: "lost" },
								]}
								stacked
								height={240}
								xLabel={trend.granularity === "day" ? "Dia" : trend.granularity === "week" ? "Semana" : "Mês"}
								emptyLabel="Nenhum e-mail gerado no período escolhido."
							/>
						</Panel>

						{outside > 0 && status ? (
							<Alert tone="info">
								{plural(outside, "e-mail", "e-mails")} com o estado «{emailStatusLabels[status]}»{" "}
								{outside === 1 ? "foi gerado" : "foram gerados"} antes deste período e não{" "}
								{outside === 1 ? "aparece" : "aparecem"} na lista.{" "}
								<Link href={historyHref({ estado: status })}>Ver desde o início</Link>
							</Alert>
						) : null}

						<SistemaFeedback>
							<DataTable
								caption="Histórico de e-mails, ordenado pela coluna escolhida"
								columns={columns}
								rows={list.rows}
								rowKey={(row) => row.id}
								sort={sort}
								basePath={EMAILS_PATH}
								searchParams={query}
								pagination={{ page: list.page, pageSize: list.pageSize, total: list.total, itemLabel: ["e-mail", "e-mails"] }}
								toolbar={
									<TableToolbar
										basePath={EMAILS_PATH}
										searchParams={query}
										search={{ label: "Destinatário", placeholder: "Endereço de e-mail ou parte dele" }}
										filters={[
											{
												name: "modelo",
												label: "Modelo",
												options: templates.map((option) => ({
													value: option.value,
													label: `${option.label} (${formatNumber(option.total)})`,
												})),
											},
											{
												name: "estado",
												label: "Estado",
												options: EMAIL_STATUSES.map((value) => ({ value, label: emailStatusLabels[value] })),
											},
										]}
										label="Pesquisa e filtros do histórico de e-mails"
									/>
								}
								empty={empty}
							/>
						</SistemaFeedback>
					</div>
				</Section>
			</div>
		</div>
	);
}
