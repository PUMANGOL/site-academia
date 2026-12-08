import Link from "next/link";
import { redirect } from "next/navigation";
import { CourseStatusBadge, EditionDates, SeatsMeter } from "@/app/backoffice/components/programas/cells";
import {
	AUDIENCE_LEVEL_LABEL,
	COURSE_STATUS_LABEL,
	EDITION_PARAM,
	MODALITY_LABEL,
	OFFER_PARAM,
	OFFER_TYPE_SHORT,
	STATUS_PARAM,
	formatCourseDuration,
	formatEditionDates,
	fromParam,
	seatsSummary,
} from "@/app/backoffice/components/programas/meta";
import { FlashProvider, FlashRegion } from "@/app/backoffice/components/inscricoes/flash";
import ProgrammeActions from "@/app/backoffice/components/programas/programme-actions";
import {
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	TableToolbar,
	buildHref,
	formatNumber,
	paramValue,
	parsePage,
	parseSort,
	type DataTableColumn,
	type ToolbarFilter,
} from "@/app/backoffice/components/ui";
import {
	getCategoriesWithCounts,
	getCourseKpis,
	getInstructorsWithCounts,
	listCourses,
	type CourseListRow,
	type CourseSortKey,
} from "@/db/queries/backoffice/courses";
import { getOwnCourseIds, requirePermission } from "@/lib/admin-auth";
import { can, canAny } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Programas" };

const BASE = "/backoffice/cursos";

// Colunas ordenáveis: o nome no endereço (em português) e a chave da consulta.
const SORT_KEYS = ["programa", "oferta", "edicao", "ocupacao", "pedidos", "estado"] as const;
type SortParam = (typeof SORT_KEYS)[number];
const SORT_BY: Record<SortParam, CourseSortKey> = {
	programa: "title",
	oferta: "offer",
	edicao: "edition",
	ocupacao: "occupancy",
	pedidos: "requests",
	estado: "status",
};

function plural(count: number, one: string, many: string) {
	return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

export default async function ProgrammesPage({
	searchParams,
}: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const session = await requirePermission(["courses.view", "courses.own"]);
	const params = await searchParams;
	const role = session.user.role;

	// Um formador (courses.own) só vê os programas que lecciona.
	const ownOnly = !can(role, "courses.view");
	const scope = ownOnly ? await getOwnCourseIds(session) : undefined;
	const canManage = can(role, "courses.manage");
	const canSeeRequests = can(role, "leads.view");
	const canSeeEnrolees = canAny(role, ["enrolments.view", "enrolments.own"]);

	const [kpis, categories, instructors] = await Promise.all([
		getCourseKpis({ scope }),
		getCategoriesWithCounts(),
		ownOnly ? Promise.resolve([]) : getInstructorsWithCounts(),
	]);

	const areaSlug = paramValue(params, "area");
	const instructorId = paramValue(params, "formador");
	const sort = parseSort<SortParam>(params, SORT_KEYS, { key: "programa", direction: "asc" });
	const list = await listCourses(
		{
			search: paramValue(params, "q"),
			status: fromParam(STATUS_PARAM, paramValue(params, "estado")),
			offerType: fromParam(OFFER_PARAM, paramValue(params, "oferta")),
			categoryId: categories.find((category) => category.slug === areaSlug)?.id ?? null,
			instructorId: ownOnly ? null : instructorId || null,
			edition: fromParam(EDITION_PARAM, paramValue(params, "edicao")),
			scope,
		},
		{ by: SORT_BY[sort.key], direction: sort.direction },
		{ page: parsePage(params) }
	);

	// Página para lá da última (a lista encolheu depois de uma acção, ou uma ligação antiga):
	// volta à última página que existe, em vez de uma tabela vazia.
	if (list.rows.length === 0 && list.total > 0 && list.page > list.pageCount) {
		redirect(buildHref(BASE, params, { pagina: list.pageCount > 1 ? list.pageCount : null }));
	}

	const filters: ToolbarFilter[] = [
		{
			name: "area",
			label: "Área",
			allLabel: "Todas",
			options: categories.map((category) => ({ value: category.slug, label: category.name.pt })),
		},
		{
			name: "oferta",
			label: "Tipo de oferta",
			options: [
				{ value: "executiva", label: "Programas executivos" },
				{ value: "tecnica", label: "Formação técnica e operacional" },
			],
		},
		{
			name: "estado",
			label: "Estado",
			options: [
				{ value: "publicado", label: "Publicado" },
				{ value: "rascunho", label: "Rascunho" },
				{ value: "arquivado", label: "Arquivado" },
			],
		},
		...(ownOnly
			? []
			: [
					{
						name: "formador",
						label: "Formador",
						options: instructors.map((instructor) => ({ value: instructor.id, label: instructor.name })),
					},
				]),
		{
			name: "edicao",
			label: "Edição",
			allLabel: "Com ou sem data",
			options: [
				{ value: "marcada", label: "Com edição marcada" },
				{ value: "sem-data", label: "Sem edição marcada" },
			],
		},
	];

	const columns: DataTableColumn<CourseListRow>[] = [
		{
			key: "programa",
			header: "Programa",
			sortKey: "programa",
			main: true,
			className: "bo-programas-col-title",
			cell: (row) => (
				<>
					<Link href={`${BASE}/${row.id}`} className="bo-cell-title">
						{row.title}
					</Link>
					<span className="bo-cell-sub">
						{[
							MODALITY_LABEL[row.modality],
							formatCourseDuration(row.durationMinutes),
							row.isFree ? "Gratuito" : null,
							row.isFeatured ? "Em destaque" : null,
						]
							.filter(Boolean)
							.join(" · ")}
					</span>
					{/* No telemóvel as outras colunas ficam fora do ecrã (a tabela desloca-se para o lado):
					    o essencial repete-se aqui. Os leitores de ecrã lêem-no nas colunas próprias. */}
					<span className="bo-cell-sub bo-programas-narrow" aria-hidden>
						{[
							COURSE_STATUS_LABEL[row.status],
							formatEditionDates(row.startDate, row.endDate) ?? "Sem data",
							seatsSummary(row.seats, row.enrolled).label,
						].join(" · ")}
					</span>
				</>
			),
		},
		{
			key: "oferta",
			header: "Oferta e níveis",
			sortKey: "oferta",
			cell: (row) => (
				<>
					<span className="bo-nowrap">{OFFER_TYPE_SHORT[row.offerType]}</span>
					<span className="bo-cell-sub">
						{row.audienceLevels.length
							? row.audienceLevels.map((level) => AUDIENCE_LEVEL_LABEL[level]).join(" · ")
							: "Níveis por definir"}
					</span>
				</>
			),
		},
		{
			key: "area",
			header: "Área",
			className: "bo-programas-col-area",
			cell: (row) => {
				const main = row.categories.find((category) => category.slug === row.area) ?? row.categories[0];
				if (!main) return <span className="bo-muted">Sem área</span>;
				const others = row.categories.length - 1;
				return (
					<>
						<span>{main.name}</span>
						{others > 0 ? (
							<span className="bo-cell-sub">{others === 1 ? "e mais 1 categoria" : `e mais ${others} categorias`}</span>
						) : null}
					</>
				);
			},
		},
		{
			// A edição marcada (a decorrer ou por começar) ou a última, já realizada: a linha diz qual.
			key: "edicao",
			header: "Edição",
			sortKey: "edicao",
			cell: (row) => (
				<EditionDates
					startDate={row.startDate}
					endDate={row.endDate}
					state={row.editionState}
					daysUntilStart={row.daysUntilStart}
				/>
			),
		},
		{
			key: "ocupacao",
			header: "Vagas e ocupação",
			sortKey: "ocupacao",
			className: "bo-programas-col-seats",
			cell: (row) => <SeatsMeter seats={row.seats} enrolled={row.enrolled} />,
		},
		...(canSeeRequests
			? [
					{
						key: "pedidos",
						header: "Pedidos",
						sortKey: "pedidos",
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
			key: "estado",
			header: "Estado",
			sortKey: "estado",
			nowrap: true,
			cell: (row) => <CourseStatusBadge status={row.status} />,
		},
		{
			key: "accoes",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (row) => (
				<ProgrammeActions
					id={row.id}
					title={row.title}
					slug={row.slug}
					status={row.status}
					enrolled={row.enrolled}
					canSeeEnrolees={canSeeEnrolees}
				/>
			),
		},
	];

	const hasFilters = ["q", "area", "oferta", "estado", "formador", "edicao"].some((name) => paramValue(params, name) !== "");

	// O FlashProvider recebe as confirmações das acções de cada linha (eliminar um programa)
	// e o aviso deixado pela página de um programa eliminado a partir do seu cabeçalho.
	return (
		<FlashProvider>
			<div>
				<PageHeader
					title={ownOnly ? "Os meus programas" : "Programas"}
					description={
						ownOnly
							? "Os programas que lecciona, com a próxima edição e a ocupação de cada um."
							: "O catálogo da Academia: oferta, próxima edição, ocupação e pedidos recebidos por programa."
					}
					actions={
						<>
							{ownOnly ? null : (
								<Link href="/backoffice/edicoes" className="admin-btn admin-btn-outline">
									<i className="ph ph-calendar-dots" aria-hidden />
									Ver agenda de edições
								</Link>
							)}
							{canManage ? (
								<Link href={`${BASE}/novo`} className="admin-btn admin-btn-primary">
									<i className="ph ph-plus" aria-hidden />
									Novo programa
								</Link>
							) : null}
						</>
					}
				/>

				<div className="bo-stack">
					{ownOnly ? (
						<KpiGrid columns={4} label="Indicadores dos meus programas">
							<KpiCard
								label="Programas que lecciono"
								value={kpis.total}
								icon="ph-graduation-cap"
								hint={`${plural(kpis.published, "publicado", "publicados")} no site`}
								highlight
							/>
							<KpiCard
								label="Com edição marcada"
								value={kpis.scheduled}
								icon="ph-calendar-check"
								tone="green"
								hint="Publicados, a decorrer ou por começar"
								// O mesmo critério da contagem: só publicados (um rascunho com datas não conta).
								href={buildHref(BASE, null, { estado: "publicado", edicao: "marcada", ordenar: "edicao", dir: "asc" })}
							/>
							<KpiCard
								label="Inscritos nas edições marcadas"
								value={kpis.enrolled}
								icon="ph-users"
								tone="teal"
								hint={kpis.seats > 0 ? `em ${plural(kpis.seats, "vaga", "vagas")}` : "Sem limite de vagas definido"}
							/>
							<KpiCard
								label="Ocupação média"
								value={kpis.avgOccupancy}
								format="percent"
								icon="ph-chart-pie-slice"
								tone="orange"
								hint={
									kpis.avgOccupancy === null
										? "Sem edições marcadas com vagas definidas"
										: "Média das edições marcadas com vagas definidas"
								}
							/>
						</KpiGrid>
					) : (
						<KpiGrid columns={5} label="Indicadores do catálogo">
							<KpiCard
								label="Programas publicados"
								value={kpis.published}
								icon="ph-graduation-cap"
								hint={`${plural(kpis.draft, "rascunho", "rascunhos")} · ${plural(kpis.archived, "arquivado", "arquivados")}`}
								href={buildHref(BASE, null, { estado: "publicado" })}
								highlight
							/>
							<KpiCard
								label="Com edição marcada"
								value={kpis.scheduled}
								icon="ph-calendar-check"
								tone="green"
								hint="Publicados, a decorrer ou por começar"
								href={buildHref(BASE, null, { estado: "publicado", edicao: "marcada", ordenar: "edicao", dir: "asc" })}
							/>
							<KpiCard
								label="Começam em 60 dias"
								value={kpis.upcoming60}
								icon="ph-calendar-dots"
								tone="teal"
								hint="Edições com início nos próximos 60 dias"
								href="/backoffice/edicoes"
							/>
							<KpiCard
								label="Sem edição marcada"
								value={kpis.withoutDate}
								icon="ph-calendar-x"
								tone="yellow"
								hint={
									kpis.withPastEdition > 0
										? `Publicados sem data; ${plural(kpis.withPastEdition, "tem", "têm")} a data já passada`
										: "Publicados sem data de início"
								}
								href={buildHref(BASE, null, { estado: "publicado", edicao: "sem-data" })}
							/>
							<KpiCard
								label="Ocupação média"
								value={kpis.avgOccupancy}
								format="percent"
								icon="ph-chart-pie-slice"
								tone="orange"
								hint={
									kpis.avgOccupancy === null
										? "Sem edições marcadas com vagas definidas"
										: `${plural(kpis.enrolled, "inscrito", "inscritos")} em ${plural(kpis.seats, "vaga", "vagas")} das edições marcadas`
								}
							/>
						</KpiGrid>
					)}

					<div>
						<FlashRegion />
						{kpis.total === 0 ? (
							<EmptyState
								icon="ph-graduation-cap"
								title={ownOnly ? "Ainda não tem programas atribuídos" : "Ainda não há programas"}
								description={
									ownOnly
										? "Quando a gestão de formação o indicar como formador de um programa, ele aparece aqui."
										: canManage
											? "Crie o primeiro programa para ele aparecer no catálogo do site."
											: "Os programas criados pela gestão de formação aparecem aqui."
								}
								action={
									canManage ? (
										<Link href={`${BASE}/novo`} className="admin-btn admin-btn-primary">
											<i className="ph ph-plus" aria-hidden />
											Novo programa
										</Link>
									) : undefined
								}
							/>
						) : (
							<DataTable
								className="bo-programas-list"
								caption={ownOnly ? "Os programas que lecciono" : "Programas do catálogo"}
								columns={columns}
								rows={list.rows}
								rowKey={(row) => row.id}
								sort={sort}
								basePath={BASE}
								searchParams={params}
								pagination={{ page: list.page, pageSize: list.pageSize, total: list.total, itemLabel: ["programa", "programas"] }}
								toolbar={
									<TableToolbar
										basePath={BASE}
										searchParams={params}
										search={{ placeholder: "Título do programa", label: "Pesquisar programa" }}
										filters={filters}
									/>
								}
								empty={
									<EmptyState
										plain
										icon="ph-magnifying-glass"
										title="Nenhum programa corresponde aos filtros"
										description="Experimente outra pesquisa ou retire um dos filtros."
										action={
											hasFilters ? (
												<Link href={BASE} className="admin-btn admin-btn-outline">
													<i className="ph ph-x" aria-hidden />
													Limpar filtros
												</Link>
											) : undefined
										}
									/>
								}
							/>
						)}
					</div>
				</div>
			</div>
		</FlashProvider>
	);
}
