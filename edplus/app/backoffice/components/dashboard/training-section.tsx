import Link from "next/link";
import {
	BarList,
	EmptyState,
	KpiCard,
	KpiGrid,
	Panel,
	ProgressBar,
	Section,
	StatusBadge,
	formatNumber,
} from "@/app/backoffice/components/ui";
import { DonutChart, TrendChart } from "@/app/backoffice/components/ui/charts";
import type { CourseListRow, TrainingDashboardView } from "@/db/queries/backoffice";
import type { Period } from "@/lib/backoffice-period";
import { axisLabel, count, deltaOf, editionWhen, links, occupancyTone, trendDescription } from "./helpers";
import { PanelLink, SectionLink } from "./parts";

// Uma edição com a ocupação em barra; sem limite de vagas, só o número de inscritos.
// Também serve a lista "Os meus programas" do formador.
export function EditionRow({ row, href }: { row: CourseListRow; href: string }) {
	return (
		<li className="bo-painel-edition">
			<div className="bo-painel-edition-main">
				<Link href={href} className="bo-list-title bo-painel-rowlink">
					{row.title}
				</Link>
				<span className="bo-list-meta">
					{row.editionState === "running" ? (
						<StatusBadge tone="info" dot className="bo-painel-edition-badge">
							A decorrer
						</StatusBadge>
					) : null}
					{editionWhen(row)}
				</span>
			</div>
			<div className="bo-painel-edition-seats">
				{row.seats === null ? (
					<p className="bo-painel-edition-open">
						<strong>{count(row.enrolled, "inscrito", "inscritos")}</strong> · sem limite de vagas
					</p>
				) : (
					<ProgressBar
						label="Ocupação"
						value={row.enrolled}
						max={row.seats}
						valueLabel={`${formatNumber(row.enrolled)} de ${count(row.seats, "vaga", "vagas")}`}
						tone={occupancyTone(row.occupancy)}
						size="sm"
					/>
				)}
			</div>
		</li>
	);
}

// Secção de formação do painel (permissão courses.view). Os números de inscrições só
// aparecem a quem tem enrolments.view: sem ela `data.enrolments` chega a null.
export function TrainingSection({
	data,
	period,
	canSeeEnrolments,
}: {
	data: TrainingDashboardView;
	period: Period;
	canSeeEnrolments: boolean;
}) {
	const { courses, upcomingEditions, enrolments, enrolmentTrend } = data;
	const scheduled = courses.scheduled;

	return (
		<Section
			id="formacao"
			title="Formação"
			description={
				enrolments ? "Programas publicados, edições marcadas e inscrições." : "Programas publicados e edições marcadas."
			}
			actions={<SectionLink href={links.courses}>Abrir programas</SectionLink>}
			className="bo-painel-section"
		>
			<div className="bo-stack">
				<KpiGrid columns={enrolments ? 5 : 4} label="Indicadores de formação">
					<KpiCard
						label="Programas publicados"
						value={courses.published}
						icon="ph-book-open"
						hint={`${count(courses.draft, "em rascunho", "em rascunho")} · ${count(courses.archived, "arquivado", "arquivados")}`}
						href={links.coursesPublished}
						highlight
					/>
					<KpiCard
						label="Com edição marcada"
						value={scheduled}
						icon="ph-calendar-check"
						tone="green"
						hint={
							courses.withoutDate === 0
								? "Todos os programas publicados têm edição marcada"
								: `${count(courses.withoutDate, "publicado", "publicados")} sem edição marcada`
						}
						href={links.editions}
					/>
					<KpiCard
						label="Próximas edições (60 dias)"
						value={courses.upcoming60}
						icon="ph-calendar-blank"
						tone="teal"
						hint="Começam nos próximos 60 dias"
						href={links.editions}
					/>
					{enrolments ? (
						<KpiCard
							label="Inscrições no período"
							value={enrolments.inPeriod.value}
							icon="ph-clipboard-text"
							tone="orange"
							delta={deltaOf(enrolments.inPeriod, period)}
							sparkline={enrolmentTrend?.points.map((point) => point.value)}
							hint={enrolments.inPeriod.value === null ? "Sem dados no período" : undefined}
							href={links.enrolmentsInPeriod(period)}
						/>
					) : null}
					<KpiCard
						label="Ocupação média"
						value={courses.avgOccupancy}
						format="percent"
						icon="ph-gauge"
						tone="green"
						hint={
							courses.avgOccupancy === null
								? "Sem edições marcadas com vagas definidas"
								: `${formatNumber(courses.enrolled)} inscritos em ${count(courses.seats, "vaga", "vagas")} das edições marcadas`
						}
					/>
				</KpiGrid>

				<div className="bo-grid">
					<Panel
						className={enrolmentTrend ? "bo-col-7" : undefined}
						headingLevel={3}
						title="Próximas edições"
						description="A decorrer e a começar, com a ocupação das vagas."
						flush
						actions={
							<PanelLink href={links.editions} label="Ver todas as edições">
								Ver todas
							</PanelLink>
						}
						footer={
							scheduled > upcomingEditions.length ? (
								<span>
									{upcomingEditions.length} de {count(scheduled, "edição marcada", "edições marcadas")}
								</span>
							) : null
						}
					>
						{upcomingEditions.length === 0 ? (
							<EmptyState
								icon="ph-calendar-x"
								title="Sem edições marcadas"
								description="Nenhum programa publicado tem uma edição a decorrer ou por começar. Marque a data na ficha do programa."
								plain
								compact
							/>
						) : (
							<ul className="bo-painel-editions" aria-label="Próximas edições">
								{upcomingEditions.map((row) => (
									<EditionRow key={row.id} row={row} href={links.course(row.id)} />
								))}
							</ul>
						)}
					</Panel>

					{enrolmentTrend ? (
						<Panel
							className="bo-col-5"
							headingLevel={3}
							title="Inscrições"
							description={trendDescription(period, enrolmentTrend.granularity)}
							actions={
								canSeeEnrolments ? (
									<PanelLink href={links.enrolments} label="Ver todas as inscrições">
										Ver todas
									</PanelLink>
								) : null
							}
						>
							<TrendChart
								title="Inscrições feitas no período"
								data={enrolmentTrend.points}
								series={[{ key: "value", label: "Inscrições" }]}
								variant="area"
								height={340}
								xLabel={axisLabel(enrolmentTrend.granularity)}
								emptyLabel="Não houve inscrições no período escolhido."
							/>
						</Panel>
					) : null}

					<Panel
						className={enrolmentTrend ? "bo-col-7" : "bo-col-6"}
						headingLevel={3}
						title="Programas por área"
						description="Programas publicados em cada área do catálogo."
					>
						<BarList
							title="Programas publicados por área do catálogo"
							items={[...courses.byArea]
								.sort((a, b) => b.published - a.published)
								.map((area) => ({
									label: area.name,
									value: area.published,
									hint: area.total > area.published ? `${area.total - area.published} por publicar` : undefined,
								}))}
							emptyLabel="Ainda não há programas publicados."
						/>
					</Panel>

					<Panel
						className={enrolmentTrend ? "bo-col-5" : "bo-col-6"}
						headingLevel={3}
						title="Programas por tipo de oferta"
						description="Como se repartem os programas publicados."
					>
						<DonutChart
							title="Programas publicados por tipo de oferta"
							data={courses.byOfferType.map((offer) => ({ label: offer.label, value: offer.published }))}
							centerLabel="Publicados"
							emptyLabel="Ainda não há programas publicados."
						/>
					</Panel>
				</div>
			</div>
		</Section>
	);
}
