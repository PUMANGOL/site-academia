import Link from "next/link";
import {
	Avatar,
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	ProgressBar,
	StatusBadge,
	TableToolbar,
	buildHref,
	paramValue,
	parsePage,
	parseSort,
	type DataTableColumn,
	type SearchParamsInput,
} from "@/app/backoffice/components/ui";
import type { CourseOverview } from "@/db/queries/backoffice/courses";
import {
	isEnrolmentStatus,
	listEnrolments,
	type EnrolmentListRow,
	type EnrolmentSortKey,
} from "@/db/queries/backoffice/enrolments";
import { formatDate } from "@/lib/backoffice-period";
import EnrolmentEdit from "./enrolment-edit";
import { ENROLMENT_STATUS_TONE, seatsSummary } from "./meta";

const SORT_KEYS = ["formando", "inscricao", "estado", "progresso"] as const;
type SortParam = (typeof SORT_KEYS)[number];
const SORT_BY: Record<SortParam, EnrolmentSortKey> = {
	formando: "student",
	inscricao: "created",
	estado: "status",
	progresso: "progress",
};

// Separador "Inscritos" de um programa: quem está inscrito, em que estado e com que
// progresso. A pesquisa, o filtro, a ordenação e a paginação vivem no endereço.
export default async function EnroleesTab({
	overview,
	params,
	canManage,
}: {
	overview: CourseOverview;
	params: SearchParamsInput;
	// enrolments.manage: mostra o botão para alterar o estado de cada inscrição.
	canManage: boolean;
}) {
	const { course, enrolments } = overview;
	const basePath = `/backoffice/cursos/${course.id}`;
	const statusParam = paramValue(params, "estado");
	const sort = parseSort<SortParam>(params, SORT_KEYS, { key: "inscricao", direction: "desc" });

	const list = await listEnrolments(
		{
			courseId: course.id,
			search: paramValue(params, "q"),
			status: isEnrolmentStatus(statusParam) ? statusParam : null,
		},
		{ by: SORT_BY[sort.key], direction: sort.direction },
		{ page: parsePage(params) }
	);

	const count = (status: string) => enrolments.byStatus.find((item) => item.status === status)?.value ?? 0;
	const completed = count("completed");
	const seats = seatsSummary(course.seats, course.enrolled);
	const filterHref = (status: string) =>
		buildHref(basePath, params, { estado: status, pagina: null, q: null });

	const columns: DataTableColumn<EnrolmentListRow>[] = [
		{
			key: "formando",
			header: "Formando",
			sortKey: "formando",
			main: true,
			cell: (row) => (
				<div className="bo-cell-media">
					<Avatar name={row.user.name} size="sm" />
					<div>
						<span className="bo-cell-title">{row.user.name}</span>
						<span className="bo-cell-sub">{row.user.email}</span>
					</div>
				</div>
			),
		},
		{
			key: "inscricao",
			header: "Inscrito em",
			sortKey: "inscricao",
			nowrap: true,
			cell: (row) => formatDate(row.createdAt),
		},
		{
			key: "estado",
			header: "Estado",
			sortKey: "estado",
			nowrap: true,
			cell: (row) => (
				<StatusBadge tone={ENROLMENT_STATUS_TONE[row.status]} dot>
					{row.statusLabel}
				</StatusBadge>
			),
		},
		{
			key: "progresso",
			header: "Progresso",
			sortKey: "progresso",
			className: "bo-programas-col-progress",
			cell: (row) => (
				<ProgressBar
					value={row.progress}
					valueLabel={`${row.progress}%`}
					tone={row.status === "completed" ? "success" : "brand"}
					size="sm"
					className="bo-programas-progress"
				/>
			),
		},
		{
			key: "conclusao",
			header: "Concluído em",
			nowrap: true,
			cell: (row) => (row.completedAt ? formatDate(row.completedAt) : <span className="bo-muted">—</span>),
		},
		...(canManage
			? [
					{
						key: "accoes",
						header: <span className="sr-only">Acções</span>,
						actions: true,
						cell: (row: EnrolmentListRow) => (
							<EnrolmentEdit id={row.id} learner={row.user.name} status={row.status} progress={row.progress} />
						),
					},
				]
			: []),
	];

	return (
		<div className="bo-stack">
			<KpiGrid columns={4} label="Indicadores das inscrições do programa">
				<KpiCard
					label="Inscritos"
					value={enrolments.total}
					icon="ph-users"
					hint={seats.ratio ? `${seats.label} · ${seats.note.toLowerCase()}` : seats.note}
					highlight
				/>
				<KpiCard
					label="Por iniciar"
					value={count("not_started")}
					icon="ph-hourglass-simple"
					tone="yellow"
					hint="Inscritos que ainda não começaram"
					href={filterHref("not_started")}
				/>
				<KpiCard
					label="Em curso"
					value={count("in_progress")}
					icon="ph-play-circle"
					tone="teal"
					hint="Já começaram e ainda não concluíram"
					href={filterHref("in_progress")}
				/>
				<KpiCard
					label="Concluíram"
					value={completed}
					icon="ph-seal-check"
					tone="green"
					hint={
						enrolments.total > 0
							? `${Math.round((completed / enrolments.total) * 100)}% dos inscritos`
							: "Ainda sem inscritos"
					}
					href={filterHref("completed")}
				/>
			</KpiGrid>

			{enrolments.total === 0 ? (
				<EmptyState
					icon="ph-users"
					title="Ainda não há inscritos neste programa"
					description={
						course.status === "published"
							? "As inscrições feitas no site aparecem aqui assim que chegarem."
							: "O programa só aceita inscrições no site depois de publicado."
					}
				/>
			) : (
				<DataTable
					caption={`Inscritos em ${course.title}`}
					columns={columns}
					rows={list.rows}
					rowKey={(row) => row.id}
					sort={sort}
					basePath={basePath}
					searchParams={params}
					pagination={{ page: list.page, pageSize: list.pageSize, total: list.total, itemLabel: ["inscrito", "inscritos"] }}
					toolbar={
						<TableToolbar
							basePath={basePath}
							searchParams={params}
							search={{ placeholder: "Nome ou e-mail", label: "Pesquisar formando" }}
							filters={[
								{
									name: "estado",
									label: "Estado",
									options: enrolments.byStatus.map((item) => ({ value: item.status, label: item.label })),
								},
							]}
							actions={
								<Link href={`/backoffice/inscricoes?curso=${course.id}`} className="admin-btn admin-btn-outline">
									<i className="ph ph-list-magnifying-glass" aria-hidden />
									Abrir nas inscrições
								</Link>
							}
						/>
					}
					empty={
						<EmptyState
							plain
							icon="ph-magnifying-glass"
							title="Nenhum inscrito corresponde aos filtros"
							description="Experimente outra pesquisa ou outro estado."
							action={
								<Link
									href={buildHref(basePath, params, { q: null, estado: null, pagina: null })}
									className="admin-btn admin-btn-outline"
								>
									<i className="ph ph-x" aria-hidden />
									Limpar filtros
								</Link>
							}
						/>
					}
				/>
			)}
		</div>
	);
}
