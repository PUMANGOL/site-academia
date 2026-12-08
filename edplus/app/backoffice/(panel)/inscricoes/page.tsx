import Link from "next/link";
import { redirect } from "next/navigation";
import EnrolmentActions from "@/app/backoffice/components/inscricoes/enrolment-actions";
import EnrolmentsExportButton from "@/app/backoffice/components/inscricoes/export-button";
import { FlashProvider, FlashRegion } from "@/app/backoffice/components/inscricoes/flash";
import {
	Avatar,
	BarList,
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Panel,
	PeriodFilter,
	ProgressBar,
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
	type KpiDelta,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import { TrendChart } from "@/app/backoffice/components/ui/charts";
import {
	getCourseOptions,
	getEnrolmentKpis,
	getEnrolmentPeriodKpis,
	getEnrolmentTopCourses,
	getEnrolmentTrend,
	isEnrolmentStatus,
	isUuid,
	listEnrolments,
	type EnrolmentListRow,
	type EnrolmentSortKey,
	type Metric,
} from "@/db/queries/backoffice";
import type { EnrollmentStatus } from "@/db/schema/orders";
import { getOwnCourseIds, requirePermission } from "@/lib/admin-auth";
import { formatDate, formatDay, parsePeriod } from "@/lib/backoffice-period";
import { can } from "@/lib/permissions";
import { canRequestReport, enrollmentStatusLabels } from "@/lib/reports";

export const dynamic = "force-dynamic";

export const metadata = { title: "Inscrições" };

const BASE = "/backoffice/inscricoes";

const SORT_KEYS: readonly EnrolmentSortKey[] = ["created", "student", "course", "status", "progress"];

const STATUS_TONES: Record<EnrollmentStatus, StatusTone> = {
	not_started: "neutral",
	in_progress: "info",
	completed: "success",
};

const STATUS_OPTIONS = (Object.keys(STATUS_TONES) as EnrollmentStatus[]).map((value) => ({
	value,
	label: enrollmentStatusLabels[value],
}));

const GRANULARITY_TEXT = { day: "dia", week: "semana", month: "mês" } as const;

// Variação de uma contagem: em % quando há base de comparação; em valor absoluto quando o
// período anterior teve zero (a percentagem não existe); nada sem período anterior.
function countDelta(metric: Metric, goodWhen: KpiDelta["goodWhen"] = "up"): KpiDelta | null {
	if (metric.previous === null || metric.change === null) return null;
	if (metric.changePct !== null) return { value: metric.changePct, goodWhen };
	return { value: metric.change, unit: "abs", goodWhen };
}

// Variação de uma percentagem, em pontos percentuais.
function pointsDelta(metric: Metric, goodWhen: KpiDelta["goodWhen"] = "up"): KpiDelta | null {
	if (metric.change === null) return null;
	return { value: metric.change, unit: "pp", goodWhen };
}

// Datas da edição do programa ("12 – 14 Jan 2027"), para a segunda linha da célula.
function editionText(course: EnrolmentListRow["course"]): string {
	if (!course.startDate) return "Sem edição marcada";
	if (!course.endDate || course.endDate === course.startDate) return `Edição de ${formatDay(course.startDate)}`;
	const sameYear = course.startDate.slice(0, 4) === course.endDate.slice(0, 4);
	return `Edição de ${formatDay(course.startDate, { year: !sameYear })} a ${formatDay(course.endDate)}`;
}

export default async function EnrolmentsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission(["enrolments.view", "enrolments.own"]);
	const role = session.user.role;
	const params = await searchParams;

	// Um formador (enrolments.own) só vê os inscritos dos programas que lecciona.
	const ownOnly = !can(role, "enrolments.view");
	const scope = ownOnly ? await getOwnCourseIds(session) : undefined;
	const canManage = can(role, "enrolments.manage");
	const canExport = canRequestReport(role, "enrollments");

	const period = parsePeriod(params);
	const sort = parseSort<EnrolmentSortKey>(params, SORT_KEYS, { key: "created", direction: "desc" });
	const search = paramValue(params, "q");
	const courseParam = paramValue(params, "curso");
	const statusParam = paramValue(params, "estado");

	const courseOptions = await getCourseOptions({ scope });
	// Valores desconhecidos no endereço são ignorados (e um formador não filtra por programas alheios).
	const course = isUuid(courseParam) ? (courseOptions.find((option) => option.id === courseParam) ?? null) : null;
	const status = isEnrolmentStatus(statusParam) ? statusParam : null;

	const [kpis, totals, trend, topCourses, list] = await Promise.all([
		getEnrolmentPeriodKpis(period, { scope }),
		getEnrolmentKpis(period, { scope }),
		getEnrolmentTrend(period, { scope }),
		getEnrolmentTopCourses(period, { scope, limit: 6 }),
		listEnrolments(
			{ search, courseId: course?.id ?? null, status, period, scope },
			{ by: sort.key, direction: sort.direction },
			{ page: parsePage(params) }
		),
	]);

	// Página para lá da última (a lista encolheu depois de uma acção, ou uma ligação antiga):
	// volta à última página que existe, em vez de uma tabela vazia.
	if (list.rows.length === 0 && list.total > 0 && list.page > list.pageCount) {
		redirect(buildHref(BASE, params, { pagina: list.pageCount > 1 ? list.pageCount : null }));
	}

	const hasListFilters = Boolean(search || course || status);
	const everyPeriod = period.key === "tudo";
	const unit = GRANULARITY_TEXT[trend.granularity];
	const listHref = (overrides: Record<string, string | null>) =>
		`${buildHref(BASE, params, { pagina: null, ...overrides })}#lista`;

	const columns: DataTableColumn<EnrolmentListRow>[] = [
		{
			key: "formando",
			header: "Formando",
			sortKey: "student",
			main: true,
			cell: (row) => (
				<div className="bo-cell-media bo-inscricoes-person">
					<Avatar name={row.user.name} size="sm" />
					<div>
						<span className="bo-cell-title">{row.user.name}</span>
						<a className="bo-cell-sub bo-inscricoes-email" href={`mailto:${row.user.email}`}>
							{row.user.email}
						</a>
					</div>
				</div>
			),
		},
		{
			key: "programa",
			header: "Programa",
			sortKey: "course",
			className: "bo-inscricoes-course",
			cell: (row) => (
				<>
					<Link href={`/backoffice/cursos/${row.course.id}`} className="bo-cell-title">
						{row.course.title}
					</Link>
					<span className="bo-cell-sub">
						{editionText(row.course)}
						{row.course.status !== "published"
							? ` · ${row.course.status === "draft" ? "programa em rascunho" : "programa arquivado"}`
							: ""}
					</span>
				</>
			),
		},
		{
			key: "inscricao",
			header: "Inscrição",
			sortKey: "created",
			nowrap: true,
			cell: (row) => formatDate(row.createdAt),
		},
		// Estado e progresso numa só coluna: separados, a tabela dos gestores passava das
		// cinco colunas e, a 1024 px, o estado ficava escondido no deslocamento horizontal.
		{
			key: "estado",
			header: "Estado e progresso",
			sortKey: "status",
			className: "bo-inscricoes-progress",
			cell: (row) => (
				<>
					<div className="bo-inscricoes-state-head">
						<StatusBadge tone={STATUS_TONES[row.status]} dot>
							{row.statusLabel}
						</StatusBadge>
						<span className="bo-inscricoes-state-value">{row.progress}%</span>
					</div>
					<ProgressBar
						value={row.progress}
						showValue={false}
						tone={row.status === "completed" ? "success" : row.progress > 0 ? "brand" : "neutral"}
						size="sm"
					/>
					{row.completedAt ? (
						<span className="bo-cell-sub">Concluída em {formatDate(row.completedAt)}</span>
					) : null}
				</>
			),
		},
		...(canManage
			? [
					{
						key: "accoes",
						header: <span className="sr-only">Acções</span>,
						actions: true,
						cell: (row: EnrolmentListRow) => (
							<EnrolmentActions
								enrolment={{
									id: row.id,
									status: row.status,
									progress: row.progress,
									completedAt: row.completedAt,
									studentName: row.user.name,
									courseTitle: row.course.title,
								}}
							/>
						),
					} satisfies DataTableColumn<EnrolmentListRow>,
				]
			: []),
	];

	// Estado vazio da tabela: diz porquê e o passo seguinte.
	const emptyState =
		ownOnly && courseOptions.length === 0 ? (
			<EmptyState
				icon="ph-chalkboard-teacher"
				title="Ainda não tem programas atribuídos"
				description="Quando a equipa de formação o associar a um programa, os inscritos aparecem aqui."
				plain
			/>
		) : hasListFilters ? (
			<EmptyState
				icon="ph-magnifying-glass"
				title="Nenhuma inscrição corresponde aos filtros"
				description={
					everyPeriod
						? "Experimente outra pesquisa ou retire um dos filtros."
						: `A lista mostra as inscrições feitas em «${period.label}». A que procura pode ser mais antiga.`
				}
				action={
					<div className="bo-cluster">
						{everyPeriod ? null : (
							<Link
								href={listHref({ periodo: "tudo", de: null, ate: null })}
								className="admin-btn admin-btn-primary"
								scroll={false}
							>
								Procurar desde o início
							</Link>
						)}
						<Link
							href={listHref({ q: null, curso: null, estado: null })}
							className="admin-btn admin-btn-outline"
							scroll={false}
						>
							Limpar filtros
						</Link>
					</div>
				}
				plain
			/>
		) : (
			<EmptyState
				icon="ph-clipboard-text"
				title={everyPeriod ? "Ainda não há inscrições" : "Sem inscrições neste período"}
				description={
					everyPeriod
						? "As inscrições feitas no site aparecem aqui, com o estado e o progresso de cada formando."
						: `Não houve inscrições em «${period.label}».`
				}
				action={
					everyPeriod ? null : (
						<Link
							href={listHref({ periodo: "tudo", de: null, ate: null })}
							className="admin-btn admin-btn-outline"
							scroll={false}
						>
							Ver desde o início
						</Link>
					)
				}
				plain
			/>
		);

	return (
		<div>
			<PageHeader
				title="Inscrições"
				description={
					ownOnly
						? "Os formandos inscritos nos programas que lecciona, com o estado e o progresso de cada um."
						: "Todas as inscrições nos programas da Academia, com o estado e o progresso de cada formando."
				}
				actions={
					canExport ? (
						<EnrolmentsExportButton
							email={session.user.email}
							search={search}
							filters={{
								...(period.fromDay ? { from: period.fromDay } : {}),
								...(period.toDay ? { to: period.toDay } : {}),
								...(course ? { courseId: course.id } : {}),
								...(status ? { status } : {}),
							}}
							summary={{
								period: period.label,
								course: course?.title ?? "Todos os programas",
								status: status ? enrollmentStatusLabels[status] : "Todos os estados",
							}}
						/>
					) : null
				}
			/>

			<PeriodFilter period={period} basePath={BASE} searchParams={params} />

			<Section
				title="Inscrições do período"
				description={
					period.previousLabel
						? `${period.label}, vs. ${period.previousLabel.toLowerCase()}.`
						: `${period.label}, sem período de comparação.`
				}
				className="bo-inscricoes-first"
			>
				<KpiGrid columns={6} label="Indicadores das inscrições do período">
					<KpiCard
						label="Inscrições"
						value={kpis.enrolments.value}
						icon="ph-clipboard-text"
						delta={countDelta(kpis.enrolments)}
						sparkline={trend.points.map((point) => point.value)}
						hint={
							kpis.students.value
								? `${formatNumber(kpis.students.value)} ${kpis.students.value === 1 ? "formando" : "formandos"}`
								: undefined
						}
						highlight
					/>
					<KpiCard
						label="Por iniciar"
						value={kpis.notStarted.value}
						icon="ph-hourglass-medium"
						tone="yellow"
						href={listHref({ estado: "not_started" })}
						hint="Inscrições do período ainda em «Não iniciado»"
					/>
					<KpiCard
						label="Em curso"
						value={kpis.inProgress.value}
						icon="ph-play-circle"
						tone="teal"
						href={listHref({ estado: "in_progress" })}
						hint="Inscrições do período com a formação a decorrer"
					/>
					<KpiCard
						label="Conclusões"
						value={kpis.completions.value}
						icon="ph-seal-check"
						tone="green"
						delta={countDelta(kpis.completions)}
						hint="Formações terminadas no período"
					/>
					<KpiCard
						label="Taxa de conclusão"
						value={kpis.completionRate.value}
						format="percent"
						icon="ph-target"
						tone="green"
						delta={pointsDelta(kpis.completionRate, "neutral")}
						hint={
							kpis.completionRate.value === null
								? "Sem inscrições no período"
								: "Inscrições do período já concluídas"
						}
					/>
					<KpiCard
						label="Progresso médio"
						value={kpis.avgProgress.value}
						format="percent"
						icon="ph-chart-line-up"
						tone="blue"
						delta={pointsDelta(kpis.avgProgress, "neutral")}
						hint={
							kpis.avgProgress.value === null ? "Sem inscrições no período" : "Média das inscrições do período"
						}
					/>
				</KpiGrid>
			</Section>

			<div className="bo-grid bo-inscricoes-charts">
				<Panel
					className="bo-col-8"
					title={`Inscrições por ${unit}`}
					description="Quantas inscrições entraram e quantas delas já estão concluídas."
				>
					<TrendChart
						title={`Inscrições por ${unit}, ${period.label.toLowerCase()}`}
						data={trend.points}
						series={[
							{ key: "value", label: "Inscrições", color: 1 },
							{ key: "completed", label: "Já concluídas", color: 2 },
						]}
						variant="area"
						xLabel={unit === "mês" ? "Mês" : unit === "semana" ? "Semana" : "Dia"}
						emptyLabel="Sem inscrições no período escolhido."
					/>
				</Panel>
				<Panel
					className="bo-col-4"
					title="Programas com mais inscrições"
					description="Inscrições feitas no período, por programa."
				>
					<BarList
						title="Programas com mais inscrições no período"
						items={topCourses.map((row) => ({
							label: row.title,
							value: row.value,
							href: `/backoffice/cursos/${row.courseId}`,
							hint:
								row.occupancy === null
									? `${formatNumber(row.total)} no total · sem limite de vagas`
									: `${formatNumber(row.total)} no total · ${formatPercent(row.occupancy)} das ${formatNumber(row.seats ?? 0)} vagas`,
						}))}
						emptyLabel="Nenhum programa recebeu inscrições no período escolhido."
					/>
				</Panel>
			</div>

			<Section
				id="lista"
				title={ownOnly ? "Inscritos nos seus programas" : "Lista de inscrições"}
				description={`Inscrições feitas em «${period.label}». Para ver as mais antigas, alargue o período.`}
			>
				<dl className="bo-inscricoes-summary" aria-label="Desde o início">
					<div>
						<dt>Desde o início</dt>
						<dd>
							{formatNumber(totals.total)} {totals.total === 1 ? "inscrição" : "inscrições"}
						</dd>
					</div>
					<div>
						<dt>Formandos</dt>
						<dd>{formatNumber(totals.students)}</dd>
					</div>
					<div>
						<dt>Em edições a decorrer ou futuras</dt>
						<dd>{formatNumber(totals.expected)}</dd>
					</div>
					<div>
						<dt>Concluídas</dt>
						<dd>
							{formatNumber(totals.completed)}
							{totals.completionRate === null ? "" : ` (${formatPercent(totals.completionRate)})`}
						</dd>
					</div>
					<div>
						<dt>Ocupação média das próximas edições</dt>
						<dd>{totals.avgOccupancy === null ? "—" : formatPercent(totals.avgOccupancy)}</dd>
					</div>
				</dl>

				<FlashProvider>
					<FlashRegion />
					<DataTable
						caption={`Inscrições feitas em ${period.label}`}
						columns={columns}
						rows={list.rows}
						rowKey={(row) => row.id}
						sort={sort}
						basePath={BASE}
						searchParams={params}
						empty={emptyState}
						pagination={{
							page: list.page,
							pageSize: list.pageSize,
							total: list.total,
							itemLabel: ["inscrição", "inscrições"],
						}}
						toolbar={
							<TableToolbar
								basePath={BASE}
								searchParams={params}
								search={{ placeholder: "Nome ou e-mail do formando, ou programa" }}
								filters={[
									{
										name: "curso",
										label: "Programa",
										allLabel: "Todos os programas",
										options: courseOptions.map((option) => ({
											value: option.id,
											label:
												option.status === "published"
													? option.title
													: `${option.title} (${option.status === "draft" ? "rascunho" : "arquivado"})`,
										})),
									},
									{ name: "estado", label: "Estado", allLabel: "Todos os estados", options: STATUS_OPTIONS },
								]}
							/>
						}
					/>
				</FlashProvider>
			</Section>
		</div>
	);
}
