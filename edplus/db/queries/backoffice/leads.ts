// Pedidos recebidos pelo site (company_requests): indicadores, séries, listagem,
// detalhe e apoio ao menu. Só para o servidor.
//
// Regra dos indicadores: tudo o que depende do período descreve os pedidos
// RECEBIDOS nesse período (created_at). O que está "por tratar" (backlog) é o
// estado de agora e não depende do período.

import { sql, type SQL } from "drizzle-orm";
import type { LeadKind, LeadOutcome, RequestEventType } from "@/db/schema/types";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import {
	BUSINESS_DAY_END_HOUR,
	BUSINESS_DAY_START_HOUR,
	FIRST_RESPONSE_SLA_BUSINESS_HOURS,
	FIRST_RESPONSE_SLA_LABEL,
	businessHoursBetween,
	hoursBetween,
	type Period,
} from "@/lib/backoffice-period";
import {
	LEAD_KINDS,
	LEAD_OUTCOMES,
	formatLeadParticipants,
	leadCompany,
	leadKindLabels,
	leadOutcomeLabels,
} from "@/lib/leads";
import { rolesWith } from "@/lib/permissions";
import { companyRequestStatusLabels } from "@/lib/reports";
import {
	andAll,
	average,
	fillSeries,
	firstRow,
	hasPrevious,
	inPeriod,
	inPreviousPeriod,
	isUuid,
	isoTs,
	luandaBucket,
	luandaHour,
	luandaTs,
	luandaWeekday,
	median,
	metric,
	orderBy,
	pageWindow,
	paged,
	percent,
	round,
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

export const LEAD_STATUSES: CompanyRequestStatus[] = ["new", "in_progress", "closed"];

export function isLeadStatus(value: unknown): value is CompanyRequestStatus {
	return LEAD_STATUSES.includes(value as CompanyRequestStatus);
}

// ---------- Origem ----------

const ORIGIN_PAGES: [prefix: string, label: string][] = [
	["/catalogo", "Catálogo"],
	["/courses", "Ficha de programa"],
	["/parceiros", "Empresas"],
	["/orientador", "Orientador"],
	["/calendario", "Calendário"],
	["/contact", "Contacto"],
	["/noticias", "Notícias"],
	["/about", "Sobre"],
	["/instructors", "Formadores"],
];

export const UNKNOWN_ORIGIN_LABEL = "Origem desconhecida";

// O formulário público envia o caminho da página (location.pathname), mas a server action
// aceita qualquer texto. Só um caminho do próprio site conta como página de origem: começa
// por "/", não por "//" nem "/\" (o browser lê-os como outro domínio) e não tem espaços nem
// caracteres de controlo (o browser retira tabulações e mudanças de linha de um endereço,
// e "/\t/outro.site" passaria a "//outro.site").
const SITE_PATH = /^\/(?![/\\])[^\s\\\u0000-\u001f\u007f]*$/;

export function isSiteOriginPath(origin: string | null | undefined): origin is string {
	return typeof origin === "string" && SITE_PATH.test(origin);
}

// Nome da página de origem de um pedido, para mostrar no backoffice. Um valor que não é
// um caminho do site (enviado à mão para a server action) nunca aparece como nome de página.
export function leadOriginLabel(origin: string | null | undefined, courseTitle?: string | null): string {
	if (!origin) return "Sem origem registada";
	if (!isSiteOriginPath(origin)) return UNKNOWN_ORIGIN_LABEL;
	if (origin === "/") return "Página inicial";
	if (origin.startsWith("/courses/") && courseTitle) return `Ficha: ${courseTitle}`;
	const page = ORIGIN_PAGES.find(([prefix]) => origin === prefix || origin.startsWith(`${prefix}/`));
	return page ? page[1] : origin;
}

// ---------- Filtros ----------

export type LeadFilters = {
	// Nome, empresa, e-mail, telefone, programa ou necessidade.
	search?: string | null;
	kind?: LeadKind | null;
	status?: CompanyRequestStatus | null;
	// Só os pedidos em aberto (novos ou em tratamento). Ignorado quando há `status`.
	open?: boolean | null;
	// Id do responsável, ou "none" para os pedidos sem responsável.
	assignee?: string | null;
	// Resultado, ou "none" para os pedidos sem resultado registado.
	outcome?: LeadOutcome | "none" | null;
	// Caminho exacto da página de origem, ou "none" para os pedidos sem origem.
	origin?: string | null;
	courseId?: string | null;
	// Data de recepção (created_at).
	period?: Pick<Period, "from" | "to"> | null;
};

// Condições sobre a tabela com o alias `r`. Valores inválidos são ignorados.
function leadConditions(filters: LeadFilters | undefined): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	if (filters.kind && LEAD_KINDS.includes(filters.kind)) parts.push(sql`r.kind = ${filters.kind}`);
	if (filters.status && isLeadStatus(filters.status)) parts.push(sql`r.status = ${filters.status}`);
	else if (filters.open) parts.push(sql`r.status <> 'closed'`);
	if (filters.assignee === "none") parts.push(sql`r.assigned_to is null`);
	else if (filters.assignee) parts.push(sql`r.assigned_to = ${filters.assignee}`);
	if (filters.outcome === "none") parts.push(sql`r.outcome is null`);
	else if (filters.outcome && LEAD_OUTCOMES.includes(filters.outcome)) parts.push(sql`r.outcome = ${filters.outcome}`);
	if (filters.origin === "none") parts.push(sql`r.origin is null`);
	else if (filters.origin) parts.push(sql`r.origin = ${filters.origin}`);
	if (filters.courseId && isUuid(filters.courseId)) parts.push(sql`r.course_id = ${filters.courseId}::uuid`);
	if (filters.period) parts.push(inPeriod(sql`r.created_at`, filters.period));
	const search = searchCondition(filters.search, [
		sql`r.contact_name`,
		sql`r.company_name`,
		sql`r.email`,
		sql`r.phone`,
		sql`r.programme`,
		sql`r.job_title`,
		sql`r.training_areas`,
	]);
	if (search) parts.push(search);
	return parts;
}

// ---------- Indicadores ----------

export type LeadKpis = {
	// Pedidos recebidos no período.
	received: Metric;
	// Dos recebidos, os que já saíram de "novo".
	handled: Metric;
	closed: Metric;
	won: Metric;
	lost: Metric;
	unqualified: Metric;
	// Taxa de conversão em % = ganhos / fechados (null sem pedidos fechados).
	conversion: Metric;
	firstResponse: {
		// Recebidos no período que já tiveram primeira resposta.
		answered: number;
		// Horas de relógio até à primeira resposta.
		avgHours: Metric;
		medianHours: Metric;
		// Horas de atendimento (Segunda a Sexta, 08:00–17:00).
		avgBusinessHours: Metric;
		medianBusinessHours: Metric;
		// % respondidos dentro do objectivo, sobre os respondidos e os que já passaram o prazo.
		slaShare: Metric;
		withinSla: number;
		slaEligible: number;
		slaLabel: string;
		slaBusinessHours: number;
	};
	// Estado de agora (não depende do período).
	backlog: {
		new: number;
		inProgress: number;
		// Pedidos não fechados e sem responsável.
		unassigned: number;
		// Pedidos "novos" ainda sem primeira resposta e já fora do prazo dela. Uma atribuição
		// conta como primeira resposta sem mudar o estado: esses não entram.
		overdue: number;
		oldestNewAt: string | null;
	};
	byKind: { kind: LeadKind; label: string; value: number; previous: number }[];
	byStatus: { status: CompanyRequestStatus; label: string; value: number }[];
	byOutcome: { outcome: LeadOutcome | "none"; label: string; value: number }[];
};

type ResponsePair = { createdAt: string; firstResponseAt: string | null; current: boolean };

function responseStats(pairs: ResponsePair[], now: Date) {
	const clock: number[] = [];
	const business: number[] = [];
	let within = 0;
	let eligible = 0;
	for (const pair of pairs) {
		if (pair.firstResponseAt) {
			const hours = businessHoursBetween(pair.createdAt, pair.firstResponseAt);
			clock.push(hoursBetween(pair.createdAt, pair.firstResponseAt));
			business.push(hours);
			eligible++;
			if (hours <= FIRST_RESPONSE_SLA_BUSINESS_HOURS) within++;
		} else if (businessHoursBetween(pair.createdAt, now) > FIRST_RESPONSE_SLA_BUSINESS_HOURS) {
			// Sem resposta e já fora do prazo: conta como falha. Dentro do prazo, ainda não conta.
			eligible++;
		}
	}
	const rounded = (value: number | null) => (value === null ? null : round(value, 1));
	return {
		answered: clock.length,
		avgHours: rounded(average(clock)),
		medianHours: rounded(median(clock)),
		avgBusinessHours: rounded(average(business)),
		medianBusinessHours: rounded(median(business)),
		within,
		eligible,
		share: percent(within, eligible),
	};
}

export async function getLeadKpis(period: Period, now: Date = new Date()): Promise<LeadKpis> {
	const current = inPeriod(sql`r.created_at`, period);
	const previous = inPreviousPeriod(sql`r.created_at`, period);
	const compare = hasPrevious(period);

	const [totals, kinds, statuses, outcomes, pairs, openRows] = await Promise.all([
		firstRow<Record<string, number | string | null>>(sql`
			select
				count(*) filter (where ${current})::int as received,
				count(*) filter (where ${previous})::int as "receivedPrev",
				count(*) filter (where ${current} and r.status <> 'new')::int as handled,
				count(*) filter (where ${previous} and r.status <> 'new')::int as "handledPrev",
				count(*) filter (where ${current} and r.status = 'closed')::int as closed,
				count(*) filter (where ${previous} and r.status = 'closed')::int as "closedPrev",
				count(*) filter (where ${current} and r.outcome = 'won')::int as won,
				count(*) filter (where ${previous} and r.outcome = 'won')::int as "wonPrev",
				count(*) filter (where ${current} and r.outcome = 'lost')::int as lost,
				count(*) filter (where ${previous} and r.outcome = 'lost')::int as "lostPrev",
				count(*) filter (where ${current} and r.outcome = 'unqualified')::int as unqualified,
				count(*) filter (where ${previous} and r.outcome = 'unqualified')::int as "unqualifiedPrev",
				count(*) filter (where r.status = 'new')::int as "backlogNew",
				count(*) filter (where r.status = 'in_progress')::int as "backlogInProgress",
				count(*) filter (where r.status <> 'closed' and r.assigned_to is null)::int as unassigned,
				${isoTs(sql`min(r.created_at) filter (where r.status = 'new')`)} as "oldestNewAt"
			from company_requests r`),
		rows<{ kind: LeadKind; value: number; previous: number }>(sql`
			select r.kind,
				count(*) filter (where ${current})::int as value,
				count(*) filter (where ${previous})::int as previous
			from company_requests r
			where ${current} or ${previous}
			group by r.kind`),
		rows<{ status: CompanyRequestStatus; value: number }>(sql`
			select r.status, count(*)::int as value
			from company_requests r
			where ${current}
			group by r.status`),
		rows<{ outcome: LeadOutcome | null; value: number }>(sql`
			select r.outcome, count(*)::int as value
			from company_requests r
			where ${current}
			group by r.outcome`),
		rows<ResponsePair>(sql`
			select
				${isoTs(sql`r.created_at`)} as "createdAt",
				${isoTs(sql`r.first_response_at`)} as "firstResponseAt",
				(${current}) as "current"
			from company_requests r
			where ${current} or ${previous}`),
		// Novos ainda sem primeira resposta (a mesma regra de responseState na lista).
		rows<{ createdAt: string }>(sql`
			select ${isoTs(sql`r.created_at`)} as "createdAt"
			from company_requests r
			where r.status = 'new' and r.first_response_at is null`),
	]);

	const total = (key: string) => toNumber(totals?.[key]);
	const compared = (key: string) => metric(total(key), compare ? total(`${key}Prev`) : null);

	const currentStats = responseStats(
		pairs.filter((pair) => pair.current),
		now
	);
	const previousStats = compare
		? responseStats(
				pairs.filter((pair) => !pair.current),
				now
			)
		: null;

	const closed = total("closed");
	const closedPrev = total("closedPrev");

	return {
		received: compared("received"),
		handled: compared("handled"),
		closed: compared("closed"),
		won: compared("won"),
		lost: compared("lost"),
		unqualified: compared("unqualified"),
		conversion: metric(percent(total("won"), closed), compare ? percent(total("wonPrev"), closedPrev) : null),
		firstResponse: {
			answered: currentStats.answered,
			avgHours: metric(currentStats.avgHours, previousStats?.avgHours ?? null),
			medianHours: metric(currentStats.medianHours, previousStats?.medianHours ?? null),
			avgBusinessHours: metric(currentStats.avgBusinessHours, previousStats?.avgBusinessHours ?? null),
			medianBusinessHours: metric(currentStats.medianBusinessHours, previousStats?.medianBusinessHours ?? null),
			slaShare: metric(currentStats.share, previousStats?.share ?? null),
			withinSla: currentStats.within,
			slaEligible: currentStats.eligible,
			slaLabel: FIRST_RESPONSE_SLA_LABEL,
			slaBusinessHours: FIRST_RESPONSE_SLA_BUSINESS_HOURS,
		},
		backlog: {
			new: total("backlogNew"),
			inProgress: total("backlogInProgress"),
			unassigned: total("unassigned"),
			overdue: openRows.filter(
				(row) => businessHoursBetween(row.createdAt, now) > FIRST_RESPONSE_SLA_BUSINESS_HOURS
			).length,
			oldestNewAt: (totals?.oldestNewAt as string | null) ?? null,
		},
		byKind: LEAD_KINDS.map((kind) => {
			const row = kinds.find((item) => item.kind === kind);
			return { kind, label: leadKindLabels[kind], value: row?.value ?? 0, previous: row?.previous ?? 0 };
		}),
		byStatus: LEAD_STATUSES.map((status) => ({
			status,
			label: companyRequestStatusLabels[status] ?? status,
			value: statuses.find((item) => item.status === status)?.value ?? 0,
		})),
		byOutcome: [
			...LEAD_OUTCOMES.map((outcome) => ({
				outcome,
				label: leadOutcomeLabels[outcome],
				value: outcomes.find((item) => item.outcome === outcome)?.value ?? 0,
			})),
			{
				outcome: "none" as const,
				label: "Sem resultado",
				value: outcomes.find((item) => item.outcome === null)?.value ?? 0,
			},
		],
	};
}

// Contagens para o menu lateral (pedidos por tratar).
export async function getLeadBadgeCounts(): Promise<{ new: number; inProgress: number; unassigned: number }> {
	const row = await firstRow<{ new: number; inProgress: number; unassigned: number }>(sql`
		select
			count(*) filter (where r.status = 'new')::int as "new",
			count(*) filter (where r.status = 'in_progress')::int as "inProgress",
			count(*) filter (where r.assigned_to is null)::int as unassigned
		from company_requests r
		where r.status in ('new', 'in_progress')`);
	return { new: row?.new ?? 0, inProgress: row?.inProgress ?? 0, unassigned: row?.unassigned ?? 0 };
}

// ---------- Evolução por tipo ----------

export type LeadTrendPoint = SeriesPoint<"total" | LeadKind>;

export type LeadTrend = {
	granularity: Period["granularity"];
	// Séries pela ordem de LEAD_KINDS, com o nome a mostrar na legenda.
	series: { key: LeadKind; label: string }[];
	points: LeadTrendPoint[];
};

export async function getLeadTrend(
	period: Period,
	filters: Omit<LeadFilters, "period"> = {},
	now: Date = new Date()
): Promise<LeadTrend> {
	const bucket = luandaBucket(sql`r.created_at`, period.granularity);
	const data = await rows<{ key: string; kind: LeadKind; value: number }>(sql`
		select ${bucket} as key, r.kind, count(*)::int as value
		from company_requests r
		${whereAll([inPeriod(sql`r.created_at`, period), ...leadConditions(filters)])}
		group by 1, 2
		order by 1`);

	const byKey = new Map<string, { key: string } & Partial<Record<"total" | LeadKind, number>>>();
	for (const row of data) {
		const entry = byKey.get(row.key) ?? { key: row.key, total: 0 };
		entry[row.kind] = row.value;
		entry.total = (entry.total ?? 0) + row.value;
		byKey.set(row.key, entry);
	}
	const fields = ["total", ...LEAD_KINDS] as const;
	const firstKey = data[0]?.key ?? null;
	return {
		granularity: period.granularity,
		series: LEAD_KINDS.map((kind) => ({ key: kind, label: leadKindLabels[kind] })),
		points: fillSeries(period, [...byKey.values()], fields, {
			// "Desde o início": começa no primeiro grupo com dados.
			firstDay: firstKey ? (firstKey.length === 7 ? `${firstKey}-01` : firstKey) : null,
			now,
		}),
	};
}

// ---------- Funil ----------

export type LeadFunnelStep = {
	key: "received" | "handled" | "closed" | "won";
	label: string;
	value: number;
	// % em relação ao primeiro passo (null quando não há pedidos).
	share: number | null;
};

// Recebidos -> em tratamento (saíram de "novo") -> fechados -> ganhos.
export async function getLeadFunnel(period: Period): Promise<LeadFunnelStep[]> {
	const row = await firstRow<{ received: number; handled: number; closed: number; won: number }>(sql`
		select
			count(*)::int as received,
			count(*) filter (where r.status <> 'new')::int as handled,
			count(*) filter (where r.status = 'closed')::int as closed,
			count(*) filter (where r.outcome = 'won')::int as won
		from company_requests r
		where ${inPeriod(sql`r.created_at`, period)}`);
	const received = row?.received ?? 0;
	const step = (key: LeadFunnelStep["key"], label: string, value: number): LeadFunnelStep => ({
		key,
		label,
		value,
		share: percent(value, received),
	});
	return [
		step("received", "Recebidos", received),
		step("handled", "Em tratamento ou tratados", row?.handled ?? 0),
		step("closed", "Fechados", row?.closed ?? 0),
		step("won", "Ganhos", row?.won ?? 0),
	];
}

// ---------- Programas e origens mais pedidos ----------

export type LeadProgrammeRow = {
	// Programa do catálogo (course_id); null quando o pedido só traz texto livre.
	courseId: string | null;
	courseSlug: string | null;
	label: string;
	total: number;
	byKind: Record<LeadKind, number>;
	won: number;
	open: number;
};

export async function getLeadTopProgrammes(
	period: Period,
	limit = 8
): Promise<{ rows: LeadProgrammeRow[]; withoutProgramme: number }> {
	const current = inPeriod(sql`r.created_at`, period);
	const kindColumns = sql.join(
		LEAD_KINDS.map((kind) => sql`count(*) filter (where r.kind = ${kind})::int as ${sql.identifier(kind)}`),
		sql`, `
	);
	const [data, rest] = await Promise.all([
		rows<Record<string, string | number | null>>(sql`
			select
				r.course_id as "courseId",
				c.slug as "courseSlug",
				coalesce(c.title->>'pt', btrim(r.programme)) as label,
				count(*)::int as total,
				${kindColumns},
				count(*) filter (where r.outcome = 'won')::int as won,
				count(*) filter (where r.status <> 'closed')::int as "open"
			from company_requests r
			left join courses c on c.id = r.course_id
			where ${current} and (r.course_id is not null or nullif(btrim(r.programme), '') is not null)
			group by r.course_id, c.slug, coalesce(c.title->>'pt', btrim(r.programme))
			order by total desc, label
			limit ${Math.max(1, Math.min(100, limit))}`),
		firstRow<{ value: number }>(sql`
			select count(*)::int as value
			from company_requests r
			where ${current} and r.course_id is null and nullif(btrim(r.programme), '') is null`),
	]);
	return {
		rows: data.map((row) => ({
			courseId: (row.courseId as string | null) ?? null,
			courseSlug: (row.courseSlug as string | null) ?? null,
			label: String(row.label ?? ""),
			total: toNumber(row.total),
			byKind: Object.fromEntries(LEAD_KINDS.map((kind) => [kind, toNumber(row[kind])])) as Record<LeadKind, number>,
			won: toNumber(row.won),
			open: toNumber(row.open),
		})),
		withoutProgramme: rest?.value ?? 0,
	};
}

export type LeadOriginRow = {
	origin: string | null;
	label: string;
	total: number;
	// % dos pedidos do período.
	share: number | null;
	won: number;
};

export async function getLeadTopOrigins(period: Period, limit = 8): Promise<LeadOriginRow[]> {
	const data = await rows<{ origin: string | null; courseTitle: string | null; total: number; won: number; allRows: number }>(sql`
		select
			r.origin,
			max(c.title->>'pt') as "courseTitle",
			count(*)::int as total,
			count(*) filter (where r.outcome = 'won')::int as won,
			(sum(count(*)) over ())::int as "allRows"
		from company_requests r
		left join courses c on r.origin = '/courses/' || c.slug
		where ${inPeriod(sql`r.created_at`, period)}
		group by r.origin
		order by total desc, r.origin nulls last
		limit ${Math.max(1, Math.min(100, limit))}`);
	return data.map((row) => ({
		origin: row.origin,
		label: leadOriginLabel(row.origin, row.courseTitle),
		total: row.total,
		share: percent(row.total, row.allRows),
		won: row.won,
	}));
}

// Origens existentes, para o filtro da listagem (as mais frequentes primeiro).
export async function getLeadOriginOptions(limit = 60): Promise<{ value: string; label: string; total: number }[]> {
	const data = await rows<{ origin: string; courseTitle: string | null; total: number }>(sql`
		select r.origin, max(c.title->>'pt') as "courseTitle", count(*)::int as total
		from company_requests r
		left join courses c on r.origin = '/courses/' || c.slug
		where r.origin is not null
		group by r.origin
		order by total desc, r.origin
		limit ${Math.max(1, Math.min(300, limit))}`);
	return data.map((row) => ({
		value: row.origin,
		label: leadOriginLabel(row.origin, row.courseTitle),
		total: row.total,
	}));
}

// ---------- Dia da semana × hora ----------

export type LeadHeatGrid = {
	// weekday: 1 = Segunda ... 7 = Domingo; hour: 0-23 (hora de Luanda). Só células com pedidos.
	cells: { weekday: number; hour: number; value: number }[];
	max: number;
	total: number;
};

export async function getLeadHeatGrid(period: Period): Promise<LeadHeatGrid> {
	const cells = await rows<{ weekday: number; hour: number; value: number }>(sql`
		select
			${luandaWeekday(sql`r.created_at`)} as weekday,
			${luandaHour(sql`r.created_at`)} as hour,
			count(*)::int as value
		from company_requests r
		where ${inPeriod(sql`r.created_at`, period)}
		group by 1, 2
		order by 1, 2`);
	return {
		cells,
		max: cells.reduce((max, cell) => Math.max(max, cell.value), 0),
		total: cells.reduce((sum, cell) => sum + cell.value, 0),
	};
}

// ---------- Carga por responsável ----------

export type LeadWorkloadRow = {
	// null = pedidos sem responsável.
	userId: string | null;
	name: string;
	role: string | null;
	// Estado de agora.
	open: number;
	new: number;
	inProgress: number;
	// No período: atribuídos (por data de recepção) e fechados (por data de fecho).
	received: number;
	closed: number;
	won: number;
	// Horas de relógio até à primeira resposta, nos pedidos recebidos no período.
	avgFirstResponseHours: number | null;
};

// Uma linha por responsável (incluindo quem pode tratar pedidos e não tem nenhum)
// e uma linha final para os pedidos sem responsável.
export async function getLeadWorkload(period: Period): Promise<LeadWorkloadRow[]> {
	const received = inPeriod(sql`r.created_at`, period);
	const closedIn = andAll([sql`r.status = 'closed'`, inPeriod(sql`r.closed_at`, period)]);
	const [data, staff] = await Promise.all([
		rows<Omit<LeadWorkloadRow, "name" | "role"> & { name: string | null; role: string | null }>(sql`
			select
				r.assigned_to as "userId",
				u.name,
				u.role,
				count(*) filter (where r.status <> 'closed')::int as "open",
				count(*) filter (where r.status = 'new')::int as "new",
				count(*) filter (where r.status = 'in_progress')::int as "inProgress",
				count(*) filter (where ${received})::int as received,
				count(*) filter (where ${closedIn})::int as closed,
				count(*) filter (where ${closedIn} and r.outcome = 'won')::int as won,
				(avg(extract(epoch from (r.first_response_at - r.created_at)) / 3600.0)
					filter (where ${received} and r.first_response_at is not null))::float8 as "avgFirstResponseHours"
			from company_requests r
			left join "user" u on u.id = r.assigned_to
			group by r.assigned_to, u.name, u.role`),
		getAssignableStaff(),
	]);

	const byUser = new Map(data.map((row) => [row.userId, row]));
	const empty = { open: 0, new: 0, inProgress: 0, received: 0, closed: 0, won: 0, avgFirstResponseHours: null };
	const result: LeadWorkloadRow[] = [];
	const seen = new Set<string>();
	const push = (userId: string, name: string, role: string | null) => {
		if (seen.has(userId)) return;
		seen.add(userId);
		const row = byUser.get(userId);
		result.push({
			...empty,
			...row,
			userId,
			name,
			role,
			avgFirstResponseHours:
				row?.avgFirstResponseHours === null || row?.avgFirstResponseHours === undefined
					? null
					: round(row.avgFirstResponseHours, 1),
		});
	};
	for (const person of staff) push(person.id, person.name, person.role);
	// Responsáveis que entretanto mudaram de perfil continuam a aparecer.
	for (const row of data) {
		if (row.userId) push(row.userId, row.name ?? "Conta removida", row.role);
	}
	result.sort((a, b) => b.open - a.open || b.closed - a.closed || a.name.localeCompare(b.name, "pt"));

	const unassigned = byUser.get(null);
	if (unassigned) {
		result.push({
			...empty,
			...unassigned,
			userId: null,
			name: "Sem responsável",
			role: null,
			avgFirstResponseHours:
				unassigned.avgFirstResponseHours === null ? null : round(unassigned.avgFirstResponseHours, 1),
		});
	}
	return result;
}

export type AssignableUser = { id: string; name: string; email: string; role: string };

// Quem pode ser responsável por um pedido: contas activas com a permissão leads.manage.
export async function getAssignableStaff(now: Date = new Date()): Promise<AssignableUser[]> {
	return rows<AssignableUser>(sql`
		select u.id, u.name, u.email, u.role
		from "user" u
		where u.role = any(${textList(rolesWith("leads.manage"))})
			and not (coalesce(u.banned, false) and (u.ban_expires is null or u.ban_expires > ${tsParam(now)}))
		order by ${sortTextSql(sql`u.name`)}, u.email`);
}

// ---------- Listagem ----------

export type LeadSortKey =
	| "created"
	| "updated"
	| "contact"
	| "company"
	| "kind"
	| "status"
	| "assignee"
	| "programme"
	| "firstResponse";

export type LeadListRow = {
	id: string;
	kind: LeadKind;
	kindLabel: string;
	status: CompanyRequestStatus;
	statusLabel: string;
	outcome: LeadOutcome | null;
	// Motivo do resultado: as acções rápidas da lista e do quadro precisam dele para não
	// o apagar quando se altera só o resultado.
	outcomeReason: string | null;
	programme: string | null;
	courseId: string | null;
	courseSlug: string | null;
	courseTitle: string | null;
	origin: string | null;
	originLabel: string;
	// Empresa indicada no pedido (null quando o formulário não a pediu).
	company: string | null;
	contactName: string;
	jobTitle: string | null;
	email: string;
	phone: string | null;
	// Formandos: intervalo escolhido ("11 a 30"), número exacto ou null.
	participants: string | null;
	assignee: { id: string; name: string } | null;
	handledByName: string | null;
	hasNotes: boolean;
	createdAt: string;
	updatedAt: string;
	firstResponseAt: string | null;
	closedAt: string | null;
};

type LeadRawRow = Omit<LeadListRow, "kindLabel" | "statusLabel" | "originLabel" | "company" | "participants" | "assignee"> & {
	companyName: string;
	participants: number | null;
	message: string | null;
	assigneeId: string | null;
	assigneeName: string | null;
	originCourseTitle: string | null;
};

const leadSelect = sql`
	r.id, r.kind, r.status, r.outcome, r.outcome_reason as "outcomeReason", r.programme,
	r.course_id as "courseId", c.slug as "courseSlug", c.title->>'pt' as "courseTitle",
	r.origin, oc.title->>'pt' as "originCourseTitle",
	r.company_name as "companyName", r.contact_name as "contactName", r.job_title as "jobTitle",
	r.email, r.phone, r.participants, r.message,
	r.assigned_to as "assigneeId", a.name as "assigneeName", h.name as "handledByName",
	(nullif(btrim(r.internal_notes), '') is not null) as "hasNotes",
	${isoTs(sql`r.created_at`)} as "createdAt",
	${isoTs(sql`r.updated_at`)} as "updatedAt",
	${isoTs(sql`r.first_response_at`)} as "firstResponseAt",
	${isoTs(sql`r.closed_at`)} as "closedAt"`;

const leadJoins = sql`
	left join courses c on c.id = r.course_id
	left join courses oc on r.origin = '/courses/' || oc.slug
	left join "user" a on a.id = r.assigned_to
	left join "user" h on h.id = r.handled_by`;

function toLeadRow(row: LeadRawRow): LeadListRow {
	const { companyName, message, assigneeId, assigneeName, originCourseTitle, participants, ...rest } = row;
	return {
		...rest,
		kindLabel: leadKindLabels[row.kind] ?? row.kind,
		statusLabel: companyRequestStatusLabels[row.status] ?? row.status,
		originLabel: leadOriginLabel(row.origin, originCourseTitle),
		company: leadCompany(companyName),
		participants: formatLeadParticipants({ participants, message }),
		assignee: assigneeId ? { id: assigneeId, name: assigneeName ?? "Conta removida" } : null,
	};
}

// Horas úteis entre dois instantes, em SQL, com a regra de businessHoursBetween
// (Segunda a Sexta, 08:00–17:00 de Luanda; feriados não contam): soma, dia a dia, a parte
// do intervalo que cai dentro do horário. 0 quando `to` não é posterior a `from`.
function businessHoursSql(from: SQL, to: SQL): SQL {
	const a = luandaTs(from);
	const b = luandaTs(to);
	const open = sql.raw(String(BUSINESS_DAY_START_HOUR));
	const close = sql.raw(String(BUSINESS_DAY_END_HOUR));
	return sql`(
		select coalesce(sum(greatest(0, extract(epoch from (
			least(${b}, d + make_interval(hours => ${close}))
			- greatest(${a}, d + make_interval(hours => ${open}))
		)))), 0) / 3600.0
		from generate_series(date_trunc('day', ${a}), date_trunc('day', ${b}), interval '1 day') as d
		where extract(isodow from d) < 6
	)`;
}

const leadSortColumns: Record<LeadSortKey, SQL> = {
	created: sql`r.created_at`,
	updated: sql`r.updated_at`,
	contact: sql`${sortTextSql(sql`r.contact_name`)}`,
	company: sql`${sortTextSql(sql`r.company_name`)}`,
	kind: sql`r.kind`,
	status: sql`r.status`,
	assignee: sql`${sortTextSql(sql`a.name`)}`,
	programme: sql`${sortTextSql(sql`coalesce(c.title->>'pt', r.programme)`)}`,
	// Pela duração que a coluna mostra (horas úteis até à primeira resposta), não pela data
	// da resposta. Os pedidos ainda sem resposta ficam no fim (nulls last em orderBy).
	firstResponse: sql`case when r.first_response_at is null then null else ${businessHoursSql(
		sql`r.created_at`,
		sql`r.first_response_at`
	)} end`,
};

export async function listLeads(
	filters: LeadFilters = {},
	sort: Sort<LeadSortKey> = {},
	page: PageArgs = {}
): Promise<Paged<LeadListRow>> {
	const window = pageWindow(page);
	const where = whereAll(leadConditions(filters));
	const [data, count] = await Promise.all([
		rows<LeadRawRow>(sql`
			select ${leadSelect}
			from company_requests r
			${leadJoins}
			${where}
			${orderBy(sort, leadSortColumns, { by: "created", direction: "desc" }, sql`r.created_at desc, r.id`)}
			limit ${window.pageSize} offset ${window.offset}`),
		firstRow<{ total: number }>(sql`select count(*)::int as total from company_requests r ${where}`),
	]);
	return paged(data.map(toLeadRow), count?.total ?? 0, window);
}

// Vizinhos de um pedido na listagem (mesmos filtros e a mesma ordenação), para a
// navegação "anterior / seguinte" da página do pedido. null quando o pedido não
// está no resultado dos filtros (ou o id é inválido).
export type LeadNeighbours = {
	previousId: string | null;
	nextId: string | null;
	// Posição do pedido no resultado (a começar em 1) e total de pedidos do resultado.
	position: number;
	total: number;
};

export async function getLeadNeighbours(
	id: string,
	filters: LeadFilters = {},
	sort: Sort<LeadSortKey> = {}
): Promise<LeadNeighbours | null> {
	if (!isUuid(id)) return null;
	return firstRow<LeadNeighbours>(sql`
		select "previousId", "nextId", position, total
		from (
			select r.id,
				lag(r.id) over w as "previousId",
				lead(r.id) over w as "nextId",
				(row_number() over w)::int as position,
				(count(*) over ())::int as total
			from company_requests r
			${leadJoins}
			${whereAll(leadConditions(filters))}
			window w as (${orderBy(sort, leadSortColumns, { by: "created", direction: "desc" }, sql`r.created_at desc, r.id`)})
		) ranked
		where id = ${id}::uuid`);
}

// Quadro por estado: os pedidos mais recentes de cada coluna e o total de cada uma.
export type LeadBoardColumn = {
	status: CompanyRequestStatus;
	label: string;
	total: number;
	rows: LeadListRow[];
};

export async function getLeadBoard(
	filters: Omit<LeadFilters, "status"> = {},
	perColumn = 30
): Promise<LeadBoardColumn[]> {
	const where = whereAll(leadConditions(filters));
	const size = Math.max(1, Math.min(100, perColumn));
	const [data, counts] = await Promise.all([
		// "Novo": os mais antigos primeiro (são os que esperam há mais tempo); o resto, os mais recentes.
		rows<LeadRawRow & { rn: number }>(sql`
			select * from (
				select ${leadSelect},
					row_number() over (
						partition by r.status
						order by
							case when r.status = 'new' then r.created_at end asc,
							case when r.status <> 'new' then r.updated_at end desc,
							r.id
					)::int as rn
				from company_requests r
				${leadJoins}
				${where}
			) ranked
			where rn <= ${size}
			order by rn`),
		rows<{ status: CompanyRequestStatus; total: number }>(sql`
			select r.status, count(*)::int as total from company_requests r ${where} group by r.status`),
	]);
	return LEAD_STATUSES.map((status) => ({
		status,
		label: companyRequestStatusLabels[status] ?? status,
		total: counts.find((row) => row.status === status)?.total ?? 0,
		// `rn` é só a posição dentro da coluna: não segue para o resultado.
		rows: data
			.filter((row) => row.status === status)
			.map((row) => {
				const lead: LeadRawRow & { rn?: number } = { ...row };
				delete lead.rn;
				return toLeadRow(lead);
			}),
	}));
}

// Linhas completas para a exportação em Excel (mesmos filtros da listagem).
export type LeadExportRow = LeadListRow & {
	sector: string | null;
	modality: string;
	trainingAreas: string;
	message: string | null;
	internalNotes: string | null;
	outcomeReason: string | null;
};

export async function getLeadsForExport(
	filters: LeadFilters = {},
	sort: Sort<LeadSortKey> = {},
	limit = 5000
): Promise<LeadExportRow[]> {
	type Raw = LeadRawRow & Pick<LeadExportRow, "sector" | "modality" | "trainingAreas" | "internalNotes" | "outcomeReason">;
	const data = await rows<Raw>(sql`
		select ${leadSelect},
			r.sector, r.modality, r.training_areas as "trainingAreas",
			r.internal_notes as "internalNotes"
		from company_requests r
		${leadJoins}
		${whereAll(leadConditions(filters))}
		${orderBy(sort, leadSortColumns, { by: "created", direction: "desc" }, sql`r.created_at desc, r.id`)}
		limit ${Math.max(1, Math.min(20000, limit))}`);
	return data.map((row) => {
		// O motivo do resultado já vem nas colunas comuns (leadSelect).
		const { sector, modality, trainingAreas, internalNotes, ...raw } = row;
		return {
			...toLeadRow(raw),
			sector,
			modality,
			trainingAreas,
			message: row.message,
			internalNotes,
		};
	});
}

// ---------- Detalhe ----------

// Dados que o formulário do site guarda como linhas da mensagem.
export type LeadMessageParts = {
	// Texto livre escrito por quem fez o pedido.
	text: string | null;
	profile: string | null;
	contactPeriod: string | null;
	payer: string | null;
	headcount: string | null;
	whatsapp: string | null;
};

const MESSAGE_LINES: [prefix: string, key: Exclude<keyof LeadMessageParts, "text">][] = [
	["Contacto em nome de: ", "profile"],
	["Melhor período para o contacto: ", "contactPeriod"],
	["Quem paga a formação: ", "payer"],
	["Formandos: ", "headcount"],
	["WhatsApp: ", "whatsapp"],
];

export function parseLeadMessage(message: string | null | undefined): LeadMessageParts {
	const parts: LeadMessageParts = {
		text: null,
		profile: null,
		contactPeriod: null,
		payer: null,
		headcount: null,
		whatsapp: null,
	};
	if (!message) return parts;
	const free: string[] = [];
	for (const line of message.split("\n")) {
		const known = MESSAGE_LINES.find(([prefix]) => line.startsWith(prefix));
		if (known && parts[known[1]] === null) parts[known[1]] = line.slice(known[0].length).trim() || null;
		else free.push(line);
	}
	parts.text = free.join("\n").trim() || null;
	return parts;
}

export type LeadEvent = {
	id: string;
	type: RequestEventType;
	// status: { from, to } · assigned: { from, to, fromName, toName } ·
	// note: { text, field? } · outcome: { outcome, reason, previous?, reopened? }
	// (o que as acções de app/actions/admin/company-requests.ts escrevem).
	data: Record<string, unknown>;
	actorId: string | null;
	actorName: string | null;
	createdAt: string;
};

export type LeadRelatedRow = {
	id: string;
	kind: LeadKind;
	kindLabel: string;
	status: CompanyRequestStatus;
	statusLabel: string;
	outcome: LeadOutcome | null;
	programme: string | null;
	createdAt: string;
};

export type LeadEmailRow = {
	id: string;
	template: string;
	to: string;
	status: string;
	attempts: number;
	lastError: string | null;
	createdAt: string;
	sentAt: string | null;
};

export type LeadDetail = LeadListRow & {
	// Nome da empresa tal como foi guardado (inclui "Não indicada").
	companyName: string;
	sector: string | null;
	modality: string;
	trainingAreas: string;
	message: string | null;
	messageParts: LeadMessageParts;
	privacyConsent: boolean;
	internalNotes: string | null;
	outcomeReason: string | null;
	handledBy: { id: string; name: string } | null;
	// Cronologia, do mais recente para o mais antigo.
	events: LeadEvent[];
	// Outros pedidos feitos com o mesmo e-mail, do mais recente para o mais antigo.
	related: LeadRelatedRow[];
	// E-mails automáticos ligados ao pedido (aviso interno e confirmação).
	emails: LeadEmailRow[];
	// Conta do site com o mesmo e-mail, se existir.
	account: { id: string; name: string; role: string } | null;
};

export async function getLead(id: string): Promise<LeadDetail | null> {
	if (!isUuid(id)) return null;
	type Raw = LeadRawRow &
		Pick<LeadDetail, "sector" | "modality" | "trainingAreas" | "privacyConsent" | "internalNotes" | "outcomeReason"> & {
			handledById: string | null;
		};
	const row = await firstRow<Raw>(sql`
		select ${leadSelect},
			r.sector, r.modality, r.training_areas as "trainingAreas",
			r.privacy_consent as "privacyConsent", r.internal_notes as "internalNotes",
			r.handled_by as "handledById"
		from company_requests r
		${leadJoins}
		where r.id = ${id}::uuid`);
	if (!row) return null;

	const [events, related, emails, account] = await Promise.all([
		rows<LeadEvent>(sql`
			select e.id, e.type, e.data, e.actor_id as "actorId",
				coalesce(u.name, e.actor_name) as "actorName",
				${isoTs(sql`e.created_at`)} as "createdAt"
			from request_events e
			left join "user" u on u.id = e.actor_id
			where e.request_id = ${id}::uuid
			order by e.created_at desc, e.id`),
		rows<Omit<LeadRelatedRow, "kindLabel" | "statusLabel">>(sql`
			select r.id, r.kind, r.status, r.outcome, r.programme, ${isoTs(sql`r.created_at`)} as "createdAt"
			from company_requests r
			where r.email = ${row.email} and r.id <> ${id}::uuid
			order by r.created_at desc
			limit 50`),
		rows<LeadEmailRow>(sql`
			select j.id, j.template, j."to", j.status, j.attempts, j.last_error as "lastError",
				${isoTs(sql`j.created_at`)} as "createdAt", ${isoTs(sql`j.sent_at`)} as "sentAt"
			from email_jobs j
			where j.dedupe_key in (${`company_request_notification:${id}`}, ${`company_request_received:${id}`})
			order by j.created_at`),
		firstRow<{ id: string; name: string; role: string }>(sql`
			select u.id, u.name, u.role from "user" u where lower(u.email) = ${row.email.toLowerCase()} limit 1`),
	]);

	const { sector, modality, trainingAreas, privacyConsent, internalNotes, handledById, ...raw } = row;
	return {
		...toLeadRow(raw),
		companyName: row.companyName,
		sector,
		modality,
		trainingAreas,
		message: row.message,
		messageParts: parseLeadMessage(row.message),
		privacyConsent,
		internalNotes,
		handledBy: handledById ? { id: handledById, name: row.handledByName ?? "Conta removida" } : null,
		events,
		related: related.map((item) => ({
			...item,
			kindLabel: leadKindLabels[item.kind] ?? item.kind,
			statusLabel: companyRequestStatusLabels[item.status] ?? item.status,
		})),
		emails,
		account,
	};
}

// Pedidos "novos" há mais tempo à espera, para o painel.
export async function getOpenLeads(limit = 8): Promise<LeadListRow[]> {
	const result = await listLeads({ status: "new" }, { by: "created", direction: "asc" }, { page: 1, pageSize: limit });
	return result.rows;
}
