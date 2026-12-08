// Composição das consultas por secção do painel (/backoffice). Cada secção é
// pedida só quando o perfil a pode ver; dentro de cada uma as consultas correm
// em paralelo. Só para o servidor.

import { sql } from "drizzle-orm";
import { addDays, luandaDay, type Period } from "@/lib/backoffice-period";
import { getLatestAudit, type AuditRow } from "./audit";
import {
	getLatestPosts,
	getPagesState,
	getPostKpis,
	type PageStateRow,
	type PostKpis,
	type PostListRow,
} from "./content";
import {
	getCourseKpis,
	getUpcomingEditions,
	listCourses,
	type CourseKpis,
	type CourseListRow,
	type CourseScope,
} from "./courses";
import { getEmailQueueKpis, type EmailQueueKpis } from "./emails";
import {
	getEnrolmentKpis,
	getEnrolmentTopCourses,
	getEnrolmentTrend,
	getLatestEnrolments,
	type EnrolmentCourseRow,
	type EnrolmentKpis,
	type EnrolmentListRow,
	type EnrolmentTrend,
} from "./enrolments";
import {
	getLeadFunnel,
	getLeadKpis,
	getLeadTopOrigins,
	getLeadTopProgrammes,
	getLeadTrend,
	getOpenLeads,
	type LeadFunnelStep,
	type LeadKpis,
	type LeadListRow,
	type LeadOriginRow,
	type LeadProgrammeRow,
	type LeadTrend,
} from "./leads";
import { firstRow, type SeriesPoint } from "./shared";
import { getSignUpsTrend, getUserKpis, type UserKpis } from "./users";

// ---------- Comercial ----------

export type CommercialDashboard = {
	kpis: LeadKpis;
	trend: LeadTrend;
	funnel: LeadFunnelStep[];
	topProgrammes: { rows: LeadProgrammeRow[]; withoutProgramme: number };
	topOrigins: LeadOriginRow[];
	// Pedidos "novos" há mais tempo à espera.
	openLeads: LeadListRow[];
};

export async function getCommercialDashboard(period: Period, now: Date = new Date()): Promise<CommercialDashboard> {
	const [kpis, trend, funnel, topProgrammes, topOrigins, openLeads] = await Promise.all([
		getLeadKpis(period, now),
		getLeadTrend(period, {}, now),
		getLeadFunnel(period),
		getLeadTopProgrammes(period, 6),
		getLeadTopOrigins(period, 6),
		getOpenLeads(8),
	]);
	return { kpis, trend, funnel, topProgrammes, topOrigins, openLeads };
}

// ---------- Formação ----------

export type TrainingDashboard = {
	courses: CourseKpis;
	enrolments: EnrolmentKpis;
	enrolmentTrend: EnrolmentTrend;
	topCourses: EnrolmentCourseRow[];
	// Próximas edições (a decorrer e futuras), com inscritos e ocupação.
	upcomingEditions: CourseListRow[];
};

export async function getTrainingDashboard(period: Period, now: Date = new Date()): Promise<TrainingDashboard> {
	const [courses, enrolments, enrolmentTrend, topCourses, upcomingEditions] = await Promise.all([
		getCourseKpis({ now }),
		getEnrolmentKpis(period, { now }),
		getEnrolmentTrend(period, { now }),
		getEnrolmentTopCourses(period, { limit: 6 }),
		getUpcomingEditions({ limit: 6, now }),
	]);
	return { courses, enrolments, enrolmentTrend, topCourses, upcomingEditions };
}

// ---------- Conteúdos ----------

export type ContentDashboard = {
	posts: PostKpis;
	pages: PageStateRow[];
	// Páginas com rascunho por publicar.
	pagesWithDraft: number;
	latestPosts: PostListRow[];
};

export async function getContentDashboard(period: Period, now: Date = new Date()): Promise<ContentDashboard> {
	const [posts, pages, latestPosts] = await Promise.all([getPostKpis(period, now), getPagesState(), getLatestPosts(5)]);
	return { posts, pages, pagesWithDraft: pages.filter((page) => page.hasPendingDraft).length, latestPosts };
}

// ---------- Sistema ----------

export type SystemDashboard = {
	users: UserKpis;
	signUps: SeriesPoint<"value" | "students" | "staff">[];
	emails: EmailQueueKpis;
	latestActivity: AuditRow[];
};

export async function getSystemDashboard(period: Period, now: Date = new Date()): Promise<SystemDashboard> {
	const [users, signUps, emails, latestActivity] = await Promise.all([
		getUserKpis(period, now),
		getSignUpsTrend(period, { now }),
		getEmailQueueKpis(now),
		getLatestAudit(8),
	]);
	return { users, signUps: signUps.points, emails, latestActivity };
}

// ---------- Formador ----------

export type InstructorDashboard = {
	// "Os meus programas": próxima edição, inscritos e ocupação de cada um.
	courses: CourseListRow[];
	enrolments: EnrolmentKpis;
	latestEnrolments: EnrolmentListRow[];
};

// `courseIds` são os programas do formador (getOwnCourseIds em lib/admin-auth.ts).
export async function getInstructorDashboard(
	courseIds: CourseScope,
	period: Period,
	now: Date = new Date()
): Promise<InstructorDashboard> {
	const scope = courseIds ?? [];
	const [courses, enrolments, latestEnrolments] = await Promise.all([
		listCourses({ scope }, { by: "edition", direction: "asc" }, { page: 1, pageSize: 100 }, now),
		getEnrolmentKpis(period, { scope, now }),
		getLatestEnrolments({ scope, limit: 8 }),
	]);
	return { courses: courses.rows, enrolments, latestEnrolments };
}

// ---------- Variantes por permissão (painel) ----------
//
// As composições acima juntam consultas de permissões diferentes (a de formação lê
// inscrições, a de sistema lê utilizadores, e-mails e actividade). O painel só pode
// fazer as consultas que o perfil tem direito a ver: estas variantes recebem o que
// o perfil pode ler e devolvem `null` no resto, sem tocar na base de dados.

// Uma edição "em risco": começa dentro de duas semanas com menos de metade das vagas.
export const EDITION_AT_RISK_DAYS = 14;
export const EDITION_AT_RISK_OCCUPANCY = 50;

// Edições publicadas em risco, contadas na base de dados e sem limite: a lista de
// próximas edições do painel só traz as 6 primeiras (as que já decorrem vêm antes),
// e uma edição em risco para lá delas ficaria fora do alerta. Mesmas regras de
// courses.ts: edição futura (ainda não começou), ocupação = inscrições / vagas,
// arredondada a uma casa como na lista.
export async function countEditionsAtRisk(now: Date = new Date()): Promise<number> {
	const today = luandaDay(now);
	const row = await firstRow<{ total: number }>(sql`
		select count(*)::int as total
		from courses c
		left join (
			select e.course_id, count(*)::int as total from enrollments e group by e.course_id
		) en on en.course_id = c.id
		where c.status = 'published'
			and c.start_date > ${today}::date
			and coalesce(c.end_date, c.start_date) >= ${today}::date
			and c.start_date <= ${addDays(today, EDITION_AT_RISK_DAYS)}::date
			and c.seats > 0
			and round((coalesce(en.total, 0)::float8 / c.seats * 100)::numeric, 1) < ${EDITION_AT_RISK_OCCUPANCY}`);
	return row?.total ?? 0;
}

export type TrainingDashboardView = {
	courses: CourseKpis;
	// Próximas edições (a decorrer e futuras), com inscritos e ocupação.
	upcomingEditions: CourseListRow[];
	// Edições em risco (todas, não só as da lista acima): ver countEditionsAtRisk.
	editionsAtRisk: number;
	// Só com a permissão de ver inscrições.
	enrolments: EnrolmentKpis | null;
	enrolmentTrend: EnrolmentTrend | null;
};

export async function getTrainingDashboardView(
	period: Period,
	access: { enrolments: boolean },
	now: Date = new Date()
): Promise<TrainingDashboardView> {
	const [courses, upcomingEditions, editionsAtRisk, enrolments, enrolmentTrend] = await Promise.all([
		getCourseKpis({ now }),
		getUpcomingEditions({ limit: 6, now }),
		countEditionsAtRisk(now),
		access.enrolments ? getEnrolmentKpis(period, { now }) : null,
		access.enrolments ? getEnrolmentTrend(period, { now }) : null,
	]);
	return { courses, upcomingEditions, editionsAtRisk, enrolments, enrolmentTrend };
}

export type SystemDashboardView = {
	// Só com a permissão de ver utilizadores.
	users: UserKpis | null;
	signUps: SeriesPoint<"value" | "students" | "staff">[] | null;
	// Só com a permissão de ver a fila de e-mails.
	emails: EmailQueueKpis | null;
	// Só com a permissão de ver o registo de actividade.
	latestActivity: AuditRow[] | null;
};

export async function getSystemDashboardView(
	period: Period,
	access: { users: boolean; emails: boolean; audit: boolean },
	now: Date = new Date()
): Promise<SystemDashboardView> {
	const [users, signUps, emails, latestActivity] = await Promise.all([
		access.users ? getUserKpis(period, now) : null,
		access.users ? getSignUpsTrend(period, { now }) : null,
		access.emails ? getEmailQueueKpis(now) : null,
		access.audit ? getLatestAudit(6) : null,
	]);
	return { users, signUps: signUps ? signUps.points : null, emails, latestActivity };
}
