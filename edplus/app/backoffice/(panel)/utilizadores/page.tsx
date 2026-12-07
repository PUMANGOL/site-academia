import Link from "next/link";
import { CreateUserButton } from "@/app/backoffice/components/sistema/create-user";
import { SistemaFeedback } from "@/app/backoffice/components/sistema/feedback";
import {
	ACTIVITY_PATH,
	ROLES_PATH,
	STAFF_ROLES,
	USERS_PATH,
	plural,
	roleOptions,
} from "@/app/backoffice/components/sistema/labels";
import { RoleLabel } from "@/app/backoffice/components/sistema/role-label";
import { UserRowActions } from "@/app/backoffice/components/sistema/user-actions";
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
	Section,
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
import { BarsChart } from "@/app/backoffice/components/ui/charts";
import {
	getSignUpsTrend,
	getUserKpis,
	getUserVerificationCounts,
	listUsers,
	type UserFilters,
	type UserListRow,
	type UserSortKey,
} from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";
import {
	formatAge,
	formatDate,
	formatDateTime,
	parsePeriod,
	presetPeriod,
	type PeriodPresetKey,
} from "@/lib/backoffice-period";
import { can } from "@/lib/permissions";
import { isUserRole, type UserRole } from "@/lib/roles";

export const metadata = {
	title: "Utilizadores",
};

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const SORT_KEYS: readonly UserSortKey[] = ["name", "email", "role", "created", "lastAccess", "enrolments"];

// Separadores: todas as contas, só a equipa (entra no backoffice) ou só os estudantes.
const ACCESS_TABS = ["todos", "equipa", "estudantes"] as const;
type AccessTab = (typeof ACCESS_TABS)[number];

const STATE_OPTIONS = [
	{ value: "activo", label: "Activo" },
	{ value: "bloqueado", label: "Bloqueado" },
];
const VERIFIED_OPTIONS = [
	{ value: "verificado", label: "Verificado" },
	{ value: "por-verificar", label: "Por verificar" },
];
// Data de registo: os mesmos atalhos do filtro de período, sem "Tudo" (é o "Todos" do campo).
const SIGNUP_OPTIONS: readonly { value: PeriodPresetKey; label: string }[] = [
	{ value: "7d", label: "Últimos 7 dias" },
	{ value: "30d", label: "Últimos 30 dias" },
	{ value: "90d", label: "Últimos 90 dias" },
	{ value: "12m", label: "Últimos 12 meses" },
	{ value: "ano", label: "Este ano" },
];
const isSignupKey = (value: string): value is PeriodPresetKey => SIGNUP_OPTIONS.some((option) => option.value === value);

const GRANULARITY_TEXT = { day: "Por dia", week: "Por semana", month: "Por mês" } as const;

export default async function UsersPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("users.view");
	const role = session.user.role;
	const canManage = can(role, "users.manage");
	const canAudit = can(role, "audit.view");
	const params = await searchParams;
	const now = new Date();

	// --- Filtros da lista (todos validados antes de chegarem à consulta) ---
	const requestedTab = paramValue(params, "acesso");
	const tab: AccessTab = (ACCESS_TABS as readonly string[]).includes(requestedTab) ? (requestedTab as AccessTab) : "todos";
	const q = paramValue(params, "q");
	// "funcao" era o nome do filtro na página antiga: as ligações antigas continuam a funcionar.
	const requestedRole = paramValue(params, "perfil") || paramValue(params, "funcao");
	// Perfis que fazem sentido no separador escolhido (um perfil de fora é ignorado).
	const tabRoles: readonly UserRole[] =
		tab === "equipa" ? STAFF_ROLES : tab === "estudantes" ? ["student"] : [...STAFF_ROLES, "student"];
	const roleFilter: UserRole | null =
		isUserRole(requestedRole) && tab !== "estudantes" && tabRoles.includes(requestedRole) ? requestedRole : null;
	const stateParam = paramValue(params, "estado");
	const verifiedParam = paramValue(params, "verificacao");
	const signupParam = paramValue(params, "registo");
	const signupKey = isSignupKey(signupParam) ? signupParam : null;

	const filters: UserFilters = {
		search: q || null,
		role: roleFilter,
		access: tab === "equipa" ? "backoffice" : tab === "estudantes" ? "site" : null,
		state: stateParam === "activo" ? "active" : stateParam === "bloqueado" ? "banned" : null,
		verified: verifiedParam === "verificado" ? "yes" : verifiedParam === "por-verificar" ? "no" : null,
		period: signupKey ? presetPeriod(signupKey, now) : null,
	};
	const hasFilters = Boolean(q || roleFilter || filters.state || filters.verified || signupKey);

	const sort = parseSort(params, SORT_KEYS, { key: "created", direction: "desc" });
	const page = parsePage(params);
	// Período da secção "Registos e perfis" (e do indicador de novos registos).
	const period = parsePeriod(params);

	const [kpis, trend, verification, list] = await Promise.all([
		getUserKpis(period, now),
		getSignUpsTrend(period, { now }),
		getUserVerificationCounts(),
		listUsers(filters, { by: sort.key, direction: sort.direction }, { page, pageSize: PAGE_SIZE }, now),
	]);

	// --- Indicadores ---
	const signUps = kpis.signUps;
	const signUpsDelta = signUps.changePct === null ? null : { value: signUps.changePct };
	const signUpsHref = isSignupKey(period.key) ? buildHref(USERS_PATH, { registo: period.key, ordenar: "created" }) : undefined;
	const allUnverified = verification.verified === 0 && verification.unverified > 0;

	// --- Lista ---
	const toolbarFilters: ToolbarFilter[] = [
		...(tab === "estudantes"
			? []
			: [{ name: "perfil", label: "Perfil", allLabel: "Todos", options: roleOptions(tabRoles) }]),
		{ name: "estado", label: "Estado", options: STATE_OPTIONS },
		{ name: "verificacao", label: "Verificação do e-mail", options: VERIFIED_OPTIONS },
		{ name: "registo", label: "Registo", allLabel: "Qualquer data", options: SIGNUP_OPTIONS },
	];
	// O filtro antigo "funcao" passa a "perfil" no próximo envio do formulário.
	const query = { ...params, funcao: undefined, perfil: roleFilter ?? undefined };
	const clearHref = buildHref(USERS_PATH, null, {
		acesso: tab === "todos" ? null : tab,
		ordenar: paramValue(params, "ordenar"),
		dir: paramValue(params, "dir"),
	});

	// Ligação para a actividade da conta: o que fez (equipa) ou o que lhe fizeram (estudantes).
	const activityHref = (row: UserListRow) =>
		canAudit
			? buildHref(
					ACTIVITY_PATH,
					row.role === "student" ? { area: "user", registo: row.id, periodo: "tudo" } : { quem: row.id, periodo: "tudo" }
				)
			: null;

	const columns: DataTableColumn<UserListRow>[] = [
		{
			key: "nome",
			header: "Nome e e-mail",
			sortKey: "name",
			main: true,
			cell: (row) => (
				<div className="bo-cell-media">
					<Avatar name={row.name} src={row.image} size="sm" />
					<div>
						<span className="bo-cell-title">
							{row.name}
							{row.id === session.user.id ? <span className="bo-sistema-tag">A sua conta</span> : null}
						</span>
						<span className="bo-cell-sub bo-sistema-email" title={row.username ? `Nome de utilizador: ${row.username}` : undefined}>
							{row.email}
						</span>
					</div>
				</div>
			),
		},
		{
			key: "perfil",
			header: "Perfil",
			sortKey: "role",
			nowrap: true,
			cell: (row) => (
				<>
					<RoleLabel role={row.role} />
					{row.instructor ? (
						<span className="bo-cell-sub">Ficha de formador: {row.instructor.name}</span>
					) : row.role === "instructor" ? (
						<span className="bo-cell-sub bo-sistema-warn">Sem ficha de formador</span>
					) : null}
					{row.rawRole !== row.role ? (
						<span className="bo-cell-sub" title={`Valor guardado: ${row.rawRole}`}>
							Perfil desconhecido: sem acesso
						</span>
					) : null}
				</>
			),
		},
		{
			key: "estado",
			header: "Estado",
			nowrap: true,
			cell: (row) =>
				row.banned ? (
					<>
						<StatusBadge tone="danger" dot>
							Bloqueado
						</StatusBadge>
						<span className="bo-cell-sub bo-sistema-reason" title={row.banReason ?? undefined}>
							{row.banReason ? `Motivo: ${row.banReason}` : "Sem motivo indicado"}
							{row.banExpires ? ` · até ${formatDate(row.banExpires)}` : ""}
						</span>
					</>
				) : (
					<StatusBadge tone="success" dot>
						Activo
					</StatusBadge>
				),
		},
		{
			key: "verificado",
			header: "Verificação",
			nowrap: true,
			cell: (row) =>
				row.emailVerified ? (
					<StatusBadge tone="success" icon="ph-seal-check">
						Verificado
					</StatusBadge>
				) : (
					<span className="bo-muted">Por verificar</span>
				),
		},
		{
			key: "acesso",
			header: "Último acesso",
			sortKey: "lastAccess",
			nowrap: true,
			cell: (row) =>
				row.lastAccessAt ? (
					<>
						<span title={formatDateTime(row.lastAccessAt)}>{formatAge(row.lastAccessAt, now)}</span>
						<span className="bo-cell-sub">{formatDate(row.lastAccessAt)}</span>
					</>
				) : (
					<span className="bo-muted" title="Nunca entrou, ou as sessões já expiraram e foram apagadas.">
						Sem registo
					</span>
				),
		},
		{
			key: "registo",
			header: "Registo",
			sortKey: "created",
			nowrap: true,
			cell: (row) => <span title={formatDateTime(row.createdAt)}>{formatDate(row.createdAt)}</span>,
		},
		// As inscrições só dizem respeito aos estudantes: a coluna aparece no separador deles.
		...(tab !== "estudantes"
			? []
			: [
					{
						key: "inscricoes",
						header: "Inscrições",
						sortKey: "enrolments",
						numeric: true,
						cell: (row: UserListRow) => formatNumber(row.enrolments),
					},
				]),
		...(canManage || canAudit
			? [
					{
						key: "accoes",
						header: <span className="sr-only">Acções</span>,
						actions: true,
						cell: (row: UserListRow) =>
							canManage ? (
								<UserRowActions
									user={{
										id: row.id,
										name: row.name,
										email: row.email,
										role: row.role,
										banned: row.banned,
										banReason: row.banReason,
										trainerName: row.instructor?.name ?? null,
										isSelf: row.id === session.user.id,
									}}
									activityHref={activityHref(row)}
								/>
							) : (
								<Link
									href={activityHref(row) ?? ACTIVITY_PATH}
									className="admin-btn admin-btn-ghost admin-btn-icon"
									aria-label={`Ver a actividade de ${row.name}`}
									title="Ver a actividade"
								>
									<i className="ph ph-clock-counter-clockwise" aria-hidden />
								</Link>
							),
					},
				]
			: []),
	];

	const tabLabel = tab === "equipa" ? " da equipa" : tab === "estudantes" ? " de estudantes" : "";
	const empty = hasFilters ? (
		<EmptyState
			plain
			icon="ph-magnifying-glass"
			title="Nenhuma conta corresponde aos filtros"
			description="Retire um dos filtros ou procure por outra parte do nome ou do e-mail."
			action={
				<Link href={clearHref} className="admin-btn admin-btn-outline">
					Limpar os filtros
				</Link>
			}
		/>
	) : (
		<EmptyState
			plain
			icon="ph-users"
			title={`Ainda não há contas${tabLabel}`}
			description={
				tab === "estudantes"
					? "As contas criadas pelos alunos no site aparecem aqui."
					: canManage
						? "Crie a primeira conta com «Criar utilizador»."
						: "As contas aparecem aqui quando forem criadas."
			}
		/>
	);

	const byRole = [...kpis.byRole].sort((a, b) => b.value - a.value);

	return (
		<div className="bo-sistema">
			<PageHeader
				title="Utilizadores"
				description="Contas da equipa e dos estudantes: perfil de acesso, estado, último acesso e registo."
				breadcrumbs={[{ label: "Sistema" }, { label: "Utilizadores" }]}
				actions={
					<>
						<Link href={ROLES_PATH} className="admin-btn admin-btn-outline">
							<i className="ph ph-shield-check" aria-hidden />
							Perfis e permissões
						</Link>
						{canManage ? <CreateUserButton /> : null}
					</>
				}
			/>

			<div className="bo-stack">
				<KpiGrid columns={6} label="Indicadores das contas">
					<KpiCard
						label="Contas"
						value={kpis.total}
						icon="ph-users"
						href={USERS_PATH}
						hint={`${plural(kpis.staff, "da equipa", "da equipa")} · ${plural(kpis.students, "estudante", "estudantes")}`}
					/>
					<KpiCard
						label="Equipa com acesso"
						value={kpis.staff}
						icon="ph-identification-badge"
						tone="teal"
						highlight
						href={buildHref(USERS_PATH, { acesso: "equipa" })}
						hint="Contas com um perfil que entra no backoffice."
					/>
					<KpiCard
						label="Novos registos"
						value={signUps.value}
						icon="ph-user-plus"
						tone="green"
						delta={signUpsDelta}
						sparkline={trend.points.length > 1 ? trend.points.map((point) => point.value) : undefined}
						href={signUpsHref}
						hint={`${period.label}.${period.key === "tudo" ? " Sem comparação." : ""}`}
					/>
					<KpiCard
						label="Activos nos últimos 30 dias"
						value={kpis.active30}
						icon="ph-sign-in"
						tone="blue"
						hint={`Com sessão usada nos últimos 30 dias. ${plural(kpis.withoutSession, "conta sem", "contas sem")} sessão guardada.`}
					/>
					<KpiCard
						label="Bloqueados"
						value={kpis.banned}
						icon="ph-prohibit"
						tone="yellow"
						href={buildHref(USERS_PATH, { estado: "bloqueado" })}
						hint={kpis.banned === 0 ? "Nenhuma conta bloqueada." : "Não conseguem entrar no site nem no backoffice."}
					/>
					<KpiCard
						label="E-mail por verificar"
						value={verification.unverified}
						icon="ph-envelope-simple"
						tone="yellow"
						href={buildHref(USERS_PATH, { verificacao: "por-verificar" })}
						hint={
							allUnverified
								? "Nenhuma conta verificou o e-mail: o registo ainda não envia a mensagem de confirmação."
								: `${plural(verification.staffUnverified, "da equipa", "da equipa")}. Verificados: ${formatNumber(verification.verified)}.`
						}
					/>
				</KpiGrid>

				<section className="bo-sistema-work" aria-label="Lista de contas">
					<div className="bo-sistema-viewbar">
						<Tabs
							items={[
								{ value: "todos", label: "Todos", count: kpis.total },
								{ value: "equipa", label: "Equipa", count: kpis.staff, icon: "ph-identification-badge" },
								{ value: "estudantes", label: "Estudantes", count: kpis.students, icon: "ph-student" },
							]}
							current={tab}
							basePath={USERS_PATH}
							searchParams={query}
							param="acesso"
							defaultValue="todos"
							reset={["pagina", "perfil", "funcao"]}
							label="Tipo de conta"
						/>
						<p className="bo-sistema-total" role="status">
							<strong>{plural(list.total, "conta", "contas")}</strong>
							{hasFilters ? " com os filtros activos" : ""}
						</p>
					</div>
					<SistemaFeedback>
						<DataTable
							caption={`Contas${tabLabel}, ordenadas pela coluna escolhida`}
							columns={columns}
							rows={list.rows}
							rowKey={(row) => row.id}
							sort={sort}
							basePath={USERS_PATH}
							searchParams={query}
							pagination={{ page: list.page, pageSize: list.pageSize, total: list.total, itemLabel: ["conta", "contas"] }}
							rowClassName={(row) => (row.banned ? "bo-sistema-row-muted" : undefined)}
							toolbar={
								<TableToolbar
									basePath={USERS_PATH}
									searchParams={query}
									search={{ placeholder: "Nome ou e-mail" }}
									filters={toolbarFilters}
									reset={["pagina", "funcao"]}
									label="Pesquisa e filtros das contas"
								/>
							}
							empty={empty}
						/>
					</SistemaFeedback>
				</section>

				<Section
					title="Registos e perfis"
					description={`Contas criadas no período escolhido (${period.label.toLowerCase()}) e perfis de todas as contas, hoje.`}
					actions={
						<PeriodFilter period={period} basePath={USERS_PATH} searchParams={query} custom={false} showSummary={false} />
					}
				>
					<div className="bo-grid">
						<Panel
							className="bo-col-8"
							headingLevel={3}
							title="Novos registos"
							description={`${GRANULARITY_TEXT[trend.granularity]}, equipa e estudantes.`}
						>
							{/* Contagens pequenas e espaçadas: colunas lêem-se melhor do que uma área. */}
							<BarsChart
								title="Contas criadas ao longo do período, equipa e estudantes"
								data={trend.points}
								series={[
									{ key: "students", label: "Estudantes", color: 2 },
									{ key: "staff", label: "Equipa", color: 1 },
								]}
								stacked
								height={260}
								xLabel={trend.granularity === "day" ? "Dia" : trend.granularity === "week" ? "Semana" : "Mês"}
								emptyLabel="Nenhuma conta criada no período escolhido."
							/>
						</Panel>
						<Panel
							className="bo-col-4"
							headingLevel={3}
							title="Contas por perfil"
							description="Todas as contas, seja qual for a data de registo."
							footer={
								<Link href={ROLES_PATH} className="admin-btn admin-btn-ghost admin-btn-sm">
									O que cada perfil pode fazer
								</Link>
							}
						>
							<BarList
								title="Contas por perfil de acesso"
								items={byRole.map((item) => ({
									label: item.label,
									value: item.value,
									href: buildHref(USERS_PATH, null, {
										acesso: item.role === "student" ? "estudantes" : "equipa",
										perfil: item.role === "student" ? null : item.role,
									}),
								}))}
								emptyLabel="Ainda não há contas."
							/>
						</Panel>
					</div>
				</Section>
			</div>
		</div>
	);
}
