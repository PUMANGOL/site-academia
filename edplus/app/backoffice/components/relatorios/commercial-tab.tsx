import Link from "next/link";
import {
	Alert,
	BarList,
	DataTable,
	FunnelChart,
	HeatGrid,
	KpiCard,
	KpiGrid,
	Panel,
	Section,
	StatusBadge,
	formatNumber,
	formatPercent,
	type ChartColor,
	type DataTableColumn,
} from "@/app/backoffice/components/ui";
import { BarsChart, DonutChart, TrendChart } from "@/app/backoffice/components/ui/charts";
import {
	getLeadFunnel,
	getLeadHeatGrid,
	getLeadKpis,
	getLeadTopOrigins,
	getLeadTopProgrammes,
	getLeadTrend,
	getLeadWorkload,
	type LeadWorkloadRow,
} from "@/db/queries/backoffice";
import {
	getFirstResponseCompliance,
	getLeadOutcomeReasons,
	type SlaAssigneeRow,
} from "@/db/queries/backoffice/reports";
import type { LeadKind, LeadOutcome } from "@/db/schema/types";
import { formatBusinessDuration, formatDuration, type Period } from "@/lib/backoffice-period";
import { LEAD_KINDS, leadKindLabels } from "@/lib/leads";
import { NO_ASSIGNEE, reportOutcomeOptions, type ReportDefinition } from "@/lib/reports";
import { ExportsSection } from "./exports-section";
import { axisLabel, count, deltaOf, formatBusinessShort, inPeriodText, links, trendWhen } from "./helpers";

// Cada tipo de pedido tem sempre a mesma cor em todos os gráficos do separador.
const KIND_COLORS: Record<LeadKind, ChartColor> = {
	proposal: 1,
	conversation: 2,
	brochure: 3,
	catalogue: 4,
	interest: 5,
	enrolment: 6,
};

// Resultados: ganho a verde, perdido a vermelho, não qualificado a cinzento. O vermelho fica só para
// o que se perdeu: pedidos perdidos e prazos de resposta ultrapassados.
const OUTCOME_COLORS: Record<LeadOutcome, ChartColor> = { won: 2, lost: "lost", unqualified: "muted" };

async function loadCommercial(period: Period, now: Date) {
	const [kpis, trend, funnel, programmes, origins, heat, workload, outcomes, sla] = await Promise.all([
		getLeadKpis(period, now),
		getLeadTrend(period, {}, now),
		getLeadFunnel(period),
		getLeadTopProgrammes(period, 10),
		getLeadTopOrigins(period, 10),
		getLeadHeatGrid(period),
		getLeadWorkload(period),
		getLeadOutcomeReasons(period),
		getFirstResponseCompliance(period, now),
	]);
	return { kpis, trend, funnel, programmes, origins, heat, workload, outcomes, sla };
}

// Horas mostradas no mapa de calor: do horário de expediente alargado, ou mais se houver pedidos fora dele.
function heatHours(cells: readonly { hour: number; value: number }[]) {
	const hours = cells.filter((cell) => cell.value > 0).map((cell) => cell.hour);
	return {
		start: Math.min(7, ...hours),
		end: Math.max(20, ...hours),
	};
}

type WorkloadRow = LeadWorkloadRow & { sla: SlaAssigneeRow | null };

// Separador "Comercial" (leads.view): procura, conversão, resultados e resposta da equipa.
export async function CommercialTab({
	period,
	now,
	exports,
	email,
	canOpenCourses,
}: {
	period: Period;
	now: Date;
	// Relatórios deste assunto que o perfil pode pedir.
	exports: readonly ReportDefinition[];
	email: string;
	canOpenCourses: boolean;
}) {
	let data: Awaited<ReturnType<typeof loadCommercial>>;
	try {
		data = await loadCommercial(period, now);
	} catch (error) {
		console.error("[relatorios] o separador comercial não carregou", error);
		return (
			<Alert tone="danger" title="Não foi possível carregar a análise comercial.">
				Actualize a página dentro de momentos. Se o problema continuar, avise o administrador do sistema.
			</Alert>
		);
	}
	const { kpis, trend, funnel, programmes, origins, heat, workload, outcomes, sla } = data;
	const { firstResponse } = kpis;
	const slaLabel = firstResponse.slaLabel;
	const received = kpis.received.value ?? 0;
	const when = trendWhen(period, trend.granularity);
	const hours = heatHours(heat.cells);

	// ---------- Equipa: carga de agora + prazo dos pedidos do período ----------
	const slaByUser = new Map(sla.byAssignee.map((row) => [row.userId, row]));
	const team: WorkloadRow[] = workload
		.map((row) => ({ ...row, sla: slaByUser.get(row.userId) ?? null }))
		// Quem não tem nada agora nem no período não acrescenta nada à tabela.
		.filter((row) => row.open > 0 || row.received > 0 || row.closed > 0 || (row.sla?.received ?? 0) > 0);

	const teamColumns: DataTableColumn<WorkloadRow>[] = [
		{
			key: "pessoa",
			header: "Responsável",
			main: true,
			cell: (row) => (
				<>
					<Link
						href={links.leads(period, { responsavel: row.userId ?? NO_ASSIGNEE, periodo: "tudo", de: null, ate: null, estado: "open" })}
						className="bo-cell-title"
					>
						{row.name}
					</Link>
					<span className="bo-cell-sub">{row.userId ? "Ver os pedidos em aberto" : "Pedidos por atribuir"}</span>
				</>
			),
		},
		{
			key: "aberto",
			header: "Em aberto agora",
			numeric: true,
			cell: (row) => (
				<>
					<span className="bo-strong">{formatNumber(row.open)}</span>
					<span className="bo-cell-sub">
						{formatNumber(row.new)} {row.new === 1 ? "novo" : "novos"} · {formatNumber(row.inProgress)} em curso
					</span>
				</>
			),
		},
		{ key: "recebidos", header: "Recebidos", numeric: true, cell: (row) => formatNumber(row.received) },
		{ key: "fechados", header: "Fechados", numeric: true, cell: (row) => formatNumber(row.closed) },
		{ key: "ganhos", header: "Ganhos", numeric: true, cell: (row) => formatNumber(row.won) },
		{
			key: "resposta",
			header: "1.ª resposta (mediana)",
			numeric: true,
			nowrap: true,
			cell: (row) =>
				row.sla?.medianBusinessHours === null || row.sla?.medianBusinessHours === undefined ? (
					<span className="bo-muted">—</span>
				) : (
					<>
						{formatBusinessDuration(row.sla.medianBusinessHours)}
						{/* Unidades diferentes lado a lado: a mediana conta só horas úteis, a média conta
						    noites e fins-de-semana. Sem o dizer, a média parecia várias vezes mais lenta. */}
						{row.avgFirstResponseHours !== null ? (
							<span className="bo-cell-sub">média em tempo corrido: {formatDuration(row.avgFirstResponseHours)}</span>
						) : null}
					</>
				),
		},
		{
			key: "prazo",
			header: "No prazo",
			numeric: true,
			nowrap: true,
			cell: (row) =>
				row.sla?.share === null || row.sla?.share === undefined ? (
					<span className="bo-muted">—</span>
				) : (
					<>
						<span className="bo-strong">{formatPercent(row.sla.share)}</span>
						<span className="bo-cell-sub">
							{formatNumber(row.sla.within)} de {formatNumber(row.sla.eligible)}
						</span>
					</>
				),
		},
	];

	// ---------- Resultados ----------
	const outcomeSlices = outcomes.outcomes.map((row) => ({ label: row.label, value: row.value, color: OUTCOME_COLORS[row.outcome] }));
	const reasonsShown = outcomes.outcomes.filter((row) => row.value > 0);
	const outcomeHref = (outcome: string) => links.leads(period, { resultado: outcome });

	// ---------- Tipos de pedido ----------
	const kindSlices = [...kpis.byKind]
		.sort((a, b) => b.value - a.value)
		.map((row) => ({ label: row.label, value: row.value, color: KIND_COLORS[row.kind] }));

	const exportOptions = {
		kinds: LEAD_KINDS.map((kind) => ({ value: kind, label: leadKindLabels[kind] })),
		outcomes: reportOutcomeOptions,
		assignees: [
			{ value: NO_ASSIGNEE, label: "Sem responsável" },
			...workload
				.filter((row): row is LeadWorkloadRow & { userId: string } => row.userId !== null)
				.map((row) => ({ value: row.userId, label: row.name })),
		],
	};

	return (
		<div className="bo-relatorios-tab">
			<KpiGrid columns={6} label="Indicadores comerciais do período">
				<KpiCard
					label="Pedidos recebidos"
					value={received}
					icon="ph-tray"
					delta={deltaOf(kpis.received, period)}
					sparkline={trend.points.map((point) => point.total)}
					href={links.leads(period)}
					highlight
				/>
				<KpiCard
					label="Já tratados"
					value={kpis.handled.value}
					icon="ph-check-square"
					tone="teal"
					delta={deltaOf(kpis.handled, period)}
					hint={
						received === 0
							? "Sem pedidos no período"
							: `${formatPercent(((kpis.handled.value ?? 0) / received) * 100)} dos recebidos saíram de «Novo»`
					}
				/>
				<KpiCard
					label="Ganhos"
					value={kpis.won.value}
					icon="ph-trophy"
					tone="green"
					delta={deltaOf(kpis.won, period)}
					hint={`${count(kpis.lost.value ?? 0, "perdido", "perdidos")} · ${count(kpis.unqualified.value ?? 0, "não qualificado", "não qualificados")}`}
					href={outcomeHref("won")}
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
							: `Ganhos sobre fechados: ${formatNumber(kpis.won.value ?? 0)} em ${formatNumber(kpis.closed.value ?? 0)}`
					}
				/>
				<KpiCard
					label="Primeira resposta (horas úteis)"
					value={formatBusinessShort(firstResponse.medianBusinessHours.value)}
					icon="ph-timer"
					tone="teal"
					delta={deltaOf(firstResponse.medianBusinessHours, period, { goodWhen: "down", absoluteFallback: false })}
					hint={
						firstResponse.avgHours.value === null
							? "Sem pedidos respondidos no período"
							: `Mediana: metade dos pedidos teve resposta mais depressa. Média em tempo corrido: ${formatDuration(firstResponse.avgHours.value)}`
					}
				/>
				<KpiCard
					label={`Respondidos em ${slaLabel}`}
					value={firstResponse.slaShare.value}
					format="percent"
					icon="ph-clock-countdown"
					tone="teal"
					delta={deltaOf(firstResponse.slaShare, period, { unit: "pp" })}
					hint={
						firstResponse.slaShare.value === null
							? "Ainda sem respostas nem prazos vencidos no período"
							: `${formatNumber(firstResponse.withinSla)} de ${count(firstResponse.slaEligible, "pedido avaliável", "pedidos avaliáveis")}`
					}
				/>
			</KpiGrid>

			<Section
				id="procura"
				title="Procura"
				description={`Quantos pedidos chegaram ${inPeriodText(period)}, de que tipo, sobre que programas, de que páginas e a que horas.`}
			>
				<div className="bo-grid">
					<Panel
						className="bo-col-8"
						headingLevel={3}
						title="Pedidos recebidos por tipo"
						description={`Número de pedidos que chegaram pelo site, ${when}, empilhados pelo tipo de pedido.`}
					>
						<TrendChart
							title="Pedidos recebidos por tipo"
							data={trend.points}
							series={trend.series.map((item) => ({ ...item, color: KIND_COLORS[item.key] }))}
							variant="area"
							stacked
							height={300}
							xLabel={axisLabel(trend.granularity)}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Peso de cada tipo"
						description="A parte de cada tipo de pedido no total recebido no período."
					>
						<DonutChart
							title="Pedidos do período por tipo"
							data={kindSlices}
							centerLabel="Pedidos"
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
					<Panel
						className="bo-col-6"
						headingLevel={3}
						title="Programas mais pedidos"
						description="Pedidos do período por programa ou tema indicado, com os que continuam em aberto e os ganhos."
						footer={
							programmes.withoutProgramme > 0 ? (
								<span>
									{programmes.withoutProgramme === 1
										? "1 pedido do período não indica programa"
										: `${formatNumber(programmes.withoutProgramme)} pedidos do período não indicam programa`}
								</span>
							) : null
						}
					>
						<BarList
							title="Programas mais pedidos no período"
							items={programmes.rows.map((row) => {
								const main = LEAD_KINDS.reduce((best, kind) => (row.byKind[kind] > row.byKind[best] ? kind : best), LEAD_KINDS[0]);
								return {
									label: row.label,
									value: row.total,
									href: row.courseId && canOpenCourses ? links.course(row.courseId) : undefined,
									hint: `${leadKindLabels[main]} · ${formatNumber(row.open)} em aberto${row.won > 0 ? ` · ${count(row.won, "ganho", "ganhos")}` : ""}`,
								};
							})}
							emptyLabel="Nenhum pedido do período indica um programa."
						/>
					</Panel>
					<Panel
						className="bo-col-6"
						headingLevel={3}
						title="Páginas de origem"
						description="Em que página do site foi feito cada pedido do período; a ligação abre esses pedidos."
					>
						<BarList
							title="Páginas do site onde os pedidos do período foram feitos"
							items={origins.map((row) => ({
								label: row.label,
								value: row.total,
								href: links.leads(period, { origem: row.origin ?? "none" }),
								hint: [
									row.share === null ? null : `${formatPercent(row.share)} dos pedidos`,
									row.won > 0 ? count(row.won, "ganho", "ganhos") : null,
								]
									.filter(Boolean)
									.join(" · "),
							}))}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
					<Panel
						headingLevel={3}
						title="Quando chegam os pedidos"
						description="Pedidos do período por dia da semana e hora de chegada (hora de Luanda): quanto mais escura a célula, mais pedidos."
					>
						<HeatGrid
							title="Pedidos do período por dia da semana e hora"
							data={heat.cells}
							startHour={hours.start}
							endHour={hours.end}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
				</div>
			</Section>

			<Section
				id="conversao"
				title="Conversão e resultados"
				description="O que aconteceu aos pedidos recebidos no período e porquê, segundo o que a equipa registou ao fechá-los."
			>
				<div className="bo-grid">
					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Funil dos pedidos"
						description="Dos pedidos recebidos no período, quantos já foram tratados, fechados e ganhos."
					>
						<FunnelChart
							title="Funil dos pedidos recebidos no período"
							steps={funnel.map((step) => ({ label: step.label, value: step.value }))}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
					<Panel
						className="bo-col-8"
						headingLevel={3}
						title="Resultados e motivos"
						description="Resultado registado nos pedidos do período (ganho, perdido ou não qualificado) e os motivos indicados com ele."
						footer={
							outcomes.closedWithoutOutcome > 0 || outcomes.open > 0 ? (
								<span>
									{[
										outcomes.closedWithoutOutcome > 0
											? `${count(outcomes.closedWithoutOutcome, "pedido fechado", "pedidos fechados")} sem resultado registado`
											: null,
										outcomes.open > 0 ? `${formatNumber(outcomes.open)} ainda em aberto` : null,
									]
										.filter(Boolean)
										.join(" · ")}
								</span>
							) : null
						}
					>
						<div className="bo-relatorios-split">
							<DonutChart
								title="Pedidos do período por resultado registado"
								data={outcomeSlices}
								centerLabel="Com resultado"
								emptyLabel="Nenhum pedido do período tem resultado registado."
							/>
							{reasonsShown.length === 0 ? null : (
								<div className="bo-relatorios-reasons">
									{reasonsShown.map((row) => (
										<div key={row.outcome} className="bo-relatorios-reason-group">
											<h4 className="bo-relatorios-reason-title">
												<Link href={outcomeHref(row.outcome)}>
													{row.label} · {formatNumber(row.value)}
												</Link>
												{previousLabel(row.previous, period)}
											</h4>
											{row.reasons.length === 0 ? (
												<p className="bo-text-13 bo-muted">Sem motivos registados.</p>
											) : (
												<BarList
													title={`Motivos dos pedidos com o resultado ${row.label.toLowerCase()}`}
													items={row.reasons.map((reason) => ({ label: reason.reason, value: reason.value }))}
												/>
											)}
											{row.value > row.withReason || row.otherReasons > 0 ? (
												<p className="bo-text-12 bo-muted">
													{[
														row.value > row.withReason
															? `${formatNumber(row.value - row.withReason)} sem motivo`
															: null,
														row.otherReasons > 0
															? count(row.otherReasons, "outro motivo", "outros motivos")
															: null,
													]
														.filter(Boolean)
														.join(" · ")}
												</p>
											) : null}
										</div>
									))}
								</div>
							)}
						</div>
					</Panel>
				</div>
			</Section>

			<Section
				id="equipa"
				title="Equipa e prazo de resposta"
				description={`Quem trata os pedidos e se a primeira resposta chega dentro de ${slaLabel} (de Segunda a Sexta, das 8h às 17h).`}
			>
				<div className="bo-grid">
					<Panel
						className="bo-col-8"
						headingLevel={3}
						title={`Cumprimento do prazo de ${slaLabel}`}
						description={`Pedidos recebidos ${when}, pela situação da primeira resposta face ao prazo.`}
						footer={
							sla.totals.share === null ? (
								<span>Ainda não há pedidos do período que se possam avaliar.</span>
							) : (
								<span>
									{formatPercent(sla.totals.share)} dentro do prazo ({formatNumber(sla.totals.within)} de{" "}
									{formatNumber(sla.totals.eligible)}). Os que ainda estão no prazo sem resposta não contam.
								</span>
							)
						}
					>
						<BarsChart
							title={`Pedidos recebidos por situação face ao prazo de ${slaLabel}`}
							data={sla.points}
							stacked
							height={280}
							xLabel={axisLabel(sla.granularity)}
							series={[
								{ key: "within", label: "Respondidos no prazo", color: 2 },
								{ key: "late", label: "Respondidos fora do prazo", color: 4 },
								{ key: "overdue", label: "Sem resposta, prazo ultrapassado", color: "lost" },
								{ key: "waiting", label: "Sem resposta, ainda no prazo", color: "muted" },
							]}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Tempo até à primeira resposta"
						description="Pedidos do período pelo tempo que esperaram pela primeira resposta, contado em horas úteis."
						footer={
							sla.totals.medianBusinessHours === null ? null : (
								<span>Mediana: {formatBusinessDuration(sla.totals.medianBusinessHours)}</span>
							)
						}
					>
						<BarList
							title="Pedidos do período por tempo até à primeira resposta"
							items={sla.bands.map((band) => ({ label: band.label, value: band.value }))}
							emptyLabel="Não chegaram pedidos no período escolhido."
						/>
					</Panel>
					<div>
						<DataTable
							caption={`Carga actual e tempo de resposta por responsável, pedidos recebidos ${inPeriodText(period)}`}
							columns={teamColumns}
							rows={team}
							rowKey={(row) => row.userId ?? "sem-responsavel"}
							stickyHeader={false}
							compact
							title="Carga e tempo de resposta por pessoa"
							description={`«Em aberto agora» é o estado de hoje. As outras colunas contam os pedidos recebidos (ou fechados) no período, pelo responsável actual. «1.ª resposta» mostra a mediana em horas úteis e, por baixo, a média em tempo corrido (conta noites e fins-de-semana); «No prazo» é a parte respondida em ${slaLabel}.`}
							headingLevel={3}
							emptyTitle="Sem pedidos atribuídos"
							emptyDescription="Ninguém tem pedidos em aberto nem pedidos recebidos no período."
						/>
					</div>
				</div>
			</Section>

			<ExportsSection id="exportar-comercial" definitions={exports} options={exportOptions} period={period} email={email} />
		</div>
	);
}

// "4 no período anterior" ao lado de um resultado, quando há período de comparação.
function previousLabel(previous: number | null, period: Period) {
	if (!period.previous || previous === null) return null;
	return (
		<StatusBadge tone="neutral" className="bo-relatorios-prev">
			{formatNumber(previous)} no período anterior
		</StatusBadge>
	);
}
