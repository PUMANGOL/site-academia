// Programas, edições, categorias e formadores: indicadores, listagens com
// métricas por programa (pedidos, inscritos, ocupação) e agenda. Só para o servidor.
//
// "Âmbito" (scope): lista de ids de programas a que a consulta fica limitada
// (os programas do formador, getOwnCourseIds em lib/admin-auth.ts).
// undefined ou null = sem limite; lista vazia = nenhum programa.

import { sql, type SQL } from "drizzle-orm";
import type {
	AudienceLevel,
	CourseModality,
	CourseStatus,
	LeadKind,
	LeadOutcome,
	Localized,
	OfferType,
	SkillLevel,
} from "@/db/schema/types";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import type { EnrollmentStatus } from "@/db/schema/orders";
import { addDays, daysBetween, formatMonth, luandaDay as luandaDayOf } from "@/lib/backoffice-period";
import { LEAD_KINDS, leadKindLabels } from "@/lib/leads";
import { AUDIENCE_LEVELS, OFFER_TYPES, areaOf } from "@/lib/programme-meta";
import { companyRequestStatusLabels, enrollmentStatusLabels } from "@/lib/reports";
import {
	firstRow,
	isUuid,
	isoTs,
	orderBy,
	pageWindow,
	paged,
	percent,
	round,
	rows,
	searchCondition,
	sortTextSql,
	toNumber,
	uuidList,
	whereAll,
	type PageArgs,
	type Paged,
	type Sort,
} from "./shared";

export type CourseScope = readonly string[] | null | undefined;

export const COURSE_STATUSES: CourseStatus[] = ["published", "draft", "archived"];

export const courseStatusLabels: Record<CourseStatus, string> = {
	published: "Publicado",
	draft: "Rascunho",
	archived: "Arquivado",
};

export const offerTypeLabels: Record<OfferType, string> = {
	executive: "Programas executivos",
	technical: "Formação técnica e operacional",
};

export const audienceLevelLabels: Record<AudienceLevel, string> = {
	decide: "Decidir",
	manage: "Gerir",
	execute: "Executar",
};

// Estado da edição (um programa tem uma só edição: start_date / end_date).
export type EditionState = "upcoming" | "running" | "past" | "none";

// ---------- Fragmentos de SQL ----------

// Formadores de cada programa: as ligações de course_instructors e o formador
// antigo de courses.instructor_id (quando não está já nas ligações).
const instructorLinks = sql`
	instructor_links as (
		select ci.course_id, ci.instructor_id, ci.sort_order
		from course_instructors ci
		union all
		select c.id, c.instructor_id, -1
		from courses c
		where c.instructor_id is not null
			and not exists (
				select 1 from course_instructors x
				where x.course_id = c.id and x.instructor_id = c.instructor_id
			)
	)`;

// Fotografia própria: carregada no backoffice ou endereço externo (hasOwnPhoto).
const ownPhoto = sql`(c.image_url like '/media/%' or c.image_url ~* '^https?://')`;

const scheduled = (today: string) =>
	sql`(c.start_date is not null and coalesce(c.end_date, c.start_date) >= ${today}::date)`;

function editionState(today: string): SQL {
	return sql`case
		when c.start_date is null then 'none'
		when coalesce(c.end_date, c.start_date) < ${today}::date then 'past'
		when c.start_date <= ${today}::date then 'running'
		else 'upcoming' end`;
}

function scopeCondition(scope: CourseScope, column: SQL = sql`c.id`): SQL | null {
	if (scope === null || scope === undefined) return null;
	return sql`${column} = any(${uuidList(scope)})`;
}

// ---------- Indicadores ----------

export type CourseKpis = {
	total: number;
	published: number;
	draft: number;
	archived: number;
	// Os indicadores seguintes contam só programas publicados.
	// Com edição marcada (a decorrer ou futura).
	scheduled: number;
	// Edições que começam nos próximos 60 dias.
	upcoming60: number;
	// Sem edição marcada: sem data ou com a data já passada.
	withoutDate: number;
	withPastEdition: number;
	withoutPhoto: number;
	featured: number;
	free: number;
	withoutInstructor: number;
	withoutCategory: number;
	// Programas com vagas definidas e edição marcada: lotação e ocupação.
	seats: number;
	enrolled: number;
	// Média da ocupação (%) desses programas; null quando não há nenhum.
	avgOccupancy: number | null;
	full: number;
	byOfferType: { offerType: OfferType; label: string; published: number; total: number }[];
	// Um programa pode contar em vários níveis.
	byAudienceLevel: { level: AudienceLevel; label: string; published: number; total: number }[];
	// Por categoria (um programa pode ter várias).
	byArea: { categoryId: string; slug: string; name: string; published: number; total: number }[];
};

export async function getCourseKpis(options: { scope?: CourseScope; now?: Date } = {}): Promise<CourseKpis> {
	const today = luandaDayOf(options.now ?? new Date());
	const scope = scopeCondition(options.scope);
	const where = whereAll([scope]);
	const published = sql`c.status = 'published'`;
	const isScheduled = scheduled(today);

	const [totals, offers, levels, areas] = await Promise.all([
		firstRow<Record<string, number | null>>(sql`
			with ${instructorLinks},
			enrolled as (select e.course_id, count(*)::int as total from enrollments e group by e.course_id)
			select
				count(*)::int as total,
				count(*) filter (where ${published})::int as published,
				count(*) filter (where c.status = 'draft')::int as draft,
				count(*) filter (where c.status = 'archived')::int as archived,
				count(*) filter (where ${published} and ${isScheduled})::int as scheduled,
				count(*) filter (where ${published} and c.start_date >= ${today}::date
					and c.start_date <= ${addDays(today, 60)}::date)::int as "upcoming60",
				count(*) filter (where ${published} and not ${isScheduled})::int as "withoutDate",
				count(*) filter (where ${published} and c.start_date is not null and not ${isScheduled})::int as "withPastEdition",
				count(*) filter (where ${published} and not ${ownPhoto})::int as "withoutPhoto",
				count(*) filter (where ${published} and c.is_featured)::int as featured,
				count(*) filter (where ${published} and c.is_free)::int as free,
				count(*) filter (where ${published}
					and not exists (select 1 from instructor_links l where l.course_id = c.id))::int as "withoutInstructor",
				count(*) filter (where ${published}
					and not exists (select 1 from course_categories cc where cc.course_id = c.id))::int as "withoutCategory",
				coalesce(sum(c.seats) filter (where ${published} and ${isScheduled} and c.seats > 0), 0)::int as seats,
				coalesce(sum(coalesce(en.total, 0)) filter (where ${published} and ${isScheduled} and c.seats > 0), 0)::int as enrolled,
				(avg(least(coalesce(en.total, 0)::float8 / nullif(c.seats, 0), 1.0) * 100)
					filter (where ${published} and ${isScheduled} and c.seats > 0))::float8 as "avgOccupancy",
				count(*) filter (where ${published} and c.seats > 0 and coalesce(en.total, 0) >= c.seats)::int as "full"
			from courses c
			left join enrolled en on en.course_id = c.id
			${where}`),
		rows<{ offerType: OfferType; published: number; total: number }>(sql`
			select c.offer_type as "offerType",
				count(*) filter (where ${published})::int as published,
				count(*) filter (where c.status <> 'archived')::int as total
			from courses c
			${where}
			group by c.offer_type`),
		rows<{ level: AudienceLevel; published: number; total: number }>(sql`
			select level.value as level,
				count(*) filter (where ${published})::int as published,
				count(*) filter (where c.status <> 'archived')::int as total
			from courses c
			cross join lateral jsonb_array_elements_text(c.audience_levels) as level(value)
			${where}
			group by level.value`),
		rows<{ categoryId: string; slug: string; name: string; published: number; total: number }>(sql`
			select cat.id as "categoryId", cat.slug, cat.name->>'pt' as name,
				count(c.id) filter (where ${published})::int as published,
				count(c.id) filter (where c.status <> 'archived')::int as total
			from categories cat
			left join course_categories cc on cc.category_id = cat.id
			left join courses c on c.id = cc.course_id ${scope ? sql`and ${scope}` : sql``}
			where cat.is_active
			group by cat.id, cat.slug, cat.name, cat.sort_order
			order by cat.sort_order, cat.name->>'pt'`),
	]);

	const total = (key: string) => toNumber(totals?.[key]);
	return {
		total: total("total"),
		published: total("published"),
		draft: total("draft"),
		archived: total("archived"),
		scheduled: total("scheduled"),
		upcoming60: total("upcoming60"),
		withoutDate: total("withoutDate"),
		withPastEdition: total("withPastEdition"),
		withoutPhoto: total("withoutPhoto"),
		featured: total("featured"),
		free: total("free"),
		withoutInstructor: total("withoutInstructor"),
		withoutCategory: total("withoutCategory"),
		seats: total("seats"),
		enrolled: total("enrolled"),
		avgOccupancy:
			totals?.avgOccupancy === null || totals?.avgOccupancy === undefined ? null : round(totals.avgOccupancy, 1),
		full: total("full"),
		byOfferType: OFFER_TYPES.map((offerType) => {
			const row = offers.find((item) => item.offerType === offerType);
			return { offerType, label: offerTypeLabels[offerType], published: row?.published ?? 0, total: row?.total ?? 0 };
		}),
		byAudienceLevel: AUDIENCE_LEVELS.map((level) => {
			const row = levels.find((item) => item.level === level);
			return { level, label: audienceLevelLabels[level], published: row?.published ?? 0, total: row?.total ?? 0 };
		}),
		byArea: areas,
	};
}

// ---------- Listagem ----------

export type CourseFilters = {
	// Título (pt ou en) ou slug.
	search?: string | null;
	status?: CourseStatus | null;
	offerType?: OfferType | null;
	level?: AudienceLevel | null;
	categoryId?: string | null;
	instructorId?: string | null;
	// "scheduled" = a decorrer ou futura; "unscheduled" = sem data ou já passada.
	edition?: EditionState | "scheduled" | "unscheduled" | null;
	free?: boolean | null;
	featured?: boolean | null;
	// "own" = com fotografia própria; "missing" = com a capa genérica.
	photo?: "own" | "missing" | null;
	scope?: CourseScope;
};

export type CourseSortKey =
	| "title"
	| "updated"
	| "created"
	| "status"
	| "edition"
	| "enrolled"
	| "occupancy"
	| "requests"
	| "offer";

export type CourseListRow = {
	id: string;
	slug: string;
	title: string;
	titleEn: string;
	status: CourseStatus;
	statusLabel: string;
	offerType: OfferType;
	audienceLevels: AudienceLevel[];
	modality: CourseModality;
	skillLevel: SkillLevel;
	isFree: boolean;
	isFeatured: boolean;
	imageUrl: string;
	hasOwnPhoto: boolean;
	durationMinutes: number | null;
	price: number;
	currency: string;
	// Edição: datas aaaa-mm-dd.
	startDate: string | null;
	endDate: string | null;
	editionState: EditionState;
	// Dias até ao início (negativo quando já começou); null sem data.
	daysUntilStart: number | null;
	// Vagas (null = sem limite), inscritos, vagas livres e ocupação em %.
	seats: number | null;
	enrolled: number;
	seatsLeft: number | null;
	occupancy: number | null;
	// Pedidos do site ligados ao programa (course_id).
	requests: { total: number; open: number; won: number; byKind: Record<LeadKind, number> };
	categories: { id: string; slug: string; name: string }[];
	// Área principal do catálogo (slug), a partir das categorias.
	area: string | null;
	instructors: { id: string; name: string }[];
	publishedAt: string | null;
	createdAt: string;
	updatedAt: string;
};

type CourseRawRow = Omit<CourseListRow, "statusLabel" | "requests" | "area" | "daysUntilStart" | "seatsLeft"> & {
	requestsTotal: number;
	requestsOpen: number;
	requestsWon: number;
	requestsByKind: Partial<Record<LeadKind, number>> | null;
};

function courseConditions(filters: CourseFilters | undefined, today: string): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	const scope = scopeCondition(filters.scope);
	if (scope) parts.push(scope);
	if (filters.status && COURSE_STATUSES.includes(filters.status)) parts.push(sql`c.status = ${filters.status}`);
	if (filters.offerType && OFFER_TYPES.includes(filters.offerType)) parts.push(sql`c.offer_type = ${filters.offerType}`);
	if (filters.level && AUDIENCE_LEVELS.includes(filters.level)) {
		parts.push(sql`c.audience_levels @> ${JSON.stringify([filters.level])}::jsonb`);
	}
	if (filters.categoryId && isUuid(filters.categoryId)) {
		parts.push(sql`exists (
			select 1 from course_categories cc
			where cc.course_id = c.id and cc.category_id = ${filters.categoryId}::uuid)`);
	}
	if (filters.instructorId && isUuid(filters.instructorId)) {
		parts.push(sql`exists (
			select 1 from instructor_links l
			where l.course_id = c.id and l.instructor_id = ${filters.instructorId}::uuid)`);
	}
	if (filters.edition === "scheduled") parts.push(scheduled(today));
	else if (filters.edition === "unscheduled") parts.push(sql`not ${scheduled(today)}`);
	else if (filters.edition) parts.push(sql`${editionState(today)} = ${filters.edition}`);
	if (filters.free === true) parts.push(sql`c.is_free`);
	if (filters.free === false) parts.push(sql`not c.is_free`);
	if (filters.featured === true) parts.push(sql`c.is_featured`);
	if (filters.featured === false) parts.push(sql`not c.is_featured`);
	if (filters.photo === "own") parts.push(ownPhoto);
	if (filters.photo === "missing") parts.push(sql`not ${ownPhoto}`);
	const search = searchCondition(filters.search, [sql`c.title->>'pt'`, sql`c.title->>'en'`, sql`c.slug`]);
	if (search) parts.push(search);
	return parts;
}

const occupancySql = sql`case when c.seats > 0 then coalesce(en.total, 0)::float8 / c.seats * 100 end`;

// Linhas de programas com as métricas todas, numa só consulta.
function courseQuery(today: string, where: SQL, tail: SQL): SQL {
	const kindObject = sql.join(
		LEAD_KINDS.map((kind) => sql`${kind}::text, count(*) filter (where r.kind = ${kind})::int`),
		sql`, `
	);
	return sql`
		with ${instructorLinks},
		enrolled as (
			select e.course_id, count(*)::int as total from enrollments e group by e.course_id
		),
		requested as (
			select r.course_id,
				count(*)::int as total,
				count(*) filter (where r.status <> 'closed')::int as open_total,
				count(*) filter (where r.outcome = 'won')::int as won_total,
				jsonb_build_object(${kindObject}) as by_kind
			from company_requests r
			where r.course_id is not null
			group by r.course_id
		)
		select
			c.id, c.slug,
			coalesce(c.title->>'pt', '') as title,
			coalesce(c.title->>'en', '') as "titleEn",
			c.status, c.offer_type as "offerType", c.audience_levels as "audienceLevels",
			c.modality, c.skill_level as "skillLevel",
			c.is_free as "isFree", c.is_featured as "isFeatured",
			c.image_url as "imageUrl", ${ownPhoto} as "hasOwnPhoto",
			c.duration_minutes as "durationMinutes", c.price::float8 as price, c.currency,
			c.start_date::text as "startDate", c.end_date::text as "endDate",
			${editionState(today)} as "editionState",
			c.seats,
			coalesce(en.total, 0) as enrolled,
			round((${occupancySql})::numeric, 1)::float8 as occupancy,
			coalesce(rq.total, 0) as "requestsTotal",
			coalesce(rq.open_total, 0) as "requestsOpen",
			coalesce(rq.won_total, 0) as "requestsWon",
			rq.by_kind as "requestsByKind",
			coalesce(cats.items, '[]'::jsonb) as categories,
			coalesce(ins.items, '[]'::jsonb) as instructors,
			${isoTs(sql`c.published_at`)} as "publishedAt",
			${isoTs(sql`c.created_at`)} as "createdAt",
			${isoTs(sql`c.updated_at`)} as "updatedAt"
		from courses c
		left join enrolled en on en.course_id = c.id
		left join requested rq on rq.course_id = c.id
		left join lateral (
			select jsonb_agg(
				jsonb_build_object('id', cat.id, 'slug', cat.slug, 'name', cat.name->>'pt')
				order by cat.sort_order, cat.name->>'pt') as items
			from course_categories cc
			join categories cat on cat.id = cc.category_id
			where cc.course_id = c.id
		) cats on true
		left join lateral (
			select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name) order by l.sort_order, i.name) as items
			from instructor_links l
			join instructor_profiles i on i.id = l.instructor_id
			where l.course_id = c.id
		) ins on true
		${where}
		${tail}`;
}

function toCourseRow(row: CourseRawRow, today: string): CourseListRow {
	const { requestsTotal, requestsOpen, requestsWon, requestsByKind, ...rest } = row;
	return {
		...rest,
		statusLabel: courseStatusLabels[row.status] ?? row.status,
		audienceLevels: Array.isArray(row.audienceLevels) ? row.audienceLevels : [],
		daysUntilStart: row.startDate ? daysBetween(today, row.startDate) : null,
		seatsLeft: row.seats === null ? null : Math.max(0, row.seats - row.enrolled),
		requests: {
			total: requestsTotal,
			open: requestsOpen,
			won: requestsWon,
			byKind: Object.fromEntries(LEAD_KINDS.map((kind) => [kind, toNumber(requestsByKind?.[kind])])) as Record<
				LeadKind,
				number
			>,
		},
		area: areaOf(row.categories.map((category) => category.slug)),
	};
}

function courseSortColumns(today: string): Record<CourseSortKey, SQL> {
	return {
		title: sql`${sortTextSql(sql`c.title->>'pt'`)}`,
		updated: sql`c.updated_at`,
		created: sql`c.created_at`,
		status: sql`c.status`,
		// Só as edições por acontecer entram na ordenação; as passadas ficam no fim.
		edition: sql`case when ${scheduled(today)} then c.start_date end`,
		enrolled: sql`coalesce(en.total, 0)`,
		occupancy: occupancySql,
		requests: sql`coalesce(rq.total, 0)`,
		offer: sql`c.offer_type`,
	};
}

export async function listCourses(
	filters: CourseFilters = {},
	sort: Sort<CourseSortKey> = {},
	page: PageArgs = {},
	now: Date = new Date()
): Promise<Paged<CourseListRow>> {
	const today = luandaDayOf(now);
	const window = pageWindow(page);
	const where = whereAll(courseConditions(filters, today));
	const order = orderBy(sort, courseSortColumns(today), { by: "title", direction: "asc" }, sql`${sortTextSql(sql`c.title->>'pt'`)}, c.id`);
	const [data, count] = await Promise.all([
		rows<CourseRawRow>(courseQuery(today, where, sql`${order} limit ${window.pageSize} offset ${window.offset}`)),
		firstRow<{ total: number }>(sql`with ${instructorLinks} select count(*)::int as total from courses c ${where}`),
	]);
	return paged(
		data.map((row) => toCourseRow(row, today)),
		count?.total ?? 0,
		window
	);
}

export type CourseOption = { id: string; slug: string; title: string; status: CourseStatus };

// Programas para os filtros e selectores (título em português).
export async function getCourseOptions(
	options: { scope?: CourseScope; status?: CourseStatus | null } = {}
): Promise<CourseOption[]> {
	return rows<CourseOption>(sql`
		select c.id, c.slug, coalesce(c.title->>'pt', '') as title, c.status
		from courses c
		${whereAll([scopeCondition(options.scope), options.status ? sql`c.status = ${options.status}` : null])}
		order by ${sortTextSql(sql`c.title->>'pt'`)}`);
}

// ---------- Resumo de um programa ----------

export type CourseRequestRow = {
	id: string;
	kind: LeadKind;
	kindLabel: string;
	status: CompanyRequestStatus;
	statusLabel: string;
	outcome: LeadOutcome | null;
	contactName: string;
	companyName: string;
	email: string;
	createdAt: string;
};

export type CourseEnrolmentRow = {
	id: string;
	userId: string;
	name: string;
	email: string;
	status: EnrollmentStatus;
	statusLabel: string;
	progress: number;
	createdAt: string;
};

export type CourseOverview = {
	course: CourseListRow & { excerpt: Localized; language: string };
	requests: {
		total: number;
		open: number;
		won: number;
		last30: number;
		byKind: { kind: LeadKind; label: string; value: number }[];
		byStatus: { status: CompanyRequestStatus; label: string; value: number }[];
	};
	enrolments: {
		total: number;
		last30: number;
		byStatus: { status: EnrollmentStatus; label: string; value: number }[];
	};
	latestRequests: CourseRequestRow[];
	latestEnrolments: CourseEnrolmentRow[];
};

const ENROLMENT_STATUSES: EnrollmentStatus[] = ["not_started", "in_progress", "completed"];
const REQUEST_STATUSES: CompanyRequestStatus[] = ["new", "in_progress", "closed"];

// Devolve null quando o programa não existe ou está fora do âmbito indicado.
export async function getCourseOverview(
	id: string,
	options: { scope?: CourseScope; latest?: number; now?: Date } = {}
): Promise<CourseOverview | null> {
	if (!isUuid(id)) return null;
	if (options.scope && !options.scope.includes(id)) return null;
	const now = options.now ?? new Date();
	const today = luandaDayOf(now);
	const latest = Math.max(1, Math.min(50, options.latest ?? 8));
	const since = sql`${new Date(now.getTime() - 30 * 86_400_000).toISOString()}::timestamp`;

	const [raw, extra, requestStatuses, requestTotals, enrolmentStatuses, latestRequests, latestEnrolments] =
		await Promise.all([
			firstRow<CourseRawRow>(courseQuery(today, sql`where c.id = ${id}::uuid`, sql``)),
			firstRow<{ excerpt: Localized; language: string }>(sql`
				select c.excerpt, c.language from courses c where c.id = ${id}::uuid`),
			rows<{ status: CompanyRequestStatus; value: number }>(sql`
				select r.status, count(*)::int as value
				from company_requests r where r.course_id = ${id}::uuid group by r.status`),
			firstRow<{ last30: number }>(sql`
				select count(*) filter (where r.created_at >= ${since})::int as last30
				from company_requests r where r.course_id = ${id}::uuid`),
			rows<{ status: EnrollmentStatus; value: number; last30: number }>(sql`
				select e.status, count(*)::int as value,
					count(*) filter (where e.created_at >= ${since})::int as last30
				from enrollments e where e.course_id = ${id}::uuid group by e.status`),
			rows<Omit<CourseRequestRow, "kindLabel" | "statusLabel">>(sql`
				select r.id, r.kind, r.status, r.outcome, r.contact_name as "contactName",
					r.company_name as "companyName", r.email, ${isoTs(sql`r.created_at`)} as "createdAt"
				from company_requests r
				where r.course_id = ${id}::uuid
				order by r.created_at desc
				limit ${latest}`),
			rows<Omit<CourseEnrolmentRow, "statusLabel">>(sql`
				select e.id, e.user_id as "userId", u.name, u.email, e.status, e.progress,
					${isoTs(sql`e.created_at`)} as "createdAt"
				from enrollments e
				join "user" u on u.id = e.user_id
				where e.course_id = ${id}::uuid
				order by e.created_at desc
				limit ${latest}`),
		]);
	if (!raw) return null;

	const course = toCourseRow(raw, today);
	return {
		course: { ...course, excerpt: extra?.excerpt ?? { pt: "", en: "" }, language: extra?.language ?? "pt" },
		requests: {
			total: course.requests.total,
			open: course.requests.open,
			won: course.requests.won,
			last30: requestTotals?.last30 ?? 0,
			byKind: LEAD_KINDS.map((kind) => ({
				kind,
				label: leadKindLabels[kind],
				value: course.requests.byKind[kind],
			})),
			byStatus: REQUEST_STATUSES.map((status) => ({
				status,
				label: companyRequestStatusLabels[status] ?? status,
				value: requestStatuses.find((row) => row.status === status)?.value ?? 0,
			})),
		},
		enrolments: {
			total: course.enrolled,
			last30: enrolmentStatuses.reduce((sum, row) => sum + row.last30, 0),
			byStatus: ENROLMENT_STATUSES.map((status) => ({
				status,
				label: enrollmentStatusLabels[status] ?? status,
				value: enrolmentStatuses.find((row) => row.status === status)?.value ?? 0,
			})),
		},
		latestRequests: latestRequests.map((row) => ({
			...row,
			kindLabel: leadKindLabels[row.kind] ?? row.kind,
			statusLabel: companyRequestStatusLabels[row.status] ?? row.status,
		})),
		latestEnrolments: latestEnrolments.map((row) => ({
			...row,
			statusLabel: enrollmentStatusLabels[row.status] ?? row.status,
		})),
	};
}

// ---------- Agenda de edições ----------

export type EditionMonth = {
	// aaaa-mm (mês em que a edição começa).
	month: string;
	label: string;
	editions: CourseListRow[];
};

export type EditionsAgenda = {
	// A decorrer e futuras, por mês, da mais próxima para a mais distante.
	upcoming: EditionMonth[];
	// Passadas, por mês, da mais recente para a mais antiga.
	past: EditionMonth[];
	// Programas publicados sem data marcada.
	withoutDate: CourseListRow[];
	totals: {
		upcoming: number;
		running: number;
		past: number;
		withoutDate: number;
		// Lotação e inscritos das edições por acontecer com vagas definidas.
		seats: number;
		enrolled: number;
		avgOccupancy: number | null;
	};
};

function groupByMonth(editions: CourseListRow[]): EditionMonth[] {
	const groups: EditionMonth[] = [];
	for (const edition of editions) {
		const month = (edition.startDate ?? "").slice(0, 7);
		const last = groups[groups.length - 1];
		if (last && last.month === month) last.editions.push(edition);
		else groups.push({ month, label: formatMonth(month), editions: [edition] });
	}
	return groups;
}

// Agenda das edições de programas não arquivados (rascunhos incluídos, com o seu estado).
export async function getEditionsAgenda(
	options: { scope?: CourseScope; now?: Date; pastLimit?: number } = {}
): Promise<EditionsAgenda> {
	const today = luandaDayOf(options.now ?? new Date());
	const scope = scopeCondition(options.scope);
	const data = await rows<CourseRawRow>(
		courseQuery(
			today,
			whereAll([
				scope,
				sql`c.status <> 'archived'`,
				sql`(c.start_date is not null or c.status = 'published')`,
			]),
			sql`order by c.start_date asc nulls last, ${sortTextSql(sql`c.title->>'pt'`)}`
		)
	);
	const all = data.map((row) => toCourseRow(row, today));
	const upcoming = all.filter((row) => row.editionState === "upcoming" || row.editionState === "running");
	const past = all
		.filter((row) => row.editionState === "past")
		.reverse()
		.slice(0, Math.max(1, options.pastLimit ?? 200));
	const withoutDate = all.filter((row) => row.editionState === "none");
	const withSeats = upcoming.filter((row) => row.seats !== null && row.seats > 0);
	const occupancies = withSeats.map((row) => Math.min(100, row.occupancy ?? 0));

	return {
		upcoming: groupByMonth(upcoming),
		past: groupByMonth(past),
		withoutDate,
		totals: {
			upcoming: upcoming.filter((row) => row.editionState === "upcoming").length,
			running: upcoming.filter((row) => row.editionState === "running").length,
			past: all.filter((row) => row.editionState === "past").length,
			withoutDate: withoutDate.length,
			seats: withSeats.reduce((sum, row) => sum + (row.seats ?? 0), 0),
			enrolled: withSeats.reduce((sum, row) => sum + row.enrolled, 0),
			avgOccupancy: occupancies.length
				? round(occupancies.reduce((sum, value) => sum + value, 0) / occupancies.length, 1)
				: null,
		},
	};
}

// Próximas edições (a decorrer e futuras) de programas publicados, para o painel.
export async function getUpcomingEditions(
	options: { scope?: CourseScope; limit?: number; withinDays?: number | null; now?: Date } = {}
): Promise<CourseListRow[]> {
	const today = luandaDayOf(options.now ?? new Date());
	const limit = Math.max(1, Math.min(100, options.limit ?? 6));
	const data = await rows<CourseRawRow>(
		courseQuery(
			today,
			whereAll([
				scopeCondition(options.scope),
				sql`c.status = 'published'`,
				scheduled(today),
				options.withinDays ? sql`c.start_date <= ${addDays(today, options.withinDays)}::date` : null,
			]),
			sql`order by c.start_date asc, ${sortTextSql(sql`c.title->>'pt'`)} limit ${limit}`
		)
	);
	return data.map((row) => toCourseRow(row, today));
}

// ---------- Categorias ----------

export type CategoryRow = {
	id: string;
	slug: string;
	name: Localized;
	description: Localized;
	iconUrl: string | null;
	imageUrl: string | null;
	sortOrder: number;
	isActive: boolean;
	// Programas ligados à categoria: todos e só os publicados.
	courses: number;
	published: number;
	createdAt: string;
	updatedAt: string;
};

export async function getCategoriesWithCounts(): Promise<CategoryRow[]> {
	return rows<CategoryRow>(sql`
		select cat.id, cat.slug, cat.name, cat.description,
			cat.icon_url as "iconUrl", cat.image_url as "imageUrl",
			cat.sort_order as "sortOrder", cat.is_active as "isActive",
			count(c.id)::int as courses,
			count(c.id) filter (where c.status = 'published')::int as published,
			${isoTs(sql`cat.created_at`)} as "createdAt",
			${isoTs(sql`cat.updated_at`)} as "updatedAt"
		from categories cat
		left join course_categories cc on cc.category_id = cat.id
		left join courses c on c.id = cc.course_id
		group by cat.id
		order by cat.sort_order, cat.created_at desc`);
}

// ---------- Formadores ----------

export type InstructorRow = {
	id: string;
	slug: string;
	name: string;
	headline: Localized;
	bio: Localized;
	photoUrl: string | null;
	isFeatured: boolean;
	// Conta do site ligada ao formador (dá-lhe acesso aos seus programas).
	user: { id: string; name: string; email: string; role: string; banned: boolean } | null;
	// Programas que lecciona: todos e só os publicados.
	courses: number;
	published: number;
	// Pessoas diferentes inscritas nos seus programas.
	enrolees: number;
	courseList: { id: string; slug: string; title: string; status: CourseStatus }[];
	createdAt: string;
	updatedAt: string;
};

export async function getInstructorsWithCounts(
	filters: { search?: string | null; linked?: boolean | null } = {}
): Promise<InstructorRow[]> {
	type Raw = Omit<InstructorRow, "user" | "courses" | "published"> & {
		userId: string | null;
		userName: string | null;
		userEmail: string | null;
		userRole: string | null;
		userBanned: boolean | null;
	};
	const data = await rows<Raw>(sql`
		with ${instructorLinks}
		select i.id, i.slug, i.name, i.headline, i.bio,
			i.photo_url as "photoUrl", i.is_featured as "isFeatured",
			i.user_id as "userId", u.name as "userName", u.email as "userEmail",
			u.role as "userRole", coalesce(u.banned, false) as "userBanned",
			coalesce(taught.items, '[]'::jsonb) as "courseList",
			(select count(distinct e.user_id)::int
				from enrollments e
				join instructor_links l on l.course_id = e.course_id
				where l.instructor_id = i.id) as enrolees,
			${isoTs(sql`i.created_at`)} as "createdAt",
			${isoTs(sql`i.updated_at`)} as "updatedAt"
		from instructor_profiles i
		left join "user" u on u.id = i.user_id
		left join lateral (
			select jsonb_agg(
				jsonb_build_object('id', c.id, 'slug', c.slug, 'title', c.title->>'pt', 'status', c.status)
				order by ${sortTextSql(sql`c.title->>'pt'`)}) as items
			from instructor_links l
			join courses c on c.id = l.course_id
			where l.instructor_id = i.id
		) taught on true
		${whereAll([
			searchCondition(filters.search, [sql`i.name`, sql`i.headline->>'pt'`, sql`u.name`, sql`u.email`]),
			filters.linked === true ? sql`i.user_id is not null` : null,
			filters.linked === false ? sql`i.user_id is null` : null,
		])}
		order by ${sortTextSql(sql`i.name`)}, i.id`);

	return data.map((row) => {
		const { userId, userName, userEmail, userRole, userBanned, ...rest } = row;
		return {
			...rest,
			user:
				userId && userName !== null
					? { id: userId, name: userName, email: userEmail ?? "", role: userRole ?? "student", banned: Boolean(userBanned) }
					: null,
			courses: row.courseList.length,
			published: row.courseList.filter((course) => course.status === "published").length,
		};
	});
}

// Ocupação em % (0-100, limitada a 100). null quando o programa não tem vagas definidas.
export function occupancyOf(enrolled: number, seats: number | null): number | null {
	if (seats === null || seats <= 0) return null;
	return percent(Math.min(enrolled, seats), seats);
}
