import Link from "next/link";
import {
	BarList,
	EmptyState,
	FunnelChart,
	KpiCard,
	KpiGrid,
	Panel,
	Section,
	StatusBadge,
	formatPercent,
} from "@/app/backoffice/components/ui";
import { responseState } from "@/app/backoffice/components/pedidos/parts";
import { TrendChart } from "@/app/backoffice/components/ui/charts";
import type { CommercialDashboard } from "@/db/queries/backoffice";
import {
	formatAge,
	formatBusinessDuration,
	formatDuration,
	type Period,
} from "@/lib/backoffice-period";
import { axisLabel, count, deltaOf, links, trendDescription } from "./helpers";
import { PanelLink, SectionLink } from "./parts";

// Linhas da lista "Por tratar": as mais antigas, sem alongar o painel para lá do gráfico ao lado.
const OPEN_LEADS_SHOWN = 6;

// "8 h 48 min úteis" → valor "8 h 48 min" e unidade "úteis", que o cartão mostra em letra
// pequena. O valor fica inteiro numa linha (espaços não separáveis); o cartão põe o espaço
// antes da unidade, o único ponto onde ela pode passar para baixo num cartão estreito.
// Sem valor, o cartão mostra "—" e a nota explica porquê.
function businessDurationParts(hours: number | null): { value: string | null; unit?: string } {
	if (hours === null) return { value: null };
	const text = formatBusinessDuration(hours);
	const suffix = " úteis";
	if (!text.endsWith(suffix)) return { value: text };
	return { value: text.slice(0, -suffix.length).replace(/ /g, " "), unit: "úteis" };
}

// Secção comercial do painel (permissão leads.view): indicadores do período, evolução,
// funil, programas e páginas de origem, e a lista dos pedidos à espera.
export function CommercialSection({
	data,
	period,
	now,
	canOpenCourses,
}: {
	data: CommercialDashboard;
	period: Period;
	now: Date;
	// As ligações às fichas dos programas só aparecem a quem as pode abrir.
	canOpenCourses: boolean;
}) {
	const { kpis, trend, funnel, topProgrammes, topOrigins } = data;
	const { backlog, firstResponse } = kpis;
	const sla = firstResponse.slaLabel;
	const openLeads = data.openLeads.slice(0, OPEN_LEADS_SHOWN);
	const responseTime = businessDurationParts(firstResponse.avgBusinessHours.value);

	return (
		<Section
			id="comercial"
			title="Comercial"
			description="Pedidos recebidos pelo site no período escolhido e o que está agora à espera de resposta."
			actions={<SectionLink href={links.leads}>Abrir pedidos</SectionLink>}
			className="bo-painel-section"
		>
			<div className="bo-stack">
				<KpiGrid columns={6} label="Indicadores comerciais">
					<KpiCard
						label="Pedidos recebidos"
						value={kpis.received.value}
						icon="ph-tray"
						delta={deltaOf(kpis.received, period)}
						sparkline={trend.points.map((point) => point.total)}
						href={links.leadsInPeriod(period)}
						highlight
					/>
					<KpiCard
						label="Por tratar"
						value={backlog.new}
						icon="ph-hourglass-medium"
						tone="yellow"
						hint={
							backlog.new === 0
								? "Nenhum pedido à espera"
								: backlog.overdue > 0
									? `Agora · ${backlog.overdue} sem resposta fora do prazo de ${sla}`
									: `Agora · nenhum sem resposta fora do prazo de ${sla}`
						}
						href={links.leadsNew}
					/>
					<KpiCard
						label="Sem responsável"
						value={backlog.unassigned}
						icon="ph-user-minus"
						tone="yellow"
						hint={backlog.unassigned === 0 ? "Tudo atribuído" : "Agora · pedidos em aberto por atribuir"}
						href={links.leadsUnassigned}
					/>
					{/* Em horas úteis, como o prazo e como a listagem de pedidos: o mesmo indicador
					    não pode mostrar um número aqui e outro lá. O tempo corrido fica na nota.
					    Valor em texto: o cartão deixa-o partir linha num cartão estreito (telemóvel). */}
					<KpiCard
						label="Tempo médio até à primeira resposta"
						value={responseTime.value}
						unit={responseTime.unit}
						icon="ph-timer"
						tone="teal"
						delta={deltaOf(firstResponse.avgBusinessHours, period, { goodWhen: "down", absoluteFallback: false })}
						hint={
							firstResponse.avgBusinessHours.value === null
								? "Sem pedidos respondidos no período"
								: `Dias úteis, 8h–17h · em tempo corrido, ${formatDuration(firstResponse.avgHours.value)}`
						}
					/>
					<KpiCard
						label={`Respondidos em ${sla}`}
						value={firstResponse.slaShare.value}
						format="percent"
						icon="ph-clock-countdown"
						tone="teal"
						delta={deltaOf(firstResponse.slaShare, period, { unit: "pp" })}
						hint={
							firstResponse.slaShare.value === null
								? "Ainda sem respostas nem prazos vencidos no período"
								: `${firstResponse.withinSla} de ${count(firstResponse.slaEligible, "pedido", "pedidos")}`
						}
					/>
					<KpiCard
						label="Taxa de conversão"
						value={kpis.conversion.value}
						format="percent"
						icon="ph-target"
						tone="green"
						delta={deltaOf(kpis.conversion, period, { unit: "pp" })}
						hint={
							kpis.conversion.value === null
								? "Sem pedidos fechados no período"
								: `${count(kpis.won.value ?? 0, "ganho", "ganhos")} em ${count(kpis.closed.value ?? 0, "fechado", "fechados")}`
						}
					/>
				</KpiGrid>

				<div className="bo-grid">
					<Panel
						className="bo-col-7"
						headingLevel={3}
						title="Pedidos recebidos por tipo"
						description={trendDescription(period, trend.granularity)}
					>
						<TrendChart
							title="Pedidos recebidos por tipo"
							data={trend.points}
							series={trend.series}
							stacked
							height={340}
							xLabel={axisLabel(trend.granularity)}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>

					<Panel
						className="bo-col-5"
						headingLevel={3}
						title="Por tratar"
						description={`Do mais antigo para o mais recente. Com aviso, os que já passaram o prazo de ${sla}.`}
						flush
						actions={
							backlog.new > 0 ? (
								<PanelLink href={links.leadsNew} label="Ver todos os pedidos por tratar">
									Ver todos
								</PanelLink>
							) : null
						}
						footer={
							backlog.new > openLeads.length ? (
								<span>
									{openLeads.length} de {count(backlog.new, "pedido", "pedidos")} por tratar
								</span>
							) : null
						}
					>
						{openLeads.length === 0 ? (
							<EmptyState
								icon="ph-check-circle"
								title="Tudo tratado"
								description="Não há pedidos novos à espera de resposta."
								plain
								compact
							/>
						) : (
							<ol className="bo-list bo-painel-list" aria-label="Pedidos por tratar, do mais antigo para o mais recente">
								{openLeads.map((lead) => {
									// A mesma regra da lista de pedidos e do KPI: um pedido já respondido
									// (por exemplo, atribuído) não está fora do prazo, mesmo que continue "novo".
									const state = responseState(lead, now);
									const overdue = state.kind === "waiting" && state.overdue;
									return (
										<li key={lead.id}>
											<div className="bo-list-main">
												<Link href={links.lead(lead.id)} className="bo-list-title bo-painel-rowlink">
													{lead.contactName}
													{lead.company ? ` · ${lead.company}` : ""}
												</Link>
												<span className="bo-list-meta">
													{lead.kindLabel}
													{lead.programme ? ` · ${lead.programme}` : ""}
												</span>
											</div>
											<span className="bo-list-aside">
												{overdue ? (
													<StatusBadge tone="danger" icon="ph-warning">
														{formatAge(lead.createdAt, now)}
														<span className="sr-only">, fora do prazo de {sla}</span>
													</StatusBadge>
												) : (
													formatAge(lead.createdAt, now)
												)}
											</span>
										</li>
									);
								})}
							</ol>
						)}
					</Panel>

					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Funil dos pedidos"
						description="O que aconteceu aos pedidos recebidos no período."
					>
						<FunnelChart
							title="Funil dos pedidos recebidos no período"
							steps={funnel.map((step) => ({ label: step.label, value: step.value }))}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>

					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Programas mais pedidos"
						description="Pedidos do período, por programa."
						footer={
							topProgrammes.withoutProgramme > 0 ? (
								<span>
									{topProgrammes.withoutProgramme === 1
										? "1 pedido do período não indica programa"
										: `${topProgrammes.withoutProgramme} pedidos do período não indicam programa`}
								</span>
							) : null
						}
					>
						<BarList
							title="Programas mais pedidos no período"
							items={topProgrammes.rows.map((row) => ({
								label: row.label,
								value: row.total,
								href: row.courseId && canOpenCourses ? links.course(row.courseId) : undefined,
								hint: `${row.open} em aberto${row.won > 0 ? ` · ${count(row.won, "ganho", "ganhos")}` : ""}`,
							}))}
							emptyLabel="Nenhum pedido do período indica um programa."
						/>
					</Panel>

					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Páginas de origem"
						description="Onde, no site, os pedidos do período foram feitos."
					>
						<BarList
							title="Páginas do site onde os pedidos do período foram feitos"
							items={topOrigins.map((row) => ({
								label: row.label,
								value: row.total,
								href: links.leadsFromOrigin(row.origin, period),
								hint: row.share === null ? undefined : `${formatPercent(row.share)} dos pedidos`,
							}))}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
				</div>
			</div>
		</Section>
	);
}
