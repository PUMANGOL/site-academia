// Utilizadores: indicadores por perfil, registos ao longo do tempo, listagem com
// último acesso e contagens para a página "Perfis e permissões". Só para o servidor.

import { sql, type SQL } from "drizzle-orm";
import type { Granularity, Period } from "@/lib/backoffice-period";
import { BACKOFFICE_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS, toUserRole } from "@/lib/permissions";
import { USER_ROLES, isUserRole, type UserRole } from "@/lib/roles";
import {
	fillSeries,
	firstRow,
	hasPrevious,
	inPeriod,
	inPreviousPeriod,
	isoTs,
	luandaBucket,
	metric,
	orderBy,
	pageWindow,
	paged,
	rows,
	searchCondition,
	sortTextSql,
	textList,
	toNumber,
	tsParam,
	whereAll,
	type Metric,
	type PageArgs,
	type Paged,
	type SeriesPoint,
	type Sort,
} from "./shared";

// Conta bloqueada agora (um bloqueio com data de fim já passada não conta).
const bannedNow = (now: Date) =>
	sql`(coalesce(u.banned, false) and (u.ban_expires is null or u.ban_expires > ${tsParam(now)}))`;

// Último acesso: a sessão mais recente de cada conta (só das sessões que ainda existem).
const lastAccess = sql`(
	select s.user_id, max(s.updated_at) as last_at
	from session s
	group by s.user_id
)`;

// ---------- Indicadores ----------

export type UserKpis = {
	total: number;
	// Contas com acesso ao backoffice (todos os perfis menos "estudante").
	staff: number;
	students: number;
	banned: number;
	// Contas criadas no período.
	signUps: Metric;
	// Contas com sessão usada nos últimos 30 dias, e contas sem nenhuma sessão.
	active30: number;
	withoutSession: number;
	// Os sete perfis, pela ordem de USER_ROLES. Valores desconhecidos contam como "estudante".
	byRole: { role: UserRole; label: string; value: number }[];
};

export async function getUserKpis(period: Period, now: Date = new Date()): Promise<UserKpis> {
	const since = tsParam(new Date(now.getTime() - 30 * 86_400_000));
	const [totals, roles] = await Promise.all([
		firstRow<Record<string, number | null>>(sql`
			select
				count(*)::int as total,
				count(*) filter (where ${bannedNow(now)})::int as banned,
				count(*) filter (where ${inPeriod(sql`u.created_at`, period)})::int as "inPeriod",
				count(*) filter (where ${inPreviousPeriod(sql`u.created_at`, period)})::int as "inPrevious",
				count(*) filter (where la.last_at >= ${since})::int as active30,
				count(*) filter (where la.last_at is null)::int as "withoutSession"
			from "user" u
			left join ${lastAccess} la on la.user_id = u.id`),
		rows<{ role: string; value: number }>(sql`
			select u.role, count(*)::int as value from "user" u group by u.role`),
	]);

	const byRole = USER_ROLES.map((role) => ({ role, label: ROLE_LABELS[role], value: 0 }));
	for (const row of roles) {
		const entry = byRole.find((item) => item.role === toUserRole(row.role));
		if (entry) entry.value += row.value;
	}
	const staff = byRole
		.filter((item) => BACKOFFICE_ROLES.includes(item.role))
		.reduce((sum, item) => sum + item.value, 0);
	const total = toNumber(totals?.total);
	return {
		total,
		staff,
		students: total - staff,
		banned: toNumber(totals?.banned),
		signUps: metric(toNumber(totals?.inPeriod), hasPrevious(period) ? toNumber(totals?.inPrevious) : null),
		active30: toNumber(totals?.active30),
		withoutSession: toNumber(totals?.withoutSession),
		byRole,
	};
}

// Contas criadas por dia, semana ou mês: total, estudantes e equipa.
export async function getSignUpsTrend(
	period: Period,
	options: { granularity?: Granularity; now?: Date } = {}
): Promise<{ granularity: Granularity; points: SeriesPoint<"value" | "students" | "staff">[] }> {
	const granularity = options.granularity ?? period.granularity;
	const staffRoles = textList(BACKOFFICE_ROLES);
	const data = await rows<{ key: string; value: number; students: number; staff: number }>(sql`
		select ${luandaBucket(sql`u.created_at`, granularity)} as key,
			count(*)::int as value,
			count(*) filter (where not (u.role = any(${staffRoles})))::int as students,
			count(*) filter (where u.role = any(${staffRoles}))::int as staff
		from "user" u
		where ${inPeriod(sql`u.created_at`, period)}
		group by 1
		order by 1`);
	const firstKey = data[0]?.key ?? null;
	return {
		granularity,
		points: fillSeries(period, data, ["value", "students", "staff"] as const, {
			granularity,
			firstDay: firstKey ? (firstKey.length === 7 ? `${firstKey}-01` : firstKey) : null,
			now: options.now,
		}),
	};
}

// ---------- Listagem ----------

export type UserFilters = {
	// Nome, e-mail ou nome de utilizador.
	search?: string | null;
	role?: UserRole | null;
	// "backoffice" = perfis com acesso ao backoffice; "site" = estudantes.
	access?: "backoffice" | "site" | null;
	state?: "active" | "banned" | null;
	// Data de registo (created_at).
	period?: Pick<Period, "from" | "to"> | null;
	// E-mail verificado ("yes") ou por verificar ("no").
	verified?: "yes" | "no" | null;
};

export type UserSortKey = "name" | "email" | "role" | "created" | "lastAccess" | "enrolments";

export type UserListRow = {
	id: string;
	name: string;
	email: string;
	username: string | null;
	image: string | null;
	// Valor guardado e perfil reconhecido (um valor desconhecido vale como "student").
	rawRole: string;
	role: UserRole;
	roleLabel: string;
	emailVerified: boolean;
	// Bloqueada agora (o bloqueio pode ter data de fim).
	banned: boolean;
	banReason: string | null;
	banExpires: string | null;
	createdAt: string;
	// Sessão mais recente; null quando não há sessões guardadas.
	lastAccessAt: string | null;
	enrolments: number;
	// Perfil público de formador ligado à conta.
	instructor: { id: string; name: string; slug: string } | null;
};

type UserRawRow = Omit<UserListRow, "role" | "roleLabel" | "instructor"> & {
	instructorId: string | null;
	instructorName: string | null;
	instructorSlug: string | null;
};

function userConditions(filters: UserFilters | undefined, now: Date): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	if (filters.role && isUserRole(filters.role)) {
		// "student" inclui os valores desconhecidos, que não dão acesso a nada.
		parts.push(
			filters.role === "student"
				? sql`not (u.role = any(${textList(BACKOFFICE_ROLES)}))`
				: sql`u.role = ${filters.role}`
		);
	}
	if (filters.access === "backoffice") parts.push(sql`u.role = any(${textList(BACKOFFICE_ROLES)})`);
	if (filters.access === "site") parts.push(sql`not (u.role = any(${textList(BACKOFFICE_ROLES)}))`);
	if (filters.state === "banned") parts.push(bannedNow(now));
	if (filters.state === "active") parts.push(sql`not ${bannedNow(now)}`);
	if (filters.period) parts.push(inPeriod(sql`u.created_at`, filters.period));
	if (filters.verified === "yes") parts.push(sql`u.email_verified`);
	if (filters.verified === "no") parts.push(sql`not u.email_verified`);
	const search = searchCondition(filters.search, [sql`u.name`, sql`u.email`, sql`u.username`]);
	if (search) parts.push(search);
	return parts;
}

function userSelect(now: Date): SQL {
	return sql`
		u.id, u.name, u.email, u.username, u.image, u.role as "rawRole",
		u.email_verified as "emailVerified",
		${bannedNow(now)} as banned, u.ban_reason as "banReason",
		${isoTs(sql`u.ban_expires`)} as "banExpires",
		${isoTs(sql`u.created_at`)} as "createdAt",
		${isoTs(sql`la.last_at`)} as "lastAccessAt",
		coalesce(en.total, 0) as enrolments,
		ip.id as "instructorId", ip.name as "instructorName", ip.slug as "instructorSlug"`;
}

const userFrom = sql`
	from "user" u
	left join ${lastAccess} la on la.user_id = u.id
	left join (
		select e.user_id, count(*)::int as total from enrollments e group by e.user_id
	) en on en.user_id = u.id
	left join lateral (
		select i.id, i.name, i.slug from instructor_profiles i
		where i.user_id = u.id
		order by i.created_at
		limit 1
	) ip on true`;

const userSortColumns: Record<UserSortKey, SQL> = {
	name: sql`${sortTextSql(sql`u.name`)}`,
	email: sql`lower(u.email)`,
	role: sql`u.role`,
	created: sql`u.created_at`,
	lastAccess: sql`la.last_at`,
	enrolments: sql`coalesce(en.total, 0)`,
};

function toUserRow(row: UserRawRow): UserListRow {
	const { instructorId, instructorName, instructorSlug, ...rest } = row;
	const role = toUserRole(row.rawRole);
	return {
		...rest,
		role,
		roleLabel: ROLE_LABELS[role],
		instructor:
			instructorId && instructorName !== null
				? { id: instructorId, name: instructorName, slug: instructorSlug ?? "" }
				: null,
	};
}

export async function listUsers(
	filters: UserFilters = {},
	sort: Sort<UserSortKey> = {},
	page: PageArgs = {},
	now: Date = new Date()
): Promise<Paged<UserListRow>> {
	const window = pageWindow(page);
	const where = whereAll(userConditions(filters, now));
	const [data, count] = await Promise.all([
		rows<UserRawRow>(sql`
			select ${userSelect(now)}
			${userFrom}
			${where}
			${orderBy(sort, userSortColumns, { by: "created", direction: "desc" }, sql`u.created_at desc, u.id`)}
			limit ${window.pageSize} offset ${window.offset}`),
		firstRow<{ total: number }>(sql`select count(*)::int as total from "user" u ${where}`),
	]);
	return paged(data.map(toUserRow), count?.total ?? 0, window);
}

// Uma conta, com os mesmos campos da listagem. null quando não existe.
export async function getUser(id: string, now: Date = new Date()): Promise<UserListRow | null> {
	if (!id) return null;
	const row = await firstRow<UserRawRow>(sql`select ${userSelect(now)} ${userFrom} where u.id = ${id}`);
	return row ? toUserRow(row) : null;
}

// ---------- Perfis ----------

export type RoleUsersRow = {
	role: UserRole;
	label: string;
	description: string;
	total: number;
	banned: number;
	// As primeiras contas do perfil, por nome (para mostrar quem o tem).
	users: { id: string; name: string; email: string }[];
};

// Número de contas por perfil, para a página "Perfis e permissões".
export async function getUsersPerRole(sample = 6, now: Date = new Date()): Promise<RoleUsersRow[]> {
	const size = Math.max(0, Math.min(50, sample));
	const [counts, people] = await Promise.all([
		rows<{ role: string; total: number; banned: number }>(sql`
			select u.role, count(*)::int as total, count(*) filter (where ${bannedNow(now)})::int as banned
			from "user" u
			group by u.role`),
		size
			? rows<{ role: string; id: string; name: string; email: string }>(sql`
					select ranked.role, ranked.id, ranked.name, ranked.email
					from (
						select u.role, u.id, u.name, u.email,
							row_number() over (partition by u.role order by ${sortTextSql(sql`u.name`)}, u.id) as rn
						from "user" u
						where u.role = any(${textList(BACKOFFICE_ROLES)})
					) ranked
					where ranked.rn <= ${size}
					order by ranked.role, ranked.rn`)
			: Promise.resolve([]),
	]);
	return USER_ROLES.map((role) => {
		const matching = counts.filter((row) => toUserRole(row.role) === role);
		return {
			role,
			label: ROLE_LABELS[role],
			description: ROLE_DESCRIPTIONS[role],
			total: matching.reduce((sum, row) => sum + row.total, 0),
			banned: matching.reduce((sum, row) => sum + row.banned, 0),
			users: people.filter((person) => person.role === role).map(({ id, name, email }) => ({ id, name, email })),
		};
	});
}

// Administradores com a conta activa. Serve a regra "não se pode ficar sem
// administradores": passar `exceptUserId` para contar os que restam sem essa conta.
export async function countActiveAdmins(exceptUserId?: string | null, now: Date = new Date()): Promise<number> {
	const row = await firstRow<{ total: number }>(sql`
		select count(*)::int as total
		from "user" u
		where u.role = 'admin' and not ${bannedNow(now)}
			${exceptUserId ? sql`and u.id <> ${exceptUserId}` : sql``}`);
	return row?.total ?? 0;
}

// Contas que ainda não estão ligadas a nenhum perfil de formador, para a ligação
// de uma conta a um formador.
export async function getLinkableUsers(
	options: { search?: string | null; limit?: number } = {}
): Promise<{ id: string; name: string; email: string; role: string }[]> {
	return rows<{ id: string; name: string; email: string; role: string }>(sql`
		select u.id, u.name, u.email, u.role
		from "user" u
		${whereAll([
			sql`not exists (select 1 from instructor_profiles i where i.user_id = u.id)`,
			searchCondition(options.search, [sql`u.name`, sql`u.email`, sql`u.username`]),
		])}
		order by ${sortTextSql(sql`u.name`)}, u.id
		limit ${Math.max(1, Math.min(500, options.limit ?? 200))}`);
}

// ---------- Verificação do e-mail ----------

export type UserVerificationCounts = {
	verified: number;
	// Contas que ainda não confirmaram o e-mail (todas, e só as da equipa).
	unverified: number;
	staffUnverified: number;
};

// Contas com o e-mail verificado e por verificar, para o indicador da página "Utilizadores".
export async function getUserVerificationCounts(): Promise<UserVerificationCounts> {
	const row = await firstRow<Record<string, number | null>>(sql`
		select
			count(*) filter (where u.email_verified)::int as verified,
			count(*) filter (where not u.email_verified)::int as unverified,
			count(*) filter (where not u.email_verified and u.role = any(${textList(BACKOFFICE_ROLES)}))::int as "staffUnverified"
		from "user" u`);
	return {
		verified: toNumber(row?.verified),
		unverified: toNumber(row?.unverified),
		staffUnverified: toNumber(row?.staffUnverified),
	};
}

// ---------- Sessões de uma conta ----------

export type UserSessionRow = {
	id: string;
	// Início da sessão (entrada) e última renovação guardada pelo better-auth.
	createdAt: string;
	updatedAt: string;
	expiresAt: string;
	// Já passou a data de validade (a sessão ainda não foi limpa da base de dados).
	expired: boolean;
	ipAddress: string | null;
	userAgent: string | null;
};

// Sessões guardadas de uma conta, da entrada mais recente para a mais antiga. Ao terminar
// sessão o registo é apagado: a lista mostra as sessões abertas (e as expiradas por limpar).
// `currentSessionId` põe a sessão deste browser em primeiro lugar, mesmo que seja antiga.
export async function getUserSessions(
	userId: string,
	limit = 6,
	now: Date = new Date(),
	currentSessionId: string | null = null
): Promise<UserSessionRow[]> {
	if (!userId) return [];
	return rows<UserSessionRow>(sql`
		select s.id,
			${isoTs(sql`s.created_at`)} as "createdAt",
			${isoTs(sql`s.updated_at`)} as "updatedAt",
			${isoTs(sql`s.expires_at`)} as "expiresAt",
			(s.expires_at <= ${tsParam(now)}) as expired,
			s.ip_address as "ipAddress",
			s.user_agent as "userAgent"
		from session s
		where s.user_id = ${userId}
		order by (s.id = ${currentSessionId ?? ""}) desc, s.created_at desc, s.id
		limit ${Math.max(1, Math.min(50, limit))}`);
}
