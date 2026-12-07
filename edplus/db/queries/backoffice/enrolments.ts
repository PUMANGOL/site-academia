// Inscrições (enrollments): indicadores, evolução, programas com mais inscrições
// e listagem. Só para o servidor. O "âmbito" (scope) limita aos programas do
// formador, como em ./courses.

import { sql, type SQL } from "drizzle-orm";
import type { EnrollmentStatus } from "@/db/schema/orders";
import type { CourseStatus } from "@/db/schema/types";
import { luandaDay as luandaDayOf, type Granularity, type Period } from "@/lib/backoffice-period";
import { enrollmentStatusLabels } from "@/lib/reports";
import type { CourseScope } from "./courses";
import {
	fillSeries,
	firstRow,
	hasPrevious,
	inPeriod,
	inPreviousPeriod,
	isUuid,
	isoTs,
	luandaBucket,
	metric,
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
	type Metric,
	type PageArgs,
	type Paged,
	type SeriesPoint,
	type Sort,
} from "./shared";

export const ENROLMENT_STATUSES: EnrollmentStatus[] = ["not_started", "in_progress", "completed"];

export function isEnrolmentStatus(value: unknown): value is EnrollmentStatus {
	return ENROLMENT_STATUSES.includes(value as EnrollmentStatus);
}

function scopeCondition(scope: CourseScope): SQL | null {
	if (scope === null || scope === undefined) return null;
	return sql`e.course_id = any(${uuidList(scope)})`;
}

// ---------- Indicadores ----------

export type EnrolmentKpis = {
	// Todas as inscrições (não depende do período).
	total: number;
	// Pessoas diferentes inscritas.
	students: number;
	// Inscrições feitas no período.
	inPeriod: Metric;
	completed: number;
	// % concluídas sobre o total (null sem inscrições).
	completionRate: number | null;
	avgProgress: number | null;
	// Inscrições em edições a decorrer ou futuras (pessoas esperadas).
	expected: number;
	// Média da ocupação (%) dos programas publicados com vagas e edição marcada.
	avgOccupancy: number | null;
	byStatus: { status: EnrollmentStatus; label: string; value: number }[];
};

export async function getEnrolmentKpis(
	period: Period,
	options: { scope?: CourseScope; now?: Date } = {}
): Promise<EnrolmentKpis> {
	const today = luandaDayOf(options.now ?? new Date());
	const scope = scopeCondition(options.scope);
	const current = inPeriod(sql`e.created_at`, period);
	const previous = inPreviousPeriod(sql`e.created_at`, period);

	const [totals, statuses, occupancy] = await Promise.all([
		firstRow<Record<string, number | null>>(sql`
			select
				count(*)::int as total,
				count(distinct e.user_id)::int as students,
				count(*) filter (where ${current})::int as "inPeriod",
				count(*) filter (where ${previous})::int as "inPrevious",
				count(*) filter (where e.status = 'completed')::int as completed,
				avg(e.progress)::float8 as "avgProgress",
				count(*) filter (
					where c.start_date is not null and coalesce(c.end_date, c.start_date) >= ${today}::date
				)::int as expected
			from enrollments e
			join courses c on c.id = e.course_id
			${whereAll([scope])}`),
		rows<{ status: EnrollmentStatus; value: number }>(sql`
			select e.status, count(*)::int as value
			from enrollments e
			${whereAll([scope])}
			group by e.status`),
		firstRow<{ value: number | null }>(sql`
			select avg(least(coalesce(en.total, 0)::float8 / c.seats, 1.0) * 100)::float8 as value
			from courses c
			left join (
				select e.course_id, count(*)::int as total from enrollments e group by e.course_id
			) en on en.course_id = c.id
			where c.status = 'published' and c.seats > 0
				and c.start_date is not null and coalesce(c.end_date, c.start_date) >= ${today}::date
				${options.scope === null || options.scope === undefined ? sql`` : sql`and c.id = any(${uuidList(options.scope)})`}`),
	]);

	const total = toNumber(totals?.total);
	const completed = toNumber(totals?.completed);
	return {
		total,
		students: toNumber(totals?.students),
		inPeriod: metric(toNumber(totals?.inPeriod), hasPrevious(period) ? toNumber(totals?.inPrevious) : null),
		completed,
		completionRate: percent(completed, total),
		avgProgress: totals?.avgProgress === null || totals?.avgProgress === undefined ? null : round(totals.avgProgress, 1),
		expected: toNumber(totals?.expected),
		avgOccupancy: occupancy?.value === null || occupancy?.value === undefined ? null : round(occupancy.value, 1),
		byStatus: ENROLMENT_STATUSES.map((status) => ({
			status,
			label: enrollmentStatusLabels[status] ?? status,
			value: statuses.find((row) => row.status === status)?.value ?? 0,
		})),
	};
}

// ---------- Indicadores do período ----------

// Ao contrário de getEnrolmentKpis (fotografia de todas as inscrições), aqui tudo se
// refere às inscrições FEITAS no período, com a comparação com o período anterior.
export type EnrolmentPeriodKpis = {
	// Inscrições feitas no período.
	enrolments: Metric;
	// Pessoas diferentes que se inscreveram no período.
	students: Metric;
	// Estado actual dessas inscrições.
	notStarted: Metric;
	inProgress: Metric;
	completed: Metric;
	// Conclusões registadas no período (pela data de conclusão, seja qual for a data da inscrição).
	completions: Metric;
	// % concluídas sobre as inscrições do período (null sem inscrições); a variação é em pontos percentuais.
	completionRate: Metric;
	// Progresso médio (0–100) das inscrições do período; null sem inscrições.
	avgProgress: Metric;
};

export async function getEnrolmentPeriodKpis(
	period: Period,
	options: { scope?: CourseScope; courseId?: string | null } = {}
): Promise<EnrolmentPeriodKpis> {
	const current = inPeriod(sql`e.created_at`, period);
	const previous = inPreviousPeriod(sql`e.created_at`, period);
	const doneNow = inPeriod(sql`e.completed_at`, period);
	const doneBefore = inPreviousPeriod(sql`e.completed_at`, period);
	const course = options.courseId && isUuid(options.courseId) ? sql`e.course_id = ${options.courseId}::uuid` : null;

	const row = await firstRow<Record<string, number | null>>(sql`
		select
			count(*) filter (where ${current})::int as total,
			count(*) filter (where ${previous})::int as "totalPrev",
			count(distinct e.user_id) filter (where ${current})::int as students,
			count(distinct e.user_id) filter (where ${previous})::int as "studentsPrev",
			count(*) filter (where ${current} and e.status = 'not_started')::int as "notStarted",
			count(*) filter (where ${previous} and e.status = 'not_started')::int as "notStartedPrev",
			count(*) filter (where ${current} and e.status = 'in_progress')::int as "inProgress",
			count(*) filter (where ${previous} and e.status = 'in_progress')::int as "inProgressPrev",
			count(*) filter (where ${current} and e.status = 'completed')::int as completed,
			count(*) filter (where ${previous} and e.status = 'completed')::int as "completedPrev",
			count(*) filter (where e.status = 'completed' and e.completed_at is not null and ${doneNow})::int as completions,
			count(*) filter (where e.status = 'completed' and e.completed_at is not null and ${doneBefore})::int as "completionsPrev",
			(avg(e.progress) filter (where ${current}))::float8 as "avgProgress",
			(avg(e.progress) filter (where ${previous}))::float8 as "avgProgressPrev"
		from enrollments e
		${whereAll([scopeCondition(options.scope), course])}`);

	const compare = hasPrevious(period);
	const count = (key: string) => metric(toNumber(row?.[key]), compare ? toNumber(row?.[`${key}Prev`]) : null);
	const total = toNumber(row?.total);
	const totalPrev = toNumber(row?.totalPrev);
	const rounded = (value: number | null | undefined) => (value === null || value === undefined ? null : round(value, 1));

	return {
		enrolments: count("total"),
		students: count("students"),
		notStarted: count("notStarted"),
		inProgress: count("inProgress"),
		completed: count("completed"),
		completions: count("completions"),
		completionRate: metric(
			percent(toNumber(row?.completed), total),
			compare ? percent(toNumber(row?.completedPrev), totalPrev) : null
		),
		avgProgress: metric(rounded(row?.avgProgress), compare ? rounded(row?.avgProgressPrev) : null),
	};
}

// ---------- Evolução ----------

export type EnrolmentTrend = {
	granularity: Granularity;
	points: SeriesPoint<"value" | "completed">[];
};

// Inscrições por dia, semana ou mês. Por omissão usa o agrupamento do período;
// `granularity: "month"` força a série mensal.
export async function getEnrolmentTrend(
	period: Period,
	options: { scope?: CourseScope; granularity?: Granularity; now?: Date } = {}
): Promise<EnrolmentTrend> {
	const granularity = options.granularity ?? period.granularity;
	const data = await rows<{ key: string; value: number; completed: number }>(sql`
		select ${luandaBucket(sql`e.created_at`, granularity)} as key,
			count(*)::int as value,
			count(*) filter (where e.status = 'completed')::int as completed
		from enrollments e
		${whereAll([inPeriod(sql`e.created_at`, period), scopeCondition(options.scope)])}
		group by 1
		order by 1`);
	const firstKey = data[0]?.key ?? null;
	return {
		granularity,
		points: fillSeries(period, data, ["value", "completed"] as const, {
			granularity,
			firstDay: firstKey ? (firstKey.length === 7 ? `${firstKey}-01` : firstKey) : null,
			now: options.now,
		}),
	};
}

// ---------- Programas com mais inscrições ----------

export type EnrolmentCourseRow = {
	courseId: string;
	slug: string;
	title: string;
	status: CourseStatus;
	// Inscrições no período e no total.
	value: number;
	total: number;
	seats: number | null;
	occupancy: number | null;
	startDate: string | null;
};

export async function getEnrolmentTopCourses(
	period: Period,
	options: { scope?: CourseScope; limit?: number } = {}
): Promise<EnrolmentCourseRow[]> {
	const current = inPeriod(sql`e.created_at`, period);
	return rows<EnrolmentCourseRow>(sql`
		select c.id as "courseId", c.slug, coalesce(c.title->>'pt', '') as title, c.status,
			count(*) filter (where ${current})::int as value,
			count(*)::int as total,
			c.seats,
			case when c.seats > 0 then round(least(count(*)::numeric / c.seats, 1) * 100, 1)::float8 end as occupancy,
			c.start_date::text as "startDate"
		from enrollments e
		join courses c on c.id = e.course_id
		${whereAll([scopeCondition(options.scope)])}
		group by c.id
		having count(*) filter (where ${current}) > 0
		order by value desc, total desc, ${sortTextSql(sql`c.title->>'pt'`)}
		limit ${Math.max(1, Math.min(100, options.limit ?? 8))}`);
}

// ---------- Listagem ----------

export type EnrolmentFilters = {
	// Nome ou e-mail do formando, ou título do programa.
	search?: string | null;
	courseId?: string | null;
	userId?: string | null;
	status?: EnrollmentStatus | null;
	// Data da inscrição (created_at).
	period?: Pick<Period, "from" | "to"> | null;
	scope?: CourseScope;
};

export type EnrolmentSortKey = "created" | "student" | "course" | "status" | "progress" | "edition";

export type EnrolmentListRow = {
	id: string;
	status: EnrollmentStatus;
	statusLabel: string;
	progress: number;
	createdAt: string;
	completedAt: string | null;
	user: { id: string; name: string; email: string };
	course: {
		id: string;
		slug: string;
		title: string;
		status: CourseStatus;
		startDate: string | null;
		endDate: string | null;
		isFree: boolean;
	};
};

function enrolmentConditions(filters: EnrolmentFilters | undefined): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	const scope = scopeCondition(filters.scope);
	if (scope) parts.push(scope);
	if (filters.courseId && isUuid(filters.courseId)) parts.push(sql`e.course_id = ${filters.courseId}::uuid`);
	if (filters.userId) parts.push(sql`e.user_id = ${filters.userId}`);
	if (filters.status && isEnrolmentStatus(filters.status)) parts.push(sql`e.status = ${filters.status}`);
	if (filters.period) parts.push(inPeriod(sql`e.created_at`, filters.period));
	const search = searchCondition(filters.search, [sql`u.name`, sql`u.email`, sql`c.title->>'pt'`]);
	if (search) parts.push(search);
	return parts;
}

type EnrolmentRawRow = {
	id: string;
	status: EnrollmentStatus;
	progress: number;
	createdAt: string;
	completedAt: string | null;
	userId: string;
	userName: string;
	userEmail: string;
	courseId: string;
	courseSlug: string;
	courseTitle: string;
	courseStatus: CourseStatus;
	startDate: string | null;
	endDate: string | null;
	isFree: boolean;
};

const enrolmentSelect = sql`
	e.id, e.status, e.progress,
	${isoTs(sql`e.created_at`)} as "createdAt",
	${isoTs(sql`e.completed_at`)} as "completedAt",
	u.id as "userId", u.name as "userName", u.email as "userEmail",
	c.id as "courseId", c.slug as "courseSlug", coalesce(c.title->>'pt', '') as "courseTitle",
	c.status as "courseStatus", c.start_date::text as "startDate", c.end_date::text as "endDate",
	c.is_free as "isFree"`;

const enrolmentFrom = sql`
	from enrollments e
	join "user" u on u.id = e.user_id
	join courses c on c.id = e.course_id`;

const enrolmentSortColumns: Record<EnrolmentSortKey, SQL> = {
	created: sql`e.created_at`,
	student: sql`${sortTextSql(sql`u.name`)}`,
	course: sql`${sortTextSql(sql`c.title->>'pt'`)}`,
	status: sql`e.status`,
	progress: sql`e.progress`,
	edition: sql`c.start_date`,
};

function toEnrolmentRow(row: EnrolmentRawRow): EnrolmentListRow {
	return {
		id: row.id,
		status: row.status,
		statusLabel: enrollmentStatusLabels[row.status] ?? row.status,
		progress: row.progress,
		createdAt: row.createdAt,
		completedAt: row.completedAt,
		user: { id: row.userId, name: row.userName, email: row.userEmail },
		course: {
			id: row.courseId,
			slug: row.courseSlug,
			title: row.courseTitle,
			status: row.courseStatus,
			startDate: row.startDate,
			endDate: row.endDate,
			isFree: row.isFree,
		},
	};
}

export async function listEnrolments(
	filters: EnrolmentFilters = {},
	sort: Sort<EnrolmentSortKey> = {},
	page: PageArgs = {}
): Promise<Paged<EnrolmentListRow>> {
	const window = pageWindow(page);
	const where = whereAll(enrolmentConditions(filters));
	const [data, count] = await Promise.all([
		rows<EnrolmentRawRow>(sql`
			select ${enrolmentSelect}
			${enrolmentFrom}
			${where}
			${orderBy(sort, enrolmentSortColumns, { by: "created", direction: "desc" }, sql`e.created_at desc, e.id`)}
			limit ${window.pageSize} offset ${window.offset}`),
		firstRow<{ total: number }>(sql`select count(*)::int as total ${enrolmentFrom} ${where}`),
	]);
	return paged(data.map(toEnrolmentRow), count?.total ?? 0, window);
}

// Linhas para a exportação em Excel (mesmos filtros da listagem).
export async function getEnrolmentsForExport(
	filters: EnrolmentFilters = {},
	sort: Sort<EnrolmentSortKey> = {},
	limit = 10000
): Promise<EnrolmentListRow[]> {
	const data = await rows<EnrolmentRawRow>(sql`
		select ${enrolmentSelect}
		${enrolmentFrom}
		${whereAll(enrolmentConditions(filters))}
		${orderBy(sort, enrolmentSortColumns, { by: "created", direction: "desc" }, sql`e.created_at desc, e.id`)}
		limit ${Math.max(1, Math.min(50000, limit))}`);
	return data.map(toEnrolmentRow);
}

// Últimas inscrições, para o painel.
export async function getLatestEnrolments(
	options: { scope?: CourseScope; limit?: number } = {}
): Promise<EnrolmentListRow[]> {
	const result = await listEnrolments(
		{ scope: options.scope },
		{ by: "created", direction: "desc" },
		{ page: 1, pageSize: options.limit ?? 8 }
	);
	return result.rows;
}
