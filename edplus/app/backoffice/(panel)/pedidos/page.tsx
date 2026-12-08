import Link from "next/link";
import { redirect } from "next/navigation";
import { LeadExportButton } from "@/app/backoffice/components/pedidos/export-button";
import { LeadFeedback } from "@/app/backoffice/components/pedidos/feedback";
import { LeadBoard } from "@/app/backoffice/components/pedidos/lead-board";
import { LeadTable } from "@/app/backoffice/components/pedidos/lead-table";
import {
	FILTER_PARAMS,
	LEADS_PATH,
	OPEN_STATUS,
	myLeadsHref,
	parseLeadList,
	type FilterParam,
} from "@/app/backoffice/components/pedidos/params";
import { leadStatusLabels } from "@/app/backoffice/components/pedidos/parts";
import {
	Alert,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Panel,
	PeriodFilter,
	Section,
	TableToolbar,
	Tabs,
	buildHref,
	formatNumber,
	type KpiDelta,
	type ToolbarFilter,
} from "@/app/backoffice/components/ui";
import { TrendChart } from "@/app/backoffice/components/ui/charts";
import {
	getAssignableStaff,
	getCourseOptions,
	getLeadBoard,
	getLeadKpis,
	getLeadOriginOptions,
	getLeadTrend,
	getLeadWorkload,
	leadOriginLabel,
	listLeads,
	type Metric,
} from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";
import { formatBusinessDuration, formatDuration } from "@/lib/backoffice-period";
import { leadKindLabels, leadOutcomeLabels } from "@/lib/leads";
import { ROLE_LABELS, can, toUserRole } from "@/lib/permissions";
import type { ReportFilters } from "@/lib/reports";
import type { LeadKind, LeadOutcome } from "@/db/schema/types";

export const metadata = {
	title: "Pedidos",
};

export const dynamic = "force-dynamic";

const kindOptions = Object.entries(leadKindLabels).map(([value, label]) => ({ value, label }));

const statusOptions = [
	{ value: OPEN_STATUS, label: "Em aberto (novo ou em tratamento)" },
	{ value: "new", label: leadStatusLabels.new },
	{ value: "in_progress", label: leadStatusLabels.in_progress },
	{ value: "closed", label: leadStatusLabels.closed },
];

const outcomeOptions = [
	...Object.entries(leadOutcomeLabels).map(([value, label]) => ({ value, label })),
	{ value: "none", label: "Sem resultado registado" },
];

// Variação em percentagem (contagens, tempos) ou em pontos percentuais (taxas).
function delta(metric: Metric, unit: "%" | "pp", goodWhen: "up" | "down"): KpiDelta | null {
	const value = unit === "pp" ? metric.change : metric.changePct;
	return value === null ? null : { value, unit, goodWhen };
}

const count = (value: number, one: string, many: string) => `${formatNumber(value)} ${value === 1 ? one : many}`;

// "8 h 48 min úteis" → valor "8 h 48 min" e unidade "úteis". Os espaços entre número e
// unidade não partem: num cartão estreito (telemóvel) o cartão só quebra a linha entre os
// grupos (um valor em texto pode partir linha no KpiCard).
function businessDurationKpi(hours: number | null): { value: string | null; unit?: string } {
	if (hours === null) return { value: null };
	const text = formatBusinessDuration(hours);
	const keep = (part: string) => part.replace(/(\d) /g, "$1 ");
	const [main, unit] = text.endsWith(" úteis") ? [text.slice(0, -" úteis".length), "úteis"] : [text, undefined];
	return { value: keep(main), unit };
}

// "33 novos · 16 em tratamento · 12 fechados", por baixo do total de recebidos.
const receivedByStatus: Record<string, (value: number) => string> = {
	new: (value) => count(value, "novo", "novos"),
	in_progress: (value) => `${formatNumber(value)} em tratamento`,
	closed: (value) => count(value, "fechado", "fechados"),
};

export default async function LeadsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("leads.view");
	const role = session.user.role;
	const canManage = can(role, "leads.manage");
	const canExport = can(role, "reports.export");
	const me = { id: session.user.id, name: session.user.name };

	const state = parseLeadList(await searchParams);
	const { period, values, filters, query, view } = state;
	// O período a meio de uma frase: "últimos 30 dias", mas "1 Nov – 15 Nov 2026" (os meses ficam com maiúscula).
	const periodText = period.label.charAt(0).toLowerCase() + period.label.slice(1);
	const now = new Date();

	const [kpis, trend, workload, staff, origins, list, board, courses] = await Promise.all([
		getLeadKpis(period),
		getLeadTrend(period),
		getLeadWorkload(period),
		getAssignableStaff(),
		getLeadOriginOptions(),
		view === "lista" ? listLeads(filters, { by: state.sort.key, direction: state.sort.direction }, { page: state.page }) : null,
		view === "quadro" ? getLeadBoard(filters, 30) : null,
		// O filtro "curso" vem da página de um programa: o título serve para o filtro activo.
		values.curso ? getCourseOptions() : null,
	]);

	// Página para lá da última (uma acção em massa tirou linhas do filtro, ou uma ligação
	// antiga): volta à última página que existe, em vez de uma tabela vazia ao lado de
	// "21–40 de 40 pedidos".
	if (list && list.rows.length === 0 && list.total > 0 && list.page > list.pageCount) {
		redirect(buildHref(LEADS_PATH, query, { pagina: list.pageCount > 1 ? list.pageCount : null }));
	}

	// --- Rótulos dos filtros (para os selects e para os filtros activos) ---
	const rows = list?.rows ?? board?.flatMap((column) => column.rows) ?? [];
	const assigneeName =
		values.responsavel === "none"
			? "Sem responsável"
			: values.responsavel
				? (staff.find((person) => person.id === values.responsavel)?.name ??
					workload.find((row) => row.userId === values.responsavel)?.name ??
					"Conta sem pedidos")
				: "";
	const originName =
		values.origem === "none"
			? "Sem origem registada"
			: values.origem
				? (origins.find((option) => option.value === values.origem)?.label ?? leadOriginLabel(values.origem))
				: "";
	const courseName = values.curso
		? (courses?.find((course) => course.id === values.curso)?.title ||
			rows.find((row) => row.courseId === values.curso)?.courseTitle ||
			"programa removido do catálogo")
		: "";

	const assigneeOptions = [
		{ value: "none", label: "Sem responsável" },
		...staff.map((person) => ({ value: person.id, label: person.name })),
	];
	// Um responsável que já não trata pedidos continua a poder ser escolhido enquanto for o filtro activo.
	if (values.responsavel && !assigneeOptions.some((option) => option.value === values.responsavel)) {
		assigneeOptions.push({ value: values.responsavel, label: assigneeName });
	}
	const originOptions = [
		...origins.map((option) => ({ value: option.value, label: `${option.label} (${formatNumber(option.total)})` })),
		{ value: "none", label: "Sem origem registada" },
	];
	if (values.origem && !originOptions.some((option) => option.value === values.origem)) {
		originOptions.push({ value: values.origem, label: originName });
	}

	const toolbarFilters: ToolbarFilter[] = [
		{ name: "tipo", label: "Tipo", options: kindOptions },
		{ name: "estado", label: "Estado", options: statusOptions },
		{ name: "responsavel", label: "Responsável", options: assigneeOptions },
		{ name: "resultado", label: "Resultado", options: outcomeOptions },
		{ name: "origem", label: "Página de origem", allLabel: "Todas", options: originOptions },
	];

	const filterLabels: Record<FilterParam, string> = {
		q: values.q ? `Pesquisa: «${values.q}»` : "",
		tipo: values.tipo ? `Tipo: ${leadKindLabels[values.tipo as LeadKind]}` : "",
		estado: values.estado
			? `Estado: ${values.estado === OPEN_STATUS ? "Em aberto" : leadStatusLabels[values.estado as keyof typeof leadStatusLabels]}`
			: "",
		responsavel: values.responsavel
			? values.responsavel === "none"
				? "Sem responsável"
				: `Responsável: ${assigneeName}`
			: "",
		resultado: values.resultado
			? values.resultado === "none"
				? "Sem resultado registado"
				: `Resultado: ${leadOutcomeLabels[values.resultado as LeadOutcome]}`
			: "",
		origem: values.origem ? `Origem: ${originName}` : "",
		curso: values.curso ? `Programa: ${courseName}` : "",
	};
	const chips = [
		...(state.periodIsDefault
			? []
			: [
					{
						key: "periodo",
						label: `Período: ${period.label}`,
						href: buildHref(LEADS_PATH, query, { periodo: null, de: null, ate: null, pagina: null }),
					},
				]),
		...FILTER_PARAMS.filter((name) => values[name]).map((name) => ({
			key: name,
			label: filterLabels[name],
			href: buildHref(LEADS_PATH, query, { [name]: null, pagina: null }),
		})),
	];
	const hasFilters = FILTER_PARAMS.some((name) => values[name]);
	const clearHref = buildHref(LEADS_PATH, {
		vista: query.vista,
		ordenar: query.ordenar,
		dir: query.dir,
	});

	const total = list ? list.total : (board ?? []).reduce((sum, column) => sum + column.total, 0);

	// --- "Os meus pedidos" ---
	const myOpen = workload.find((row) => row.userId === me.id)?.open ?? 0;
	const mineActive = values.responsavel === me.id && values.estado === OPEN_STATUS && period.key === "tudo";

	// --- Pedidos em aberto que o período escolhido deixa de fora ---
	const openInPeriod =
		(kpis.byStatus.find((item) => item.status === "new")?.value ?? 0) +
		(kpis.byStatus.find((item) => item.status === "in_progress")?.value ?? 0);
	const openOutside = period.key === "tudo" ? 0 : Math.max(0, kpis.backlog.new + kpis.backlog.inProgress - openInPeriod);

	// --- Exportação: o que o ficheiro consegue filtrar e o que fica de fora ---
	const exportFilters: ReportFilters = {
		...(period.fromDay ? { from: period.fromDay } : {}),
		...(period.toDay ? { to: period.toDay } : {}),
		// "Em aberto" vai como "open": o relatório também o entende (novo ou em tratamento).
		...(values.estado ? { status: values.estado } : {}),
		...(values.tipo ? { kind: values.tipo } : {}),
		...(values.resultado ? { outcome: values.resultado } : {}),
		...(values.responsavel ? { assignee: values.responsavel } : {}),
	};
	const exportApplied = [
		`Período (data do pedido): ${period.label}`,
		...(["tipo", "resultado", "responsavel"] as const).filter((name) => values[name]).map((name) => filterLabels[name]),
		...(values.estado ? [filterLabels.estado] : []),
	];
	const exportIgnored = [
		...(values.q ? [filterLabels.q] : []),
		...(values.origem ? [filterLabels.origem] : []),
		...(values.curso ? [filterLabels.curso] : []),
	];

	// --- Estado vazio ---
	const nothingYet = total === 0 && !hasFilters && period.key === "tudo";
	const empty = nothingYet
		? {
				title: "Ainda não há pedidos",
				description: "Os pedidos enviados pelos formulários do site (propostas, conversas, brochuras, catálogo, avisos de edição e inscrições) aparecem aqui.",
			}
		: {
				title: "Nenhum pedido corresponde aos filtros",
				description: hasFilters
					? "Retire um dos filtros activos ou alargue o período."
					: `Não chegaram pedidos no período escolhido (${periodText}).`,
				action: (
					<div className="bo-cluster">
						{hasFilters ? (
							<Link href={clearHref} className="admin-btn admin-btn-outline">
								Limpar os filtros
							</Link>
						) : null}
						{period.key !== "tudo" ? (
							<Link
								href={buildHref(LEADS_PATH, query, { periodo: "tudo", de: null, ate: null, pagina: null })}
								className="admin-btn admin-btn-outline"
							>
								Ver desde o início
							</Link>
						) : null}
					</div>
				),
			};

	const toolbar = (
		<>
			<TableToolbar
				basePath={LEADS_PATH}
				searchParams={query}
				search={{ placeholder: "Nome, empresa, e-mail, telefone ou programa" }}
				filters={toolbarFilters}
				label="Pesquisa e filtros dos pedidos"
			/>
			{chips.length > 0 ? (
				<div className="bo-pedidos-chips">
					<span className="bo-pedidos-chips-label" id="filtros-activos">
						Filtros activos
					</span>
					<ul aria-labelledby="filtros-activos">
						{chips.map((chip) => (
							<li key={chip.key}>
								<Link href={chip.href} className="bo-chip" scroll={false}>
									<span className="sr-only">Retirar o filtro </span>
									{chip.label}
									<i className="ph ph-x" aria-hidden />
								</Link>
							</li>
						))}
					</ul>
					{chips.length > 1 ? (
						<Link href={clearHref} className="admin-btn admin-btn-link admin-btn-sm" scroll={false}>
							Limpar tudo
						</Link>
					) : null}
				</div>
			) : null}
		</>
	);

	const response = kpis.firstResponse;

	return (
		<div className="bo-pedidos">
			<PageHeader
				title="Pedidos"
				description="Propostas, conversas com consultor, brochuras, catálogo, avisos de edição e pedidos de inscrição enviados pelo site."
				actions={
					<>
						{canManage ? (
							<Link
								href={mineActive ? buildHref(LEADS_PATH, { vista: query.vista }) : myLeadsHref(me.id, view)}
								className={`admin-btn ${mineActive ? "admin-btn-soft" : "admin-btn-outline"}`}
								aria-current={mineActive ? "true" : undefined}
								title={
									mineActive
										? "Voltar a ver os pedidos de toda a equipa"
										: "Pedidos em aberto de que é responsável, de qualquer data"
								}
							>
								<i className={`ph ${mineActive ? "ph-check" : "ph-user-focus"}`} aria-hidden />
								Os meus pedidos
								<span className="bo-pedidos-count">{formatNumber(myOpen)}</span>
								<span className="sr-only"> em aberto</span>
							</Link>
						) : null}
						{canExport ? (
							<LeadExportButton filters={exportFilters} applied={exportApplied} ignored={exportIgnored} total={total} />
						) : null}
					</>
				}
			/>

			<div className="bo-stack">
				<PeriodFilter period={period} basePath={LEADS_PATH} searchParams={query} />

				<KpiGrid columns={6} label="Indicadores dos pedidos">
					<KpiCard
						label="Pedidos recebidos"
						value={kpis.received.value}
						icon="ph-tray-arrow-down"
						highlight
						delta={delta(kpis.received, "%", "up")}
						sparkline={trend.points.map((point) => point.total)}
						hint={kpis.byStatus.map((item) => receivedByStatus[item.status](item.value)).join(" · ")}
					/>
					<KpiCard
						label="Por tratar agora"
						value={kpis.backlog.new}
						icon="ph-hourglass-medium"
						tone="orange"
						href={buildHref(LEADS_PATH, {
							vista: query.vista,
							periodo: "tudo",
							estado: "new",
							ordenar: "created",
							dir: "asc",
						})}
						hint={
							kpis.backlog.new === 0
								? "Nenhum pedido novo à espera."
								: kpis.backlog.overdue > 0
									? `${count(kpis.backlog.overdue, "já passou", "já passaram")} o prazo de ${response.slaLabel} sem primeira resposta. De qualquer data.`
									: `Nenhum passou o prazo de ${response.slaLabel} sem primeira resposta. De qualquer data.`
						}
					/>
					<KpiCard
						label="Em aberto sem responsável"
						value={kpis.backlog.unassigned}
						icon="ph-user-circle-dashed"
						tone="yellow"
						href={buildHref(LEADS_PATH, {
							vista: query.vista,
							periodo: "tudo",
							estado: OPEN_STATUS,
							responsavel: "none",
						})}
						hint="Pedidos novos ou em tratamento que ninguém acompanha. De qualquer data."
					/>
					<KpiCard
						label="Tempo médio até à primeira resposta"
						{...businessDurationKpi(response.avgBusinessHours.value)}
						icon="ph-timer"
						tone="teal"
						delta={delta(response.avgBusinessHours, "%", "down")}
						hint={
							response.avgBusinessHours.value === null
								? "Ainda sem pedidos respondidos no período."
								: `Média em horário de atendimento (dias úteis, 8h–17h). Mediana: ${formatBusinessDuration(response.medianBusinessHours.value)}.`
						}
					/>
					<KpiCard
						label={`Respondidos em ${response.slaLabel}`}
						value={response.slaShare.value}
						format="percent"
						icon="ph-clock-countdown"
						tone="green"
						delta={delta(response.slaShare, "pp", "up")}
						hint={
							response.slaShare.value === null
								? "Ainda sem pedidos com o prazo decorrido no período."
								: `${formatNumber(response.withinSla)} de ${count(response.slaEligible, "pedido", "pedidos")} respondidos ou já fora do prazo.`
						}
					/>
					<KpiCard
						label="Taxa de conversão"
						value={kpis.conversion.value}
						format="percent"
						icon="ph-trophy"
						tone="green"
						delta={delta(kpis.conversion, "pp", "up")}
						hint={
							kpis.conversion.value === null
								? "Ainda sem pedidos fechados no período."
								: `${count(kpis.won.value ?? 0, "ganho", "ganhos")} em ${count(kpis.closed.value ?? 0, "pedido fechado", "pedidos fechados")}.`
						}
					/>
				</KpiGrid>

				<section className="bo-pedidos-work" aria-label="Pedidos">
					<div className="bo-pedidos-viewbar">
						<Tabs
							items={[
								{ value: "lista", label: "Lista", icon: "ph-list-bullets" },
								{ value: "quadro", label: "Quadro", icon: "ph-kanban" },
							]}
							current={view}
							basePath={LEADS_PATH}
							searchParams={query}
							param="vista"
							defaultValue="lista"
							variant="segmented"
							label="Vista dos pedidos"
						/>
						<p className="bo-pedidos-total" role="status">
							<strong>{count(total, "pedido", "pedidos")}</strong>
							{hasFilters ? " com os filtros activos" : ""} · {periodText}
						</p>
					</div>

					{openOutside > 0 ? (
						<Alert tone="info" className="bo-pedidos-outside">
							{count(openOutside, "pedido em aberto chegou", "pedidos em aberto chegaram")} fora deste período e não{" "}
							{openOutside === 1 ? "aparece" : "aparecem"} aqui.{" "}
							<Link
								href={buildHref(LEADS_PATH, { vista: query.vista, periodo: "tudo", estado: OPEN_STATUS })}
							>
								Ver todos os pedidos em aberto
							</Link>
						</Alert>
					) : null}

					<LeadFeedback>
						{list ? (
							<LeadTable
								list={list}
								state={state}
								toolbar={toolbar}
								empty={empty}
								manage={canManage ? { me, staff: staff.map((person) => ({ id: person.id, name: person.name })) } : null}
								now={now}
							/>
						) : null}
						{board ? (
							<>
								<div className="bo-pedidos-board-filters">{toolbar}</div>
								{total === 0 ? (
									<EmptyState icon="ph-tray" title={empty.title} description={empty.description} action={empty.action} />
								) : (
									<LeadBoard columns={board} state={state} me={canManage ? me : null} now={now} />
								)}
							</>
						) : null}
					</LeadFeedback>
				</section>

				<Section
					title="Resumo do período"
					description={`Todos os pedidos recebidos no período (${periodText}), sem os filtros da lista.`}
				>
					{/* Em ecrã largo a tabela da carga fica com mais espaço que o gráfico: assim cabem as seis colunas. */}
					<div className="bo-grid">
						<Panel
							className="bo-col-5"
							title="Pedidos recebidos por tipo"
							description={
								trend.granularity === "day" ? "Por dia" : trend.granularity === "week" ? "Por semana" : "Por mês"
							}
						>
							<TrendChart
								title="Pedidos recebidos por tipo ao longo do período"
								data={trend.points}
								series={trend.series}
								stacked
								height={280}
								emptyLabel="Não chegaram pedidos no período escolhido."
							/>
						</Panel>
						<Panel
							className="bo-col-7"
							title="Carga por responsável"
							description="Em aberto e novos: estado de agora. Fechados, ganhos e 1.ª resposta (média, em tempo de relógio): no período."
							flush
						>
							{workload.length === 0 ? (
								<EmptyState
									plain
									compact
									icon="ph-users-three"
									title="Sem responsáveis"
									description="Ainda não há contas com o perfil Administrador ou Gestor comercial."
								/>
							) : (
								<div className="bo-table-scroll">
									<table className="admin-table bo-table bo-table-compact">
										<caption className="sr-only">Pedidos por responsável</caption>
										<thead>
											<tr>
												<th scope="col">Responsável</th>
												<th scope="col" className="bo-cell-num">
													Em aberto
												</th>
												<th scope="col" className="bo-cell-num">
													Novos
												</th>
												<th scope="col" className="bo-cell-num">
													Fechados
												</th>
												<th scope="col" className="bo-cell-num">
													Ganhos
												</th>
												<th scope="col" className="bo-cell-num">
													1.ª resposta
												</th>
											</tr>
										</thead>
										<tbody>
											{workload.map((row) => (
												<tr key={row.userId ?? "none"}>
													<th scope="row" className="bo-pedidos-workload-name">
														<Link
															href={buildHref(LEADS_PATH, {
																vista: query.vista,
																periodo: "tudo",
																estado: OPEN_STATUS,
																responsavel: row.userId ?? "none",
															})}
															className="bo-cell-title"
															title="Ver os pedidos em aberto"
														>
															{row.name}
														</Link>
														{row.role ? <span className="bo-cell-sub">{ROLE_LABELS[toUserRole(row.role)]}</span> : null}
													</th>
													<td className="bo-cell-num">{formatNumber(row.open)}</td>
													<td className="bo-cell-num">{formatNumber(row.new)}</td>
													<td className="bo-cell-num">{formatNumber(row.closed)}</td>
													<td className="bo-cell-num">{formatNumber(row.won)}</td>
													<td className="bo-cell-num">
														{row.avgFirstResponseHours === null ? (
															<span title="Sem pedidos respondidos no período">—</span>
														) : (
															formatDuration(row.avgFirstResponseHours)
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
				</Section>
			</div>
		</div>
	);
}
