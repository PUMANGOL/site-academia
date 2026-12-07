import Link from "next/link";
import { FormadoresProvider } from "@/app/backoffice/components/formadores/context";
import InstructorActions, {
	NewInstructorButton,
	type InstructorActionTarget,
} from "@/app/backoffice/components/formadores/instructor-actions";
import { FlashRegion } from "@/app/backoffice/components/inscricoes/flash";
import {
	Avatar,
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Pagination,
	StatusBadge,
	TableToolbar,
	Tabs,
	buildHref,
	formatNumber,
	paramValue,
	parsePage,
	parseSort,
	type DataTableColumn,
	type ToolbarFilter,
} from "@/app/backoffice/components/ui";
import { getInstructorsWithCounts, getLinkableUsers, type InstructorRow } from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";
import { ROLE_LABELS, can, toUserRole } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Formadores" };

const BASE = "/backoffice/instrutores";
const PAGE_SIZE = 24;
// Contas sem formador enviadas para a escolha da conta (o máximo de getLinkableUsers).
const LINKABLE_LIMIT = 500;

// Cinco colunas no máximo: com seis, o kit dá à tabela uma largura mínima maior e, a
// 1024 px, a conta de acesso ficava escondida no deslocamento horizontal.
type SortKey = "nome" | "programas" | "formandos";
const SORT_KEYS: readonly SortKey[] = ["nome", "programas", "formandos"];

const FILTERS: ToolbarFilter[] = [
	{
		name: "conta",
		label: "Conta de acesso",
		allLabel: "Todos",
		options: [
			{ value: "com", label: "Com conta" },
			{ value: "sem", label: "Sem conta" },
		],
	},
	{
		name: "programas",
		label: "Programas",
		allLabel: "Todos",
		options: [
			{ value: "com", label: "Com programas" },
			{ value: "sem", label: "Sem programas" },
		],
	},
];

const COURSE_STATE_SUFFIX: Record<string, string> = { draft: " (rascunho)", archived: " (arquivado)" };

function plural(count: number, one: string, many: string): string {
	return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

// O que as acções da linha precisam: todos os campos do perfil (para a edição não perder nada).
function toActionTarget(row: InstructorRow): InstructorActionTarget {
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		headlinePt: row.headline?.pt ?? "",
		headlineEn: row.headline?.en ?? "",
		bioPt: row.bio?.pt ?? "",
		bioEn: row.bio?.en ?? "",
		photoUrl: row.photoUrl ?? "",
		isFeatured: row.isFeatured,
		account: row.user ? { name: row.user.name, email: row.user.email } : null,
		user: row.user,
		courseList: row.courseList.map((course) => ({ id: course.id, title: course.title })),
	};
}

// Programas do formador: os primeiros em etiquetas com ligação, o resto em contagem.
function CourseChips({ row, limit }: { row: InstructorRow; limit: number }) {
	if (row.courseList.length === 0) return <span className="bo-muted">Sem programas atribuídos</span>;
	const rest = row.courseList.length - limit;
	return (
		<ul className="bo-inscricoes-chips" aria-label={`Programas de ${row.name}`}>
			{row.courseList.slice(0, limit).map((course) => (
				<li key={course.id}>
					<Link
						href={`/backoffice/cursos/${course.id}`}
						className="bo-chip bo-inscricoes-chip"
						title={`${course.title}${COURSE_STATE_SUFFIX[course.status] ?? ""}`}
					>
						<span className="bo-truncate">
							{course.title}
							{COURSE_STATE_SUFFIX[course.status] ?? ""}
						</span>
					</Link>
				</li>
			))}
			{rest > 0 ? (
				<li>
					<span className="bo-chip" title={row.courseList.slice(limit).map((course) => course.title).join(" · ")}>
						+{rest}
						<span className="sr-only"> {rest === 1 ? "programa" : "programas"}</span>
					</span>
				</li>
			) : null}
		</ul>
	);
}

// Conta de utilizador ligada ao formador (ou a falta dela), sempre com texto.
function AccountCell({ row }: { row: InstructorRow }) {
	if (!row.user) {
		return (
			<StatusBadge tone="neutral" icon="ph-user-circle-dashed">
				Sem conta
			</StatusBadge>
		);
	}
	const role = toUserRole(row.user.role);
	return (
		<>
			<span className="bo-strong">{row.user.name}</span>
			<span className="bo-cell-sub bo-inscricoes-email-text">{row.user.email}</span>
			{row.user.banned ? (
				<StatusBadge tone="danger" className="bo-inscricoes-badge-gap">
					Conta bloqueada
				</StatusBadge>
			) : role === "student" ? (
				<StatusBadge
					tone="warning"
					className="bo-inscricoes-badge-gap"
					title="A conta tem o perfil Estudante: não entra no backoffice."
				>
					Sem acesso ao backoffice
				</StatusBadge>
			) : role !== "instructor" ? (
				<span className="bo-cell-sub">Perfil: {ROLE_LABELS[role]}</span>
			) : null}
		</>
	);
}

export default async function InstructorsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("instructors.view");
	const role = session.user.role;
	const params = await searchParams;

	const canManage = can(role, "instructors.manage");
	const canLink = can(role, "users.manage");
	const search = paramValue(params, "q");
	const accountFilter = paramValue(params, "conta");
	const coursesFilter = paramValue(params, "programas");
	const view = paramValue(params, "vista") === "cartoes" ? "cartoes" : "tabela";
	const sort = parseSort<SortKey>(params, SORT_KEYS, { key: "nome", direction: "asc" });
	const linked = accountFilter === "com" ? true : accountFilter === "sem" ? false : null;

	const [all, linkableUsers] = await Promise.all([
		getInstructorsWithCounts(),
		// Só quem gere utilizadores pode ligar contas: os outros perfis não recebem a lista.
		canLink ? getLinkableUsers({ limit: LINKABLE_LIMIT }) : Promise.resolve([]),
	]);
	// Lista cheia = pode haver mais contas: a escolha da conta passa a procurar no servidor.
	const linkableComplete = linkableUsers.length < LINKABLE_LIMIT;
	// A pesquisa (sem acentos) e o filtro de conta fazem-se na base de dados; sem filtros
	// a lista completa já serve.
	const found = search || linked !== null ? await getInstructorsWithCounts({ search, linked }) : all;
	const filtered = found.filter((row) =>
		coursesFilter === "com" ? row.courses > 0 : coursesFilter === "sem" ? row.courses === 0 : true
	);

	// A consulta devolve por nome; as outras ordenações fazem-se aqui (são poucos formadores).
	const direction = sort.direction === "asc" ? 1 : -1;
	const sorted =
		sort.key === "nome"
			? sort.direction === "asc"
				? filtered
				: [...filtered].reverse()
			: [...filtered].sort((a, b) => {
					const order = sort.key === "programas" ? a.courses - b.courses : a.enrolees - b.enrolees;
					return order * direction || a.name.localeCompare(b.name, "pt");
				});

	const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
	const page = Math.min(parsePage(params), pageCount);
	const rows = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

	// Indicadores: sempre sobre todos os formadores, não sobre o resultado dos filtros.
	const withAccount = all.filter((row) => row.user).length;
	const withCourses = all.filter((row) => row.courses > 0).length;
	const featured = all.filter((row) => row.isFeatured).length;
	const taught = new Map<string, string>();
	for (const row of all) for (const course of row.courseList) taught.set(course.id, course.status);
	const taughtPublished = [...taught.values()].filter((status) => status === "published").length;

	const columns: DataTableColumn<InstructorRow>[] = [
		{
			key: "formador",
			header: "Formador",
			sortKey: "nome",
			main: true,
			cell: (row) => (
				<div className="bo-cell-media bo-inscricoes-trainer">
					<Avatar name={row.name} src={row.photoUrl} size="lg" />
					<div>
						<span className="bo-cell-title">{row.name}</span>
						<span className="bo-cell-sub bo-inscricoes-clamp">
							{row.headline?.pt || row.bio?.pt || "Sem especialidade indicada"}
						</span>
						{row.isFeatured ? (
							<StatusBadge tone="info" icon="ph-star" className="bo-inscricoes-badge-gap">
								Em destaque
							</StatusBadge>
						) : null}
					</div>
				</div>
			),
		},
		{
			key: "programas",
			header: "Programas",
			sortKey: "programas",
			className: "bo-inscricoes-courses-cell",
			cell: (row) => (
				<>
					{row.courses > 0 ? (
						<span className="bo-cell-sub bo-inscricoes-count">
							{plural(row.courses, "programa", "programas")}
							{row.published < row.courses ? ` · ${plural(row.published, "publicado", "publicados")}` : ""}
						</span>
					) : null}
					<CourseChips row={row} limit={2} />
				</>
			),
		},
		{
			key: "formandos",
			header: "Formandos",
			sortKey: "formandos",
			numeric: true,
			cell: (row) => (row.courses > 0 ? formatNumber(row.enrolees) : <span className="bo-muted">—</span>),
		},
		{
			key: "conta",
			header: "Conta de acesso",
			cell: (row) => <AccountCell row={row} />,
		},
		{
			key: "accoes",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (row) => <InstructorActions instructor={toActionTarget(row)} />,
		},
	];

	const viewTabs = (
		<Tabs
			variant="segmented"
			param="vista"
			basePath={BASE}
			searchParams={params}
			current={view}
			defaultValue="tabela"
			label="Vista"
			items={[
				{ value: "tabela", label: "Tabela", icon: "ph-list-bullets" },
				{ value: "cartoes", label: "Cartões", icon: "ph-squares-four" },
			]}
		/>
	);

	const toolbar = (
		<TableToolbar
			basePath={BASE}
			searchParams={params}
			search={{ placeholder: "Nome, especialidade ou conta" }}
			filters={FILTERS}
			actions={viewTabs}
		/>
	);

	const emptyState =
		all.length === 0 ? (
			<EmptyState
				icon="ph-chalkboard-teacher"
				title="Ainda não há formadores"
				description={
					canManage
						? "Crie o perfil de cada formador para o poder atribuir aos programas e mostrá-lo no site."
						: "Os formadores aparecem aqui quando a equipa de formação criar os perfis."
				}
				action={canManage ? <NewInstructorButton /> : null}
				plain
			/>
		) : (
			<EmptyState
				icon="ph-magnifying-glass"
				title="Nenhum formador corresponde aos filtros"
				description="Experimente outra pesquisa ou retire um dos filtros."
				action={
					<Link
						href={buildHref(BASE, params, { q: null, conta: null, programas: null, pagina: null })}
						className="admin-btn admin-btn-outline"
						scroll={false}
					>
						Limpar filtros
					</Link>
				}
				plain
			/>
		);

	const pagination = {
		page,
		pageSize: PAGE_SIZE,
		total: sorted.length,
		itemLabel: ["formador", "formadores"] as const,
	};

	return (
		<FormadoresProvider linkableUsers={linkableUsers} complete={linkableComplete}>
			<div>
				<PageHeader
					title="Formadores"
					description="Quem lecciona os programas da Academia: perfil público, programas atribuídos e conta de acesso ao backoffice."
					breadcrumbs={[{ label: "Formação" }, { label: "Formadores" }]}
					actions={canManage ? <NewInstructorButton /> : null}
				/>

				<KpiGrid columns={4} label="Indicadores dos formadores">
					<KpiCard
						label="Formadores"
						value={all.length}
						icon="ph-chalkboard-teacher"
						hint={featured > 0 ? `${formatNumber(featured)} em destaque no site` : "Nenhum em destaque no site"}
						highlight
					/>
					<KpiCard
						label="Com conta de acesso"
						value={withAccount}
						icon="ph-user-circle-check"
						tone="green"
						href={buildHref(BASE, params, { conta: "com", pagina: null })}
						hint={
							all.length - withAccount > 0
								? `${plural(all.length - withAccount, "formador", "formadores")} sem conta`
								: "Todos têm conta"
						}
					/>
					<KpiCard
						label="Com programas atribuídos"
						value={withCourses}
						icon="ph-book-open"
						tone="teal"
						href={buildHref(BASE, params, { programas: "com", pagina: null })}
						hint={
							all.length - withCourses > 0
								? `${plural(all.length - withCourses, "formador", "formadores")} sem programas`
								: "Todos leccionam pelo menos um programa"
						}
					/>
					<KpiCard
						label="Programas com formador"
						value={taught.size}
						icon="ph-books"
						tone="yellow"
						hint={
							taught.size > 0 ? `${plural(taughtPublished, "publicado", "publicados")} no catálogo` : "Nenhum programa tem formador atribuído"
						}
					/>
				</KpiGrid>

				<div className="bo-inscricoes-list">
					<FlashRegion />
					{view === "tabela" ? (
						<DataTable
							caption="Formadores"
							columns={columns}
							rows={rows}
							rowKey={(row) => row.id}
							sort={sort}
							basePath={BASE}
							searchParams={params}
							empty={emptyState}
							pagination={pagination}
							toolbar={toolbar}
						/>
					) : (
						<div className="bo-table-card">
							{toolbar}
							{rows.length === 0 ? (
								emptyState
							) : (
								<ul className="bo-inscricoes-cards" aria-label="Formadores">
									{rows.map((row) => (
										<li key={row.id} className="bo-inscricoes-card">
											<div className="bo-inscricoes-card-head">
												<Avatar name={row.name} src={row.photoUrl} size="xl" />
												<InstructorActions instructor={toActionTarget(row)} />
											</div>
											<div>
												<h2 className="bo-inscricoes-card-name">{row.name}</h2>
												<p className="bo-inscricoes-card-headline">{row.headline?.pt || "Sem especialidade indicada"}</p>
												{row.isFeatured ? (
													<StatusBadge tone="info" icon="ph-star" className="bo-inscricoes-badge-gap">
														Em destaque
													</StatusBadge>
												) : null}
											</div>
											{row.bio?.pt ? <p className="bo-inscricoes-card-bio">{row.bio.pt}</p> : null}
											<dl className="bo-inscricoes-card-facts">
												<div>
													<dt>
														Programas
														{row.courses > 0 ? ` (${formatNumber(row.courses)})` : ""}
													</dt>
													<dd>
														<CourseChips row={row} limit={3} />
													</dd>
												</div>
												<div>
													<dt>Formandos</dt>
													<dd>{row.courses > 0 ? formatNumber(row.enrolees) : "—"}</dd>
												</div>
												<div>
													<dt>Conta de acesso</dt>
													<dd>
														<AccountCell row={row} />
													</dd>
												</div>
											</dl>
										</li>
									))}
								</ul>
							)}
							<div className="bo-table-footer">
								<Pagination {...pagination} basePath={BASE} searchParams={params} />
							</div>
						</div>
					)}
				</div>
			</div>
		</FormadoresProvider>
	);
}
