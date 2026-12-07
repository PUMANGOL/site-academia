import {
	Avatar,
	EmptyState,
	KpiCard,
	KpiGrid,
	Panel,
	Section,
	formatNumber,
} from "@/app/backoffice/components/ui";
import type { InstructorDashboard } from "@/db/queries/backoffice";
import { formatAge, type Period } from "@/lib/backoffice-period";
import { count, deltaOf, links } from "./helpers";
import { PanelLink, SectionLink } from "./parts";
import { EditionRow } from "./training-section";

// Linhas de "Últimas inscrições": poucas, para o painel não ficar muito mais alto do que a lista de programas.
const LATEST_ENROLMENTS_SHOWN = 6;

// Painel do formador (permissão courses.own): só os programas que lecciona, com a
// próxima edição, os inscritos e a ocupação. Os dados já chegam limitados a esses programas.
export function InstructorSection({ data, period, now }: { data: InstructorDashboard; period: Period; now: Date }) {
	const { courses, enrolments } = data;
	const latestEnrolments = data.latestEnrolments.slice(0, LATEST_ENROLMENTS_SHOWN);

	if (courses.length === 0) {
		return (
			<Section
				id="os-meus-programas"
				title="Os meus programas"
				description="Os programas que lecciona, com a próxima edição e os inscritos."
				className="bo-painel-section"
			>
				<EmptyState
					icon="ph-chalkboard-teacher"
					title="Ainda não tem programas atribuídos"
					description="Quando a gestão de formação o indicar como formador de um programa, ele aparece aqui com a próxima edição e os inscritos."
				/>
			</Section>
		);
	}

	const published = courses.filter((course) => course.status === "published").length;
	const scheduled = courses.filter((course) => course.editionState === "upcoming" || course.editionState === "running").length;

	return (
		<Section
			id="os-meus-programas"
			title="Os meus programas"
			description="Os programas que lecciona, com a próxima edição, os inscritos e a ocupação."
			actions={<SectionLink href={links.courses}>Abrir programas</SectionLink>}
			className="bo-painel-section"
		>
			<div className="bo-stack">
				<KpiGrid columns={4} label="Indicadores dos meus programas">
					<KpiCard
						label="Programas que lecciono"
						value={courses.length}
						icon="ph-book-open"
						hint={`${count(published, "publicado", "publicados")} · ${scheduled} com edição marcada`}
						href={links.courses}
						highlight
					/>
					<KpiCard
						label="Formandos"
						value={enrolments.students}
						icon="ph-student"
						tone="green"
						hint={`${count(enrolments.total, "inscrição", "inscrições")} ao todo`}
						href={links.enrolments}
					/>
					<KpiCard
						label="Inscrições no período"
						value={enrolments.inPeriod.value}
						icon="ph-clipboard-text"
						tone="orange"
						delta={deltaOf(enrolments.inPeriod, period)}
						hint={period.previous ? undefined : "Inscrições feitas no período"}
						href={links.enrolmentsInPeriod(period)}
					/>
					<KpiCard
						label="Ocupação média"
						value={enrolments.avgOccupancy}
						format="percent"
						icon="ph-gauge"
						tone="teal"
						hint={
							enrolments.avgOccupancy === null
								? "Sem edições marcadas com vagas definidas"
								: `${formatNumber(enrolments.expected)} inscritos nas edições marcadas`
						}
					/>
				</KpiGrid>

				<div className="bo-grid bo-painel-grid-top">
					<Panel
						className="bo-col-7"
						headingLevel={3}
						title="Edições e ocupação"
						description="Primeiro as edições a decorrer e por começar."
						flush
					>
						<ul className="bo-painel-editions" aria-label="Os meus programas">
							{courses.map((course) => (
								<EditionRow key={course.id} row={course} href={links.course(course.id)} />
							))}
						</ul>
					</Panel>

					<Panel
						className="bo-col-5"
						headingLevel={3}
						title="Últimas inscrições"
						description="Quem se inscreveu mais recentemente nos seus programas."
						flush
						actions={
							latestEnrolments.length > 0 ? (
								<PanelLink href={links.enrolments} label="Ver todas as inscrições">
									Ver todas
								</PanelLink>
							) : null
						}
					>
						{latestEnrolments.length === 0 ? (
							<EmptyState
								icon="ph-clipboard-text"
								title="Ainda sem inscrições"
								description="As inscrições nos seus programas aparecem aqui assim que forem feitas."
								plain
								compact
							/>
						) : (
							<ul className="bo-list bo-painel-list" aria-label="Últimas inscrições nos meus programas">
								{latestEnrolments.map((enrolment) => (
									<li key={enrolment.id}>
										<Avatar name={enrolment.user.name} size="sm" />
										<div className="bo-list-main">
											<span className="bo-list-title">{enrolment.user.name}</span>
											<span className="bo-list-meta">{enrolment.course.title}</span>
										</div>
										<span className="bo-list-aside">{formatAge(enrolment.createdAt, now)}</span>
									</li>
								))}
							</ul>
						)}
					</Panel>
				</div>
			</div>
		</Section>
	);
}
