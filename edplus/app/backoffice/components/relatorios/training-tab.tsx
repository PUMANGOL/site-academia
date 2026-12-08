import Link from "next/link";
import type { ReactNode } from "react";
import {
	Alert,
	BarList,
	EmptyState,
	KpiCard,
	KpiGrid,
	Panel,
	ProgressBar,
	Section,
	StatusBadge,
	formatNumber,
	formatPercent,
} from "@/app/backoffice/components/ui";
import { DonutChart, TrendChart } from "@/app/backoffice/components/ui/charts";
import {
	getCourseKpis,
	getCourseOptions,
	getEnrolmentTopCourses,
	getEnrolmentTrend,
	getUpcomingEditions,
	type CourseListRow,
} from "@/db/queries/backoffice";
import { getEnrolmentCompletion } from "@/db/queries/backoffice/reports";
import { formatDay, type Period } from "@/lib/backoffice-period";
import type { ReportDefinition } from "@/lib/reports";
import { ExportsSection } from "./exports-section";
import { axisLabel, count, deltaOf, inPeriodText, links, trendWhen } from "./helpers";

// Próximas edições mostradas na lista de ocupação.
const EDITIONS_SHOWN = 8;

const COURSE_STATUS_SUFFIX: Record<string, string> = { draft: " (rascunho)", archived: " (arquivado)" };

async function loadTraining(period: Period, now: Date, access: { courses: boolean; enrolments: boolean }) {
	const skip = Promise.resolve(null);
	const [courses, editions, trend, top, completion, options] = await Promise.all([
		access.courses ? getCourseKpis({ now }) : skip,
		access.courses ? getUpcomingEditions({ limit: EDITIONS_SHOWN, withinDays: null, now }) : skip,
		access.enrolments ? getEnrolmentTrend(period, { now }) : skip,
		access.enrolments ? getEnrolmentTopCourses(period, { limit: 10 }) : skip,
		access.enrolments ? getEnrolmentCompletion(period, 8) : skip,
		getCourseOptions(),
	]);
	return { courses, editions, trend, top, completion, options };
}

// Quando é a edição, numa frase curta: "15 Dez 2026 · começa em 12 dias".
function editionWhen(row: CourseListRow): string {
	if (!row.startDate) return "Sem data marcada";
	if (row.editionState === "running") {
		return row.endDate ? `Termina a ${formatDay(row.endDate)}` : `Começou a ${formatDay(row.startDate)}`;
	}
	const days = row.daysUntilStart ?? 0;
	const starts = days <= 0 ? "começa hoje" : days === 1 ? "começa amanhã" : `começa em ${formatNumber(days)} dias`;
	return `${formatDay(row.startDate)} · ${starts}`;
}

// Barra quase cheia chama a atenção; vazia fica neutra.
function occupancyTone(occupancy: number | null): "success" | "warning" | "neutral" {
	if (occupancy === null || occupancy <= 0) return "neutral";
	return occupancy >= 90 ? "warning" : "success";
}

// Datas da edição de um programa, para as linhas da conclusão.
function editionDates(startDate: string | null, endDate: string | null): string {
	if (!startDate) return "Sem data marcada";
	if (!endDate || endDate === startDate) return `Edição a ${formatDay(startDate)}`;
	return `Edição de ${formatDay(startDate, { year: false })} a ${formatDay(endDate)}`;
}

// Separador "Formação" (courses.view / enrolments.view): inscrições, conclusão e ocupação.
export async function TrainingTab({
	period,
	now,
	access,
	exports,
	email,
}: {
	period: Period;
	now: Date;
	access: { courses: boolean; enrolments: boolean };
	exports: readonly ReportDefinition[];
	email: string;
}) {
	let data: Awaited<ReturnType<typeof loadTraining>>;
	try {
		data = await loadTraining(period, now, access);
	} catch (error) {
		console.error("[relatorios] o separador de formação não carregou", error);
		return (
			<Alert tone="danger" title="Não foi possível carregar a análise da formação.">
				Actualize a página dentro de momentos. Se o problema continuar, avise o administrador do sistema.
			</Alert>
		);
	}
	const { courses, editions, trend, top, completion, options } = data;
	const courseHref = (id: string) => (access.courses ? links.course(id) : undefined);

	const kpis: ReactNode[] = [];
	if (completion && trend) {
		kpis.push(
			<KpiCard
				key="inscricoes"
				label="Inscrições no período"
				value={completion.enrolled.value}
				icon="ph-clipboard-text"
				delta={deltaOf(completion.enrolled, period)}
				sparkline={trend.points.map((point) => point.value)}
				href={links.enrolments(period)}
				highlight
			/>,
			<KpiCard
				key="conclusao"
				label="Taxa de conclusão"
				value={completion.rate.value}
				format="percent"
				icon="ph-graduation-cap"
				tone="green"
				delta={deltaOf(completion.rate, period, { unit: "pp" })}
				hint={
					completion.rate.value === null
						? "Sem inscrições no período"
						: `${formatNumber(completion.completed.value ?? 0)} das inscrições do período já concluídas`
				}
				href={links.enrolments(period, { estado: "completed" })}
			/>
		);
	}
	if (courses) {
		kpis.push(
			<KpiCard
				key="ocupacao"
				label="Ocupação média"
				value={courses.avgOccupancy}
				format="percent"
				icon="ph-chair"
				tone="teal"
				hint={
					courses.avgOccupancy === null
						? "Nenhum programa marcado tem vagas definidas"
						: `Edições marcadas: ${formatNumber(courses.enrolled)} inscritos em ${count(courses.seats, "vaga", "vagas")}`
				}
				href={links.editions}
			/>,
			<KpiCard
				key="publicados"
				label="Programas publicados"
				value={courses.published}
				icon="ph-books"
				tone="blue"
				hint={`${count(courses.draft, "rascunho", "rascunhos")} · ${count(courses.archived, "arquivado", "arquivados")}`}
				href={links.courses}
			/>,
			<KpiCard
				key="marcados"
				label="Com edição marcada"
				value={courses.scheduled}
				icon="ph-calendar-check"
				tone="blue"
				hint={
					courses.withoutDate === 0
						? "Todos os publicados têm data"
						: `${count(courses.withoutDate, "publicado", "publicados")} sem data por vir`
				}
				href={links.editions}
			/>,
			<KpiCard
				key="proximas"
				label="Edições nos próximos 60 dias"
				value={courses.upcoming60}
				icon="ph-calendar-dots"
				tone="yellow"
				hint={courses.full > 0 ? `${count(courses.full, "programa esgotado", "programas esgotados")}` : "Nenhum programa esgotado"}
				href={links.editions}
			/>
		);
	}

	const when = trend ? trendWhen(period, trend.granularity) : "";

	return (
		<div className="bo-relatorios-tab">
			{kpis.length ? (
				<KpiGrid columns={6} label="Indicadores da formação">
					{kpis}
				</KpiGrid>
			) : null}

			{trend && top && completion ? (
				<Section
					id="inscricoes"
					title="Inscrições"
					description={`Inscrições feitas ${inPeriodText(period)}: quantas, em que programas e quantas já foram concluídas.`}
				>
					<div className="bo-grid">
						<Panel
							className="bo-col-8"
							headingLevel={3}
							title="Inscrições ao longo do tempo"
							description={`Número de inscrições feitas, ${when}; a segunda linha mostra quantas delas já foram concluídas.`}
						>
							<TrendChart
								title="Inscrições feitas e já concluídas"
								data={trend.points}
								series={[
									{ key: "value", label: "Inscrições", color: 1 },
									{ key: "completed", label: "Já concluídas", color: 2 },
								]}
								height={280}
								xLabel={axisLabel(trend.granularity)}
								emptyLabel="Não houve inscrições no período escolhido."
							/>
						</Panel>
						<Panel
							className="bo-col-4"
							headingLevel={3}
							title="Em que ponto estão"
							description="Estado actual das inscrições feitas no período."
							footer={
								completion.avgProgress === null ? null : <span>Progresso médio: {formatPercent(completion.avgProgress)}</span>
							}
						>
							<DonutChart
								title="Inscrições do período por estado"
								data={completion.byStatus.map((row) => ({
									label: row.label,
									value: row.value,
									color: row.status === "completed" ? 2 : row.status === "in_progress" ? 1 : "muted",
								}))}
								centerLabel="Inscrições"
								emptyLabel="Não houve inscrições no período escolhido."
							/>
						</Panel>
						<Panel
							className="bo-col-6"
							headingLevel={3}
							title="Programas com mais inscrições"
							description="Inscrições do período por programa, com o total do programa e a ocupação das vagas."
						>
							<BarList
								title="Programas com mais inscrições no período"
								items={top.map((row) => ({
									label: row.title,
									value: row.value,
									href: courseHref(row.courseId),
									hint: [
										`${formatNumber(row.total)} no total`,
										row.occupancy === null ? "sem limite de vagas" : `${formatPercent(row.occupancy)} das vagas`,
										row.status !== "published" ? (row.status === "draft" ? "rascunho" : "arquivado") : null,
									]
										.filter(Boolean)
										.join(" · "),
								}))}
								emptyLabel="Não houve inscrições no período escolhido."
							/>
						</Panel>
						<Panel
							className="bo-col-6"
							headingLevel={3}
							title="Conclusão por programa"
							description="Das inscrições feitas no período, quantas já foram concluídas em cada programa."
							flush
							footer={
								completion.otherCourses > 0 ? (
									<span>
										E mais {count(completion.otherCourses, "programa", "programas")} com inscrições no período.
									</span>
								) : null
							}
						>
							{completion.courses.length === 0 ? (
								<EmptyState
									plain
									compact
									icon="ph-graduation-cap"
									title="Sem inscrições no período"
									description="Escolha um período maior para ver a conclusão por programa."
								/>
							) : (
								<ul className="bo-list bo-relatorios-rows" aria-label="Conclusão das inscrições do período por programa">
									{completion.courses.map((row) => {
										const href = courseHref(row.courseId);
										return (
											<li key={row.courseId}>
												<div className="bo-list-main">
													{href ? (
														<Link href={href} className="bo-list-title">
															{row.title}
														</Link>
													) : (
														<span className="bo-list-title">{row.title}</span>
													)}
													<span className="bo-list-meta">
														{editionDates(row.startDate, row.endDate)}
														{row.inProgress > 0 ? ` · ${formatNumber(row.inProgress)} em curso` : ""}
													</span>
												</div>
												<div className="bo-relatorios-row-bar">
													<ProgressBar
														label="Concluídas"
														ariaLabel={`Inscrições concluídas em ${row.title}`}
														value={row.completed}
														max={Math.max(row.enrolled, 1)}
														valueLabel={`${formatNumber(row.completed)} de ${formatNumber(row.enrolled)}`}
														tone={row.completed > 0 ? "success" : "neutral"}
														size="sm"
													/>
												</div>
											</li>
										);
									})}
								</ul>
							)}
						</Panel>
					</div>
				</Section>
			) : null}

			{courses && editions ? (
				<Section
					id="oferta"
					title="Oferta e ocupação"
					description="O estado de hoje: edições a decorrer e por vir, e os programas publicados por área. Não depende do período."
				>
					<div className="bo-grid">
						<Panel
							className="bo-col-7"
							headingLevel={3}
							title="Ocupação das próximas edições"
							description="Inscritos face às vagas de cada edição a decorrer ou marcada, da mais próxima para a mais distante."
							flush
							actions={
								<Link href={links.editions} className="admin-btn admin-btn-ghost admin-btn-sm">
									Ver todas
								</Link>
							}
						>
							{editions.length === 0 ? (
								<EmptyState
									plain
									compact
									icon="ph-calendar-blank"
									title="Nenhuma edição marcada"
									description="Os programas publicados com data por vir aparecem aqui com a ocupação das vagas."
								/>
							) : (
								<ul className="bo-list bo-relatorios-rows" aria-label="Próximas edições e ocupação">
									{editions.map((row) => (
										<li key={row.id}>
											<div className="bo-list-main">
												<Link href={links.course(row.id)} className="bo-list-title">
													{row.title}
												</Link>
												<span className="bo-list-meta">
													{row.editionState === "running" ? (
														<StatusBadge tone="info" dot className="bo-relatorios-inline-badge">
															A decorrer
														</StatusBadge>
													) : null}
													{editionWhen(row)}
												</span>
											</div>
											<div className="bo-relatorios-row-bar">
												{row.seats === null ? (
													<p className="bo-text-13 bo-muted">
														<span className="bo-strong">{count(row.enrolled, "inscrito", "inscritos")}</span> · sem limite de vagas
													</p>
												) : (
													<ProgressBar
														label="Ocupação"
														ariaLabel={`Ocupação de ${row.title}`}
														value={row.enrolled}
														max={Math.max(row.seats, 1)}
														valueLabel={`${formatNumber(row.enrolled)} de ${count(row.seats, "vaga", "vagas")}`}
														tone={occupancyTone(row.occupancy)}
														size="sm"
													/>
												)}
											</div>
										</li>
									))}
								</ul>
							)}
						</Panel>
						<Panel
							className="bo-col-5"
							headingLevel={3}
							title="Programas publicados por área"
							description="Quantos programas cada área tem publicados no catálogo."
							footer={
								<span>
									{courses.byOfferType.map((row) => `${row.label}: ${formatNumber(row.published)}`).join(" · ")}
								</span>
							}
						>
							<BarList
								title="Programas publicados por área"
								items={[...courses.byArea]
									.sort((a, b) => b.published - a.published)
									.map((row) => ({
										label: row.name,
										value: row.published,
										hint: row.total > row.published ? `${formatNumber(row.total - row.published)} por publicar` : undefined,
									}))}
								emptyLabel="Ainda não há áreas com programas."
							/>
						</Panel>
					</div>
				</Section>
			) : null}

			<ExportsSection
				id="exportar-formacao"
				definitions={exports}
				options={{
					courses: options.map((option) => ({
						value: option.id,
						label: `${option.title}${COURSE_STATUS_SUFFIX[option.status] ?? ""}`,
					})),
				}}
				period={period}
				email={email}
			/>
		</div>
	);
}
