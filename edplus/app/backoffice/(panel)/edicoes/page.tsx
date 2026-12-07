import Link from "next/link";
import { CourseStatusBadge, SeatsMeter } from "@/app/backoffice/components/programas/cells";
import {
	MODALITY_LABEL,
	OFFER_TYPE_SHORT,
	editionSituation,
	formatCourseDuration,
	formatEditionDates,
} from "@/app/backoffice/components/programas/meta";
import {
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Pagination,
	Panel,
	StatusBadge,
	Tabs,
	buildHref,
	formatNumber,
	paramValue,
	type DataTableColumn,
} from "@/app/backoffice/components/ui";
import { getEditionsAgenda, type CourseListRow, type EditionMonth } from "@/db/queries/backoffice/courses";
import { requirePermission } from "@/lib/admin-auth";
import { MONTHS_SHORT_PT, formatDay } from "@/lib/backoffice-period";
import { can, canAny } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Edições" };

const BASE = "/backoffice/edicoes";

type Tab = "proximas" | "realizadas" | "sem-data";

function plural(count: number, one: string, many: string) {
	return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

// Uma edição na agenda: dia de início em destaque, programa, datas, modalidade e ocupação.
function EditionItem({
	edition,
	canManage,
	canSeeEnrolees,
}: {
	edition: CourseListRow;
	canManage: boolean;
	canSeeEnrolees: boolean;
}) {
	const situation = editionSituation(edition.editionState, edition.daysUntilStart);
	const start = edition.startDate ?? "";
	const base = `/backoffice/cursos/${edition.id}`;
	const details = [
		formatEditionDates(edition.startDate, edition.endDate),
		MODALITY_LABEL[edition.modality],
		formatCourseDuration(edition.durationMinutes),
		edition.instructors.length ? edition.instructors.map((instructor) => instructor.name).join(", ") : null,
	].filter(Boolean);

	return (
		<li className={`bo-programas-edition${edition.editionState === "running" ? " is-running" : ""}`}>
			<div className="bo-programas-edition-day" aria-hidden>
				<strong>{Number(start.slice(8, 10))}</strong>
				<span>{MONTHS_SHORT_PT[Number(start.slice(5, 7)) - 1]}</span>
			</div>
			<div className="bo-programas-edition-main">
				<Link href={base} className="bo-programas-edition-title">
					{edition.title}
				</Link>
				<p className="bo-programas-edition-meta">{details.join(" · ")}</p>
				<div className="bo-cluster">
					<StatusBadge tone={situation.tone} dot={edition.editionState === "running"}>
						{situation.label}
					</StatusBadge>
					{edition.status === "published" ? null : <CourseStatusBadge status={edition.status} />}
					{edition.status === "draft" ? <span className="bo-text-12 bo-muted">Ainda não aparece no site</span> : null}
				</div>
			</div>
			<div className="bo-programas-edition-seats">
				<SeatsMeter seats={edition.seats} enrolled={edition.enrolled} size="md" />
			</div>
			<div className="bo-programas-edition-links">
				{canSeeEnrolees ? (
					<Link
						href={`${base}?separador=inscritos`}
						className="admin-btn admin-btn-ghost admin-btn-sm bo-programas-touch"
						aria-label={`Ver os inscritos de ${edition.title}`}
					>
						Inscritos
					</Link>
				) : null}
				{canManage ? (
					<Link
						href={`${base}?separador=editar#edicao`}
						className="admin-btn admin-btn-outline admin-btn-sm bo-programas-touch"
						// Cada programa tem uma edição de cada vez: depois de realizada, mudar as datas é marcar a seguinte.
						aria-label={
							edition.editionState === "past"
								? `Marcar a próxima edição de ${edition.title}`
								: `Alterar as datas de ${edition.title}`
						}
					>
						{edition.editionState === "past" ? "Marcar próxima" : "Alterar datas"}
					</Link>
				) : null}
			</div>
		</li>
	);
}

// Um mês da agenda, com as suas edições e o total de inscritos.
function MonthPanel({
	month,
	canManage,
	canSeeEnrolees,
}: {
	month: EditionMonth;
	canManage: boolean;
	canSeeEnrolees: boolean;
}) {
	const enrolled = month.editions.reduce((sum, edition) => sum + edition.enrolled, 0);

	return (
		<Panel
			title={month.label}
			description={`${plural(month.editions.length, "edição", "edições")} · ${plural(enrolled, "inscrito", "inscritos")}`}
			flush
		>
			<ol className="bo-programas-agenda" aria-label={`Edições de ${month.label}`}>
				{month.editions.map((edition) => (
					<EditionItem key={edition.id} edition={edition} canManage={canManage} canSeeEnrolees={canSeeEnrolees} />
				))}
			</ol>
		</Panel>
	);
}

export default async function EditionsPage({
	searchParams,
}: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const session = await requirePermission("courses.view");
	const params = await searchParams;
	const role = session.user.role;
	const canManage = can(role, "courses.manage");
	const canSeeEnrolees = canAny(role, ["enrolments.view", "enrolments.own"]);
	const canSeeRequests = can(role, "leads.view");

	const agenda = await getEditionsAgenda();
	const { totals } = agenda;

	// "Sem edição marcada": publicados sem data e publicados cuja data já passou
	// (uns e outros precisam de novas datas). Com acesso aos pedidos, os mais pedidos primeiro.
	const pastPublished = agenda.past.flatMap((month) => month.editions).filter((edition) => edition.status === "published");
	const unscheduled = [...agenda.withoutDate, ...pastPublished].sort(
		(a, b) => (canSeeRequests ? b.requests.total - a.requests.total : 0) || a.title.localeCompare(b.title, "pt")
	);

	const requested = paramValue(params, "separador");
	const tab: Tab = requested === "realizadas" || requested === "sem-data" ? requested : "proximas";
	const months = tab === "realizadas" ? agenda.past : agenda.upcoming;
	const scheduled = totals.upcoming + totals.running;
	const next = agenda.upcoming.flatMap((month) => month.editions).find((edition) => edition.editionState === "upcoming");

	const unscheduledColumns: DataTableColumn<CourseListRow>[] = [
		{
			key: "programa",
			header: "Programa",
			main: true,
			cell: (row) => (
				<>
					<Link href={`/backoffice/cursos/${row.id}`} className="bo-cell-title">
						{row.title}
					</Link>
					<span className="bo-cell-sub">
						{[OFFER_TYPE_SHORT[row.offerType], row.categories[0]?.name].filter(Boolean).join(" · ")}
					</span>
				</>
			),
		},
		{
			key: "ultima",
			header: "Última edição",
			nowrap: true,
			cell: (row) =>
				row.startDate ? (
					<>
						{formatEditionDates(row.startDate, row.endDate)}
						<span className="bo-cell-sub">Já realizada</span>
					</>
				) : (
					<span className="bo-muted">Nunca teve data</span>
				),
		},
		...(canSeeRequests
			? [
					{
						key: "pedidos",
						header: "Pedidos recebidos",
						numeric: true,
						cell: (row: CourseListRow) => (
							<>
								{formatNumber(row.requests.total)}
								{row.requests.open > 0 ? (
									<span className="bo-cell-sub bo-nowrap">{formatNumber(row.requests.open)} em aberto</span>
								) : null}
							</>
						),
					},
				]
			: []),
		{
			key: "inscritos",
			header: "Inscritos",
			numeric: true,
			cell: (row) => formatNumber(row.enrolled),
		},
		{
			key: "accoes",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (row) =>
				canManage ? (
					<Link
						href={`/backoffice/cursos/${row.id}?separador=editar#edicao`}
						className="admin-btn admin-btn-outline admin-btn-sm bo-programas-touch"
						aria-label={`Marcar datas para ${row.title}`}
					>
						Marcar datas
					</Link>
				) : (
					<Link
						href={`/backoffice/cursos/${row.id}`}
						className="admin-btn admin-btn-ghost admin-btn-sm bo-programas-touch"
						aria-label={`Abrir ${row.title}`}
					>
						Abrir
					</Link>
				),
		},
	];

	return (
		<div>
			<PageHeader
				title="Edições"
				description="A agenda dos programas: o que está a decorrer, o que vem a seguir, o que já se realizou e o que ainda não tem data."
				actions={
					<Link href="/backoffice/cursos" className="admin-btn admin-btn-outline">
						<i className="ph ph-graduation-cap" aria-hidden />
						Ver programas
					</Link>
				}
			/>

			<div className="bo-stack">
				<KpiGrid columns={5} label="Indicadores das edições">
					<KpiCard
						label="A decorrer"
						value={totals.running}
						icon="ph-play-circle"
						tone="green"
						hint={totals.running === 0 ? "Nenhuma edição em curso hoje" : "Edições em curso hoje"}
						highlight
					/>
					<KpiCard
						label="Por começar"
						value={totals.upcoming}
						icon="ph-calendar-dots"
						hint={next?.startDate ? `A próxima começa a ${formatDay(next.startDate)}` : "Sem edições futuras marcadas"}
						href={BASE}
					/>
					<KpiCard
						label="Inscritos nas edições marcadas"
						value={totals.enrolled}
						icon="ph-users"
						tone="teal"
						hint={totals.seats > 0 ? `em ${plural(totals.seats, "vaga", "vagas")}` : "Sem vagas definidas"}
					/>
					<KpiCard
						label="Ocupação média"
						value={totals.avgOccupancy}
						format="percent"
						icon="ph-chart-pie-slice"
						tone="orange"
						hint={
							totals.avgOccupancy === null
								? "Sem edições marcadas com vagas definidas"
								: "Média das edições marcadas com vagas definidas"
						}
					/>
					<KpiCard
						label="Sem edição marcada"
						value={unscheduled.length}
						icon="ph-calendar-x"
						tone="yellow"
						hint="Programas publicados sem data ou com a data já passada"
						href={buildHref(BASE, null, { separador: "sem-data" })}
					/>
				</KpiGrid>

				<div>
					<Tabs
						items={[
							{ value: "proximas", label: "Próximas", icon: "ph-calendar-dots", count: scheduled },
							{ value: "realizadas", label: "Realizadas", icon: "ph-calendar-check", count: totals.past },
							{ value: "sem-data", label: "Sem edição marcada", icon: "ph-calendar-x", count: unscheduled.length },
						]}
						current={tab}
						basePath={BASE}
						searchParams={params}
						defaultValue="proximas"
						label="Vistas da agenda"
					/>

					{tab === "sem-data" ? (
						<DataTable
							caption="Programas publicados sem edição marcada"
							columns={unscheduledColumns}
							rows={unscheduled}
							rowKey={(row) => row.id}
							footer={
								<Pagination
									page={1}
									pageSize={Math.max(1, unscheduled.length)}
									total={unscheduled.length}
									basePath={BASE}
									itemLabel={["programa sem edição marcada", "programas sem edição marcada"]}
								/>
							}
							empty={
								<EmptyState
									plain
									icon="ph-calendar-check"
									title="Todos os programas publicados têm edição marcada"
									description="Quando um programa publicado ficar sem data, ou a data passar, aparece aqui."
								/>
							}
						/>
					) : months.length === 0 ? (
						<EmptyState
							icon={tab === "realizadas" ? "ph-calendar-check" : "ph-calendar-blank"}
							title={tab === "realizadas" ? "Ainda não há edições realizadas" : "Não há edições marcadas"}
							description={
								tab === "realizadas"
									? "As edições passam para aqui quando a data de fim já passou."
									: canManage
										? "Marque as datas de um programa para ele aparecer na agenda e no calendário do site."
										: "As edições aparecem aqui quando a gestão de formação marcar as datas."
							}
							action={
								tab === "proximas" && unscheduled.length > 0 ? (
									<Link href={buildHref(BASE, null, { separador: "sem-data" })} className="admin-btn admin-btn-outline">
										Ver programas sem edição marcada
									</Link>
								) : undefined
							}
						/>
					) : (
						<div className="bo-stack">
							{months.map((month) => (
								<MonthPanel key={month.month} month={month} canManage={canManage} canSeeEnrolees={canSeeEnrolees} />
							))}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
