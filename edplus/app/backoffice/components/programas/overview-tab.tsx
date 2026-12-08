import Link from "next/link";
import {
	Avatar,
	BarList,
	DefinitionList,
	EmptyState,
	KpiCard,
	KpiGrid,
	Panel,
	StatusBadge,
	Timeline,
	formatNumber,
	type DefinitionItem,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import type { AuditRow } from "@/db/queries/backoffice/audit";
import type { CourseOverview } from "@/db/queries/backoffice/courses";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import { formatAge, formatDate, formatDateTime } from "@/lib/backoffice-period";
import { formatPrice } from "@/lib/i18n-content";
import { leadCompany } from "@/lib/leads";
import { CourseStatusBadge, SeatsMeter } from "./cells";
import {
	AUDIENCE_LEVEL_LABEL,
	ENROLMENT_STATUS_TONE,
	MODALITY_LABEL,
	OFFER_TYPE_LABEL,
	SKILL_LEVEL_LABEL,
	editionSituation,
	formatCourseDuration,
	formatEditionDates,
} from "./meta";

const REQUEST_TONE: Record<CompanyRequestStatus, StatusTone> = {
	new: "info",
	in_progress: "warning",
	closed: "neutral",
};

function plural(count: number, one: string, many: string) {
	return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

// Separador "Resumo" de um programa: indicadores, pedidos, inscrições, edição e ficha.
// Cada bloco só aparece a quem tem a permissão dos dados que mostra.
export default function OverviewTab({
	overview,
	activity,
	canManage,
	canSeeRequests,
	canSeeEnrolees,
	canSeeInstructors,
}: {
	overview: CourseOverview;
	// Últimas alterações do registo de actividade; null quando o perfil não as vê.
	activity: AuditRow[] | null;
	canManage: boolean;
	canSeeRequests: boolean;
	canSeeEnrolees: boolean;
	canSeeInstructors: boolean;
}) {
	const { course, requests, enrolments, latestRequests, latestEnrolments } = overview;
	const base = `/backoffice/cursos/${course.id}`;
	const editHref = `${base}?separador=editar`;
	const enroleesHref = `${base}?separador=inscritos`;
	const requestsHref = `/backoffice/pedidos?curso=${course.id}&periodo=tudo`;
	const situation = editionSituation(course.editionState, course.daysUntilStart);
	const dates = formatEditionDates(course.startDate, course.endDate);
	const duration = formatCourseDuration(course.durationMinutes);
	const completed = enrolments.byStatus.find((item) => item.status === "completed")?.value ?? 0;
	const lastChange = activity?.[0] ?? null;

	const occupancyHint =
		course.seats === null
			? "O programa não tem limite de vagas definido"
			: course.seats === 0
				? "O programa está sem vagas abertas"
				: `${formatNumber(course.enrolled)} de ${plural(course.seats, "vaga", "vagas")}`;

	const sheet: DefinitionItem[] = [
		{ label: "Tipo de oferta", value: OFFER_TYPE_LABEL[course.offerType] },
		{
			label: "Para quem é",
			value: course.audienceLevels.length
				? course.audienceLevels.map((level) => AUDIENCE_LEVEL_LABEL[level]).join(", ")
				: "",
		},
		{ label: "Áreas", value: course.categories.map((category) => category.name).join(", ") },
		{ label: "Nível", value: SKILL_LEVEL_LABEL[course.skillLevel] },
		{
			label: "Preço",
			value: course.isFree ? "Gratuito" : course.price > 0 ? formatPrice(course.price, course.currency) : "Sob consulta",
		},
		{ label: "Em destaque", value: course.isFeatured ? "Sim, na página inicial" : "Não" },
		{
			label: "Página no site",
			value:
				course.status === "published" ? (
					<a href={`/courses/${course.slug}`} target="_blank" rel="noopener noreferrer">
						/courses/{course.slug}
						<i className="ph ph-arrow-square-out bo-programas-ext" aria-hidden />
						<span className="sr-only"> (abre noutro separador)</span>
					</a>
				) : (
					<span className="bo-muted">Só fica visível depois de publicado</span>
				),
		},
		{ label: "Publicado em", value: course.publishedAt ? formatDate(course.publishedAt) : "" },
		{
			label: "Última alteração",
			value: lastChange
				? `${formatDateTime(lastChange.createdAt)}, por ${lastChange.actorName}`
				: formatDateTime(course.updatedAt),
		},
	];

	return (
		<div className="bo-stack">
			<KpiGrid columns={4} label="Indicadores do programa">
				{canSeeRequests ? (
					<>
						<KpiCard
							label="Pedidos recebidos"
							value={requests.total}
							icon="ph-tray"
							hint={`${formatNumber(requests.last30)} nos últimos 30 dias`}
							href={requests.total > 0 ? requestsHref : undefined}
							highlight
						/>
						<KpiCard
							label="Pedidos em aberto"
							value={requests.open}
							icon="ph-hourglass-medium"
							tone="yellow"
							hint={`Novos ou em tratamento · ${plural(requests.won, "ganho", "ganhos")}`}
						/>
					</>
				) : null}
				<KpiCard
					label="Inscritos"
					value={enrolments.total}
					icon="ph-users"
					tone="teal"
					hint={`${formatNumber(enrolments.last30)} nos últimos 30 dias`}
					href={canSeeEnrolees && enrolments.total > 0 ? enroleesHref : undefined}
					highlight={!canSeeRequests}
				/>
				<KpiCard
					label="Ocupação"
					value={course.occupancy}
					format="percent"
					icon="ph-chart-pie-slice"
					tone="green"
					hint={occupancyHint}
				/>
				{canSeeRequests ? null : (
					<>
						<KpiCard
							label="Vagas livres"
							value={course.seatsLeft === null ? null : Math.max(0, course.seatsLeft)}
							icon="ph-armchair"
							tone="orange"
							hint={course.seatsLeft === null ? "Sem limite de vagas definido" : "Vagas ainda por preencher nesta edição"}
						/>
						<KpiCard
							label="Concluíram"
							value={completed}
							icon="ph-seal-check"
							hint="Inscritos que terminaram o programa"
						/>
					</>
				)}
			</KpiGrid>

			{/* Num ecrã estreito (uma só coluna) a edição sobe para logo a seguir aos indicadores. */}
			<div className="bo-grid-aside bo-programas-overview">
				<div className="bo-stack">
					{canSeeRequests ? (
						<div className="bo-grid-2">
							<Panel title="Pedidos por tipo" description="Todos os pedidos feitos no site para este programa.">
								<BarList
									title="Pedidos deste programa por tipo"
									items={requests.byKind.filter((item) => item.value > 0).map((item) => ({ label: item.label, value: item.value }))}
									emptyLabel="Ainda não há pedidos para este programa."
								/>
							</Panel>
							<Panel title="Pedidos por estado" description="Em que ponto do tratamento estão.">
								<BarList
									title="Pedidos deste programa por estado"
									items={requests.byStatus.map((item) => ({ label: item.label, value: item.value }))}
									emptyLabel="Ainda não há pedidos para este programa."
								/>
							</Panel>
						</div>
					) : null}

					{canSeeRequests ? (
						<Panel
							title="Últimos pedidos"
							description="Pedidos de proposta, brochura, inscrição e interesse recebidos para este programa."
							flush
							actions={
								requests.total > 0 ? (
									<Link href={requestsHref} className="admin-btn admin-btn-ghost admin-btn-sm">
										Ver todos
									</Link>
								) : undefined
							}
							footer={
								requests.total > latestRequests.length ? (
									<span>
										{latestRequests.length} de {plural(requests.total, "pedido", "pedidos")}
									</span>
								) : undefined
							}
						>
							{latestRequests.length === 0 ? (
								<EmptyState
									plain
									compact
									icon="ph-tray"
									title="Ainda não há pedidos para este programa"
									description="Os pedidos feitos no site a partir da página do programa aparecem aqui."
								/>
							) : (
								<ul className="bo-list">
									{latestRequests.map((request) => (
										<li key={request.id}>
											<Avatar name={request.contactName} size="sm" />
											<div className="bo-list-main">
												<Link href={`/backoffice/pedidos/${request.id}`} className="bo-list-title">
													{request.contactName}
													{leadCompany(request.companyName) ? ` · ${leadCompany(request.companyName)}` : ""}
												</Link>
												<span className="bo-list-meta">
													{request.kindLabel} · {formatAge(request.createdAt)}
												</span>
											</div>
											<span className="bo-list-aside">
												<StatusBadge tone={REQUEST_TONE[request.status]} dot>
													{request.statusLabel}
												</StatusBadge>
											</span>
										</li>
									))}
								</ul>
							)}
						</Panel>
					) : null}

					{canSeeEnrolees ? (
						<Panel
							title="Últimas inscrições"
							description="Quem se inscreveu mais recentemente e em que ponto está."
							flush
							actions={
								enrolments.total > 0 ? (
									<Link href={enroleesHref} className="admin-btn admin-btn-ghost admin-btn-sm">
										Ver todos
									</Link>
								) : undefined
							}
							footer={
								enrolments.total > 0 ? (
									<span className="bo-programas-breakdown">
										{enrolments.byStatus.map((item) => (
											<span key={item.status}>
												{item.label}: <strong>{formatNumber(item.value)}</strong>
											</span>
										))}
									</span>
								) : undefined
							}
						>
							{latestEnrolments.length === 0 ? (
								<EmptyState
									plain
									compact
									icon="ph-users"
									title="Ainda não há inscritos"
									description={
										course.status === "published"
											? "As inscrições feitas no site aparecem aqui."
											: "O programa só aceita inscrições depois de publicado."
									}
								/>
							) : (
								<ul className="bo-list">
									{latestEnrolments.map((enrolment) => (
										<li key={enrolment.id}>
											<Avatar name={enrolment.name} size="sm" />
											<div className="bo-list-main">
												<span className="bo-list-title">{enrolment.name}</span>
												<span className="bo-list-meta">
													{enrolment.email} · inscrito {formatAge(enrolment.createdAt)}
												</span>
											</div>
											<span className="bo-list-aside">
												<StatusBadge tone={ENROLMENT_STATUS_TONE[enrolment.status]} dot>
													{enrolment.statusLabel}
													{enrolment.status === "in_progress" ? ` · ${enrolment.progress}%` : ""}
												</StatusBadge>
											</span>
										</li>
									))}
								</ul>
							)}
						</Panel>
					) : null}

					{activity ? (
						<Panel title="Últimas alterações" description="Quem mexeu neste programa e quando.">
							<Timeline
								label="Últimas alterações ao programa"
								empty="Ainda não há alterações registadas para este programa."
								items={activity.map((row) => ({
									id: row.id,
									title: row.summary,
									meta: `${row.actorName} · ${formatDateTime(row.createdAt)}`,
									icon:
										row.action === "course.create"
											? "ph-plus-circle"
											: row.action === "course.status"
												? "ph-arrows-clockwise"
												: "ph-pencil-simple",
								}))}
							/>
						</Panel>
					) : null}
				</div>

				<div className="bo-stack">
					<Panel
						className="bo-programas-overview-edition"
						title={course.editionState === "past" ? "Última edição" : "Próxima edição"}
						actions={
							canManage ? (
								<Link href={`${editHref}#edicao`} className="admin-btn admin-btn-ghost admin-btn-sm">
									{dates ? "Alterar" : "Marcar datas"}
								</Link>
							) : undefined
						}
					>
						{dates ? (
							<div className="bo-stack-sm">
								<div className="bo-programas-edition-head">
									<p className="bo-programas-edition-dates">{dates}</p>
									<StatusBadge tone={situation.tone}>{situation.label}</StatusBadge>
								</div>
								<SeatsMeter seats={course.seats} enrolled={course.enrolled} size="md" />
								<DefinitionList
									items={[
										{ label: "Modalidade", value: MODALITY_LABEL[course.modality] },
										{ label: "Duração", value: duration ?? "" },
									]}
									emptyValue={<span className="bo-muted">Por definir</span>}
								/>
								{course.editionState === "past" ? (
									<p className="admin-help">
										Esta edição já terminou: o programa conta como «sem edição marcada» até ter novas datas.
									</p>
								) : null}
							</div>
						) : (
							<EmptyState
								plain
								compact
								icon="ph-calendar-blank"
								title="Sem edição marcada"
								description={
									canManage
										? "Marque as datas para o programa aparecer no calendário do site."
										: "Quando a gestão de formação marcar as datas, elas aparecem aqui."
								}
							/>
						)}
					</Panel>

					<Panel
						title="Formadores"
						actions={
							canSeeInstructors ? (
								<Link href="/backoffice/instrutores" className="admin-btn admin-btn-ghost admin-btn-sm">
									Ver todos
								</Link>
							) : undefined
						}
						flush={course.instructors.length > 0}
					>
						{course.instructors.length === 0 ? (
							<EmptyState
								plain
								compact
								icon="ph-chalkboard-teacher"
								title="Sem formador atribuído"
								description={
									canManage ? (
										<>
											Escolha quem lecciona o programa em <Link href={editHref}>Editar</Link>.
										</>
									) : (
										"A gestão de formação ainda não indicou quem lecciona o programa."
									)
								}
							/>
						) : (
							<ul className="bo-list">
								{course.instructors.map((instructor, index) => (
									<li key={instructor.id}>
										<Avatar name={instructor.name} size="sm" />
										<div className="bo-list-main">
											<span className="bo-list-title">{instructor.name}</span>
											{index === 0 && course.instructors.length > 1 ? (
												<span className="bo-list-meta">Formador principal</span>
											) : null}
										</div>
									</li>
								))}
							</ul>
						)}
					</Panel>

					<Panel
						title="Ficha do programa"
						actions={<CourseStatusBadge status={course.status} />}
					>
						<DefinitionList items={sheet} emptyValue={<span className="bo-muted">Por definir</span>} />
					</Panel>
				</div>
			</div>
		</div>
	);
}
