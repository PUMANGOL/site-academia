// Consultas próprias do ecrã de relatórios (/backoffice/relatorios) que as outras
// camadas não têm: motivos dos resultados, cumprimento do prazo de primeira resposta
// e conclusão das inscrições por programa. Só para o servidor.
//
// Mesma regra dos pedidos (leads.ts): o que depende do período descreve os pedidos
// RECEBIDOS nele (created_at); as inscrições contam pela data de inscrição.
// Importar directamente deste ficheiro (o índice da camada não o reexporta).

import { sql } from "drizzle-orm";
import type { EnrollmentStatus } from "@/db/schema/orders";
import type { LeadOutcome } from "@/db/schema/types";
import {
	BUSINESS_HOURS_PER_DAY,
	FIRST_RESPONSE_SLA_BUSINESS_HOURS,
	FIRST_RESPONSE_SLA_LABEL,
	bucketKey,
	businessHoursBetween,
	type Granularity,
	type Period,
} from "@/lib/backoffice-period";
import { LEAD_OUTCOMES, leadOutcomeLabels } from "@/lib/leads";
import { enrollmentStatusLabels } from "@/lib/reports";
import {
	fillSeries,
	hasPrevious,
	inPeriod,
	inPreviousPeriod,
	isoTs,
	median,
	metric,
	percent,
	round,
	rows,
	whereAll,
	type Metric,
	type SeriesPoint,
} from "./shared";

// ---------- Resultados e motivos ----------

export type OutcomeReason = {
	// Texto do motivo, como foi escrito (a variante mais frequente quando só muda a caixa).
	reason: string;
	value: number;
	// Pedido mais recente com este motivo (data de recepção).
	lastAt: string;
};

export type OutcomeWithReasons = {
	outcome: LeadOutcome;
	label: string;
	value: number;
	// O mesmo resultado nos pedidos do período anterior (null sem comparação).
	previous: number | null;
	withReason: number;
	reasons: OutcomeReason[];
	// Motivos diferentes que ficaram de fora da lista (limite por resultado).
	otherReasons: number;
};

export type LeadOutcomeReasons = {
	outcomes: OutcomeWithReasons[];
	// Pedidos do período com resultado registado.
	total: number;
	// Pedidos do período já fechados mas sem resultado registado.
	closedWithoutOutcome: number;
	// Pedidos do período ainda em aberto (sem resultado, por natureza).
	open: number;
};

// Resultado comercial dos pedidos recebidos no período e os motivos registados com ele.
// Os motivos são texto livre: agrupam-se pelo texto sem espaços nas pontas nem caixa.
export async function getLeadOutcomeReasons(period: Period, limitPerOutcome = 5): Promise<LeadOutcomeReasons> {
	const current = inPeriod(sql`r.created_at`, period);
	const previous = inPreviousPeriod(sql`r.created_at`, period);
	const compare = hasPrevious(period);
	const limit = Math.min(Math.max(Math.trunc(limitPerOutcome) || 5, 1), 20);

	const [counts, reasons] = await Promise.all([
		rows<{ outcome: LeadOutcome | null; status: string; value: number; previous: number; withReason: number }>(sql`
			select r.outcome, r.status::text as status,
				count(*) filter (where ${current})::int as value,
				count(*) filter (where ${previous})::int as previous,
				count(*) filter (where ${current} and nullif(btrim(r.outcome_reason), '') is not null)::int as "withReason"
			from company_requests r
			where ${current} or ${previous}
			group by 1, 2`),
		rows<{ outcome: LeadOutcome; reason: string; value: number; lastAt: string }>(sql`
			select r.outcome,
				mode() within group (order by btrim(r.outcome_reason)) as reason,
				count(*)::int as value,
				${isoTs(sql`max(r.created_at)`)} as "lastAt"
			from company_requests r
			${whereAll([current, sql`r.outcome is not null`, sql`nullif(btrim(r.outcome_reason), '') is not null`])}
			group by r.outcome, lower(btrim(r.outcome_reason))
			order by r.outcome, value desc, reason`),
	]);

	const outcomes = LEAD_OUTCOMES.map((outcome): OutcomeWithReasons => {
		const mine = counts.filter((row) => row.outcome === outcome);
		const all = reasons.filter((row) => row.outcome === outcome);
		return {
			outcome,
			label: leadOutcomeLabels[outcome],
			value: mine.reduce((sum, row) => sum + row.value, 0),
			previous: compare ? mine.reduce((sum, row) => sum + row.previous, 0) : null,
			withReason: mine.reduce((sum, row) => sum + row.withReason, 0),
			reasons: all.slice(0, limit).map((row) => ({ reason: row.reason, value: row.value, lastAt: row.lastAt })),
			otherReasons: Math.max(0, all.length - limit),
		};
	});
	const without = counts.filter((row) => row.outcome === null);

	return {
		outcomes,
		total: outcomes.reduce((sum, row) => sum + row.value, 0),
		closedWithoutOutcome: without.filter((row) => row.status === "closed").reduce((sum, row) => sum + row.value, 0),
		open: without.filter((row) => row.status !== "closed").reduce((sum, row) => sum + row.value, 0),
	};
}

// ---------- Prazo de primeira resposta ----------

// Cada pedido do período cai numa de quatro situações face ao prazo (2 dias úteis):
// respondido dentro, respondido fora, sem resposta e já fora, sem resposta e ainda dentro.
// O cumprimento conta os três primeiros (o último ainda não se pode avaliar), como em getLeadKpis.
export type SlaFields = "within" | "late" | "overdue" | "waiting";

export type SlaTotals = Record<SlaFields, number> & {
	received: number;
	answered: number;
	eligible: number;
	// % dentro do prazo sobre os avaliáveis; null sem nenhum avaliável.
	share: number | null;
	medianBusinessHours: number | null;
};

export type SlaAssigneeRow = SlaTotals & {
	// null = pedidos sem responsável.
	userId: string | null;
	name: string;
};

export type ResponseTimeBand = { key: string; label: string; value: number };

export type FirstResponseCompliance = {
	granularity: Granularity;
	points: SeriesPoint<SlaFields>[];
	totals: SlaTotals;
	// Pelo responsável actual de cada pedido.
	byAssignee: SlaAssigneeRow[];
	// Pedidos respondidos, por tempo até à primeira resposta (horas úteis), mais os sem resposta.
	bands: ResponseTimeBand[];
	slaLabel: string;
	slaBusinessHours: number;
};

// Faixas em horas úteis (um dia útil = 9 h, das 08:00 às 17:00). Os rótulos dizem a
// duração e não um momento do calendário: "até ao fim do dia útil seguinte" só valeria
// para pedidos chegados fora do horário (um pedido de Segunda às 10:00 respondido Terça
// às 15:00 leva 14 h úteis e cai na faixa de 2 dias).
const BANDS: { key: string; label: string; max: number }[] = [
	{ key: "1h", label: "Até 1 hora útil", max: 1 },
	{ key: "4h", label: "Entre 1 e 4 horas úteis", max: 4 },
	{ key: "1d", label: `Entre 4 horas e 1 dia útil (${BUSINESS_HOURS_PER_DAY} h)`, max: BUSINESS_HOURS_PER_DAY },
	{ key: "2d", label: `Entre 1 e ${FIRST_RESPONSE_SLA_LABEL} (no prazo)`, max: FIRST_RESPONSE_SLA_BUSINESS_HOURS },
	{ key: "late", label: `Mais de ${FIRST_RESPONSE_SLA_LABEL} (fora do prazo)`, max: Number.POSITIVE_INFINITY },
];

function emptyTotals(): SlaTotals {
	return {
		within: 0,
		late: 0,
		overdue: 0,
		waiting: 0,
		received: 0,
		answered: 0,
		eligible: 0,
		share: null,
		medianBusinessHours: null,
	};
}

function closeTotals(totals: SlaTotals, hours: number[]): SlaTotals {
	const eligible = totals.within + totals.late + totals.overdue;
	const middle = median(hours);
	return {
		...totals,
		eligible,
		share: percent(totals.within, eligible),
		medianBusinessHours: middle === null ? null : round(middle, 1),
	};
}

export async function getFirstResponseCompliance(
	period: Period,
	now: Date = new Date()
): Promise<FirstResponseCompliance> {
	const data = await rows<{
		createdAt: string;
		firstResponseAt: string | null;
		assignedTo: string | null;
		name: string | null;
	}>(sql`
		select ${isoTs(sql`r.created_at`)} as "createdAt",
			${isoTs(sql`r.first_response_at`)} as "firstResponseAt",
			r.assigned_to as "assignedTo",
			u.name
		from company_requests r
		left join "user" u on u.id = r.assigned_to
		${whereAll([inPeriod(sql`r.created_at`, period)])}
		order by r.created_at`);

	const byBucket = new Map<string, { key: string } & Record<SlaFields, number>>();
	const totals = emptyTotals();
	const allHours: number[] = [];
	const people = new Map<string | null, { totals: SlaTotals; hours: number[]; name: string }>();
	const bands = BANDS.map((band) => ({ key: band.key, label: band.label, value: 0 }));
	let unanswered = 0;

	for (const row of data) {
		let field: SlaFields;
		let hours: number | null = null;
		if (row.firstResponseAt) {
			hours = businessHoursBetween(row.createdAt, row.firstResponseAt);
			field = hours <= FIRST_RESPONSE_SLA_BUSINESS_HOURS ? "within" : "late";
			const band = BANDS.findIndex((item) => hours! <= item.max);
			bands[band === -1 ? BANDS.length - 1 : band].value++;
		} else {
			unanswered++;
			field = businessHoursBetween(row.createdAt, now) > FIRST_RESPONSE_SLA_BUSINESS_HOURS ? "overdue" : "waiting";
		}

		const key = bucketKey(row.createdAt, period.granularity);
		const bucket = byBucket.get(key) ?? { key, within: 0, late: 0, overdue: 0, waiting: 0 };
		bucket[field]++;
		byBucket.set(key, bucket);

		const person = people.get(row.assignedTo) ?? {
			totals: emptyTotals(),
			hours: [],
			name: row.assignedTo ? (row.name ?? "Conta removida") : "Sem responsável",
		};
		for (const target of [totals, person.totals]) {
			target[field]++;
			target.received++;
			if (hours !== null) target.answered++;
		}
		if (hours !== null) {
			allHours.push(hours);
			person.hours.push(hours);
		}
		people.set(row.assignedTo, person);
	}

	const firstKey = data.length ? bucketKey(data[0].createdAt, period.granularity) : null;
	const byAssignee = [...people.entries()]
		.map(([userId, person]) => ({ userId, name: person.name, ...closeTotals(person.totals, person.hours) }))
		.sort((a, b) => {
			// "Sem responsável" fica no fim; os outros por número de pedidos recebidos.
			if (a.userId === null) return 1;
			if (b.userId === null) return -1;
			return b.received - a.received || a.name.localeCompare(b.name, "pt");
		});

	return {
		granularity: period.granularity,
		points: fillSeries(period, [...byBucket.values()], ["within", "late", "overdue", "waiting"] as const, {
			firstDay: firstKey ? (firstKey.length === 7 ? `${firstKey}-01` : firstKey) : null,
			now,
		}),
		totals: closeTotals(totals, allHours),
		byAssignee,
		bands: [...bands, { key: "none", label: "Ainda sem resposta", value: unanswered }],
		slaLabel: FIRST_RESPONSE_SLA_LABEL,
		slaBusinessHours: FIRST_RESPONSE_SLA_BUSINESS_HOURS,
	};
}

// ---------- Conclusão das inscrições ----------

export type CompletionCourseRow = {
	courseId: string;
	slug: string;
	title: string;
	startDate: string | null;
	endDate: string | null;
	// Inscrições feitas no período, por estado.
	enrolled: number;
	completed: number;
	inProgress: number;
	notStarted: number;
	// % concluídas sobre as inscrições do período.
	rate: number | null;
	avgProgress: number | null;
};

export type EnrolmentCompletion = {
	// Inscrições feitas no período.
	enrolled: Metric;
	completed: Metric;
	// % concluídas (comparação em pontos percentuais).
	rate: Metric;
	avgProgress: number | null;
	byStatus: { status: EnrollmentStatus; label: string; value: number }[];
	courses: CompletionCourseRow[];
	// Programas com inscrições no período que ficaram fora da lista.
	otherCourses: number;
};

const ENROLMENT_STATUSES: EnrollmentStatus[] = ["not_started", "in_progress", "completed"];

// Estado das inscrições feitas no período (e no período anterior) e, por programa,
// quantas já foram concluídas. Os programas com mais inscrições primeiro.
export async function getEnrolmentCompletion(period: Period, limit = 8): Promise<EnrolmentCompletion> {
	const current = inPeriod(sql`e.created_at`, period);
	const previous = inPreviousPeriod(sql`e.created_at`, period);
	const compare = hasPrevious(period);
	const size = Math.min(Math.max(Math.trunc(limit) || 8, 1), 50);

	const [statuses, courses] = await Promise.all([
		rows<{ status: EnrollmentStatus; value: number; previous: number; progress: number | null }>(sql`
			select e.status::text as status,
				count(*) filter (where ${current})::int as value,
				count(*) filter (where ${previous})::int as previous,
				(sum(e.progress) filter (where ${current}))::float8 as progress
			from enrollments e
			where ${current} or ${previous}
			group by 1`),
		rows<Omit<CompletionCourseRow, "rate" | "avgProgress"> & { avgProgress: number | null }>(sql`
			select c.id as "courseId", c.slug, c.title->>'pt' as title,
				c.start_date::text as "startDate", c.end_date::text as "endDate",
				count(*)::int as enrolled,
				count(*) filter (where e.status = 'completed')::int as completed,
				count(*) filter (where e.status = 'in_progress')::int as "inProgress",
				count(*) filter (where e.status = 'not_started')::int as "notStarted",
				avg(e.progress)::float8 as "avgProgress"
			from enrollments e
			join courses c on c.id = e.course_id
			${whereAll([current])}
			group by c.id
			order by enrolled desc, completed desc, c.title->>'pt'`),
	]);

	const sum = (key: "value" | "previous", status?: EnrollmentStatus) =>
		statuses.filter((row) => !status || row.status === status).reduce((total, row) => total + row[key], 0);
	const enrolled = sum("value");
	const completed = sum("value", "completed");
	const enrolledPrev = compare ? sum("previous") : null;
	const completedPrev = compare ? sum("previous", "completed") : null;
	const progress = statuses.reduce((total, row) => total + (row.progress ?? 0), 0);

	return {
		enrolled: metric(enrolled, enrolledPrev),
		completed: metric(completed, completedPrev),
		rate: metric(
			percent(completed, enrolled),
			enrolledPrev === null || completedPrev === null ? null : percent(completedPrev, enrolledPrev)
		),
		avgProgress: enrolled ? round(progress / enrolled, 0) : null,
		byStatus: ENROLMENT_STATUSES.map((status) => ({
			status,
			label: enrollmentStatusLabels[status] ?? status,
			value: statuses.find((row) => row.status === status)?.value ?? 0,
		})),
		courses: courses.slice(0, size).map((row) => ({
			...row,
			rate: percent(row.completed, row.enrolled),
			avgProgress: row.avgProgress === null ? null : round(row.avgProgress, 0),
		})),
		otherCourses: Math.max(0, courses.length - size),
	};
}
