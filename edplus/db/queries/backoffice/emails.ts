// Fila de e-mails (email_jobs): saúde da fila, envios por modelo, falhas e
// listagem. Só para o servidor.
//
// Notas: os e-mails enviados são apagados ao fim de 90 dias (worker/scheduled.ts),
// por isso o histórico de envios cobre no máximo esse tempo; "enviado" significa
// aceite pelo servidor de correio, não entregue.

import { sql, type SQL } from "drizzle-orm";
import type { EmailJobStatus } from "@/db/schema/emails";
import type { Granularity, Period } from "@/lib/backoffice-period";
import { isReportType, reportDefinitionMap } from "@/lib/reports";
import {
	fillSeries,
	firstRow,
	inPeriod,
	isUuid,
	isoTs,
	luandaBucket,
	orderBy,
	pageWindow,
	paged,
	percent,
	round,
	rows,
	searchCondition,
	toNumber,
	tsParam,
	whereAll,
	type PageArgs,
	type Paged,
	type SeriesPoint,
	type Sort,
} from "./shared";

export const EMAIL_STATUSES: EmailJobStatus[] = ["pending", "processing", "sent", "failed"];

export const emailStatusLabels: Record<EmailJobStatus, string> = {
	pending: "Pendente",
	processing: "A enviar",
	sent: "Enviado",
	failed: "Falhado",
};

export function isEmailStatus(value: unknown): value is EmailJobStatus {
	return EMAIL_STATUSES.includes(value as EmailJobStatus);
}

// Nome de cada modelo de e-mail (email_jobs.template).
export const emailTemplateLabels: Record<string, string> = {
	enrollment_confirmation: "Confirmação de inscrição",
	password_reset: "Recuperação de palavra-passe",
	course_reminder: "Lembrete de início do programa",
	course_feedback: "Pedido de avaliação do programa",
	company_request_received: "Confirmação de pedido recebido",
	company_request_notification: "Aviso interno de novo pedido",
	catalog: "Envio do catálogo",
	admin_report: "Relatório em Excel",
};

export const emailTemplateLabel = (template: string) => emailTemplateLabels[template] ?? template;

// ---------- Indicadores ----------

export type EmailQueueKpis = {
	pending: number;
	processing: number;
	failed: number;
	// Enviados ainda guardados (os mais antigos são apagados ao fim de 90 dias).
	sent: number;
	sent24h: number;
	sent7d: number;
	failed7d: number;
	// Pendentes que já falharam pelo menos uma vez e vão ser tentados de novo.
	retrying: number;
	// Pendentes que ainda não foram entregues à fila de envio.
	unpublished: number;
	oldestPendingAt: string | null;
	// Idade do pendente mais antigo, em minutos.
	oldestPendingMinutes: number | null;
	// Tempo médio entre o pedido e o envio nos últimos 7 dias, em segundos.
	avgDeliverySeconds: number | null;
	// % de falhas sobre enviados + falhados nos últimos 7 dias.
	failureRate7d: number | null;
};

export async function getEmailQueueKpis(now: Date = new Date()): Promise<EmailQueueKpis> {
	const dayAgo = tsParam(new Date(now.getTime() - 86_400_000));
	const weekAgo = tsParam(new Date(now.getTime() - 7 * 86_400_000));
	const row = await firstRow<Record<string, number | string | null>>(sql`
		select
			count(*) filter (where j.status = 'pending')::int as pending,
			count(*) filter (where j.status = 'processing')::int as processing,
			count(*) filter (where j.status = 'failed')::int as failed,
			count(*) filter (where j.status = 'sent')::int as sent,
			count(*) filter (where j.status = 'sent' and j.sent_at >= ${dayAgo})::int as sent24h,
			count(*) filter (where j.status = 'sent' and j.sent_at >= ${weekAgo})::int as sent7d,
			count(*) filter (where j.status = 'failed' and j.created_at >= ${weekAgo})::int as failed7d,
			count(*) filter (where j.status = 'pending' and j.attempts > 0)::int as retrying,
			count(*) filter (where j.status = 'pending' and j.published_at is null)::int as unpublished,
			${isoTs(sql`min(j.created_at) filter (where j.status in ('pending', 'processing'))`)} as "oldestPendingAt",
			(avg(extract(epoch from (j.sent_at - j.created_at)))
				filter (where j.status = 'sent' and j.sent_at >= ${weekAgo}))::float8 as "avgDeliverySeconds"
		from email_jobs j`);
	const total = (key: string) => toNumber(row?.[key]);
	const oldest = (row?.oldestPendingAt as string | null) ?? null;
	const delivery = row?.avgDeliverySeconds;
	return {
		pending: total("pending"),
		processing: total("processing"),
		failed: total("failed"),
		sent: total("sent"),
		sent24h: total("sent24h"),
		sent7d: total("sent7d"),
		failed7d: total("failed7d"),
		retrying: total("retrying"),
		unpublished: total("unpublished"),
		oldestPendingAt: oldest,
		oldestPendingMinutes: oldest ? Math.max(0, Math.round((now.getTime() - Date.parse(oldest)) / 60_000)) : null,
		avgDeliverySeconds: delivery === null || delivery === undefined ? null : round(Math.max(0, Number(delivery)), 1),
		failureRate7d: percent(total("failed7d"), total("sent7d") + total("failed7d")),
	};
}

// ---------- Por modelo ----------

export type EmailTemplateRow = {
	template: string;
	label: string;
	pending: number;
	processing: number;
	sent: number;
	failed: number;
	total: number;
	lastSentAt: string | null;
};

export async function getEmailsByTemplate(): Promise<EmailTemplateRow[]> {
	const data = await rows<Omit<EmailTemplateRow, "label">>(sql`
		select j.template,
			count(*) filter (where j.status = 'pending')::int as pending,
			count(*) filter (where j.status = 'processing')::int as processing,
			count(*) filter (where j.status = 'sent')::int as sent,
			count(*) filter (where j.status = 'failed')::int as failed,
			count(*)::int as total,
			${isoTs(sql`max(j.sent_at)`)} as "lastSentAt"
		from email_jobs j
		group by j.template
		order by total desc, j.template`);
	return data.map((row) => ({ ...row, label: emailTemplateLabel(row.template) }));
}

// E-mails pedidos por dia, semana ou mês, pelo estado em que estão agora.
export async function getEmailTrend(
	period: Period,
	options: { granularity?: Granularity; now?: Date } = {}
): Promise<{ granularity: Granularity; points: SeriesPoint<"total" | "sent" | "failed" | "waiting">[] }> {
	const granularity = options.granularity ?? period.granularity;
	const data = await rows<{ key: string; total: number; sent: number; failed: number; waiting: number }>(sql`
		select ${luandaBucket(sql`j.created_at`, granularity)} as key,
			count(*)::int as total,
			count(*) filter (where j.status = 'sent')::int as sent,
			count(*) filter (where j.status = 'failed')::int as failed,
			count(*) filter (where j.status in ('pending', 'processing'))::int as waiting
		from email_jobs j
		where ${inPeriod(sql`j.created_at`, period)}
		group by 1
		order by 1`);
	const firstKey = data[0]?.key ?? null;
	return {
		granularity,
		points: fillSeries(period, data, ["total", "sent", "failed", "waiting"] as const, {
			granularity,
			firstDay: firstKey ? (firstKey.length === 7 ? `${firstKey}-01` : firstKey) : null,
			now: options.now,
		}),
	};
}

// ---------- Listagens ----------

export type EmailJobFilters = {
	status?: EmailJobStatus | null;
	template?: string | null;
	// Destinatário.
	search?: string | null;
	// Data do pedido de envio (created_at).
	period?: Pick<Period, "from" | "to"> | null;
};

export type EmailJobSortKey = "created" | "sent" | "to" | "template" | "status" | "attempts";

export type EmailJobRow = {
	id: string;
	template: string;
	templateLabel: string;
	to: string;
	status: EmailJobStatus;
	statusLabel: string;
	priority: number;
	attempts: number;
	maxAttempts: number;
	lastError: string | null;
	// A quem ou a que diz respeito (nome do contacto, programa, tipo de relatório...).
	subject: string | null;
	// Pedido do site a que o e-mail está ligado, quando existe.
	requestId: string | null;
	createdAt: string;
	publishedAt: string | null;
	sentAt: string | null;
};

function emailConditions(filters: EmailJobFilters | undefined): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	if (filters.status && isEmailStatus(filters.status)) parts.push(sql`j.status = ${filters.status}`);
	if (filters.template) parts.push(sql`j.template = ${filters.template}`);
	if (filters.period) parts.push(inPeriod(sql`j.created_at`, filters.period));
	const search = searchCondition(filters.search, [sql`j."to"`]);
	if (search) parts.push(search);
	return parts;
}

const emailSelect = sql`
	j.id, j.template, j."to", j.status, j.priority, j.attempts,
	j.max_attempts as "maxAttempts", j.last_error as "lastError",
	nullif(coalesce(
		j.payload->>'contactName',
		j.payload->'course'->>'title',
		j.payload->>'report',
		j.payload->>'name',
		''), '') as subject,
	coalesce(
		j.payload->>'requestId',
		case when j.dedupe_key like 'company_request_%:%' then split_part(j.dedupe_key, ':', 2) end
	) as "requestId",
	${isoTs(sql`j.created_at`)} as "createdAt",
	${isoTs(sql`j.published_at`)} as "publishedAt",
	${isoTs(sql`j.sent_at`)} as "sentAt"`;

const emailSortColumns: Record<EmailJobSortKey, SQL> = {
	created: sql`j.created_at`,
	sent: sql`j.sent_at`,
	to: sql`lower(j."to")`,
	template: sql`j.template`,
	status: sql`j.status`,
	attempts: sql`j.attempts`,
};

type EmailRawRow = Omit<EmailJobRow, "templateLabel" | "statusLabel">;

const toEmailRow = (row: EmailRawRow): EmailJobRow => ({
	...row,
	// Nos relatórios o payload guarda o tipo ("companyRequests"): mostra-se o nome.
	subject:
		row.template === "admin_report" && isReportType(row.subject)
			? (reportDefinitionMap.get(row.subject)?.label ?? row.subject)
			: row.subject,
	templateLabel: emailTemplateLabel(row.template),
	statusLabel: emailStatusLabels[row.status] ?? row.status,
	requestId: isUuid(row.requestId) ? row.requestId : null,
});

export async function listEmailJobs(
	filters: EmailJobFilters = {},
	sort: Sort<EmailJobSortKey> = {},
	page: PageArgs = {}
): Promise<Paged<EmailJobRow>> {
	const window = pageWindow(page);
	const where = whereAll(emailConditions(filters));
	const [data, count] = await Promise.all([
		rows<EmailRawRow>(sql`
			select ${emailSelect}
			from email_jobs j
			${where}
			${orderBy(sort, emailSortColumns, { by: "created", direction: "desc" }, sql`j.created_at desc, j.id`)}
			limit ${window.pageSize} offset ${window.offset}`),
		firstRow<{ total: number }>(sql`select count(*)::int as total from email_jobs j ${where}`),
	]);
	return paged(data.map(toEmailRow), count?.total ?? 0, window);
}

// E-mails falhados, do mais recente para o mais antigo (com o erro), para "tentar de novo".
export async function listFailedEmails(limit = 50): Promise<EmailJobRow[]> {
	const data = await rows<EmailRawRow>(sql`
		select ${emailSelect}
		from email_jobs j
		where j.status = 'failed'
		order by j.created_at desc, j.id
		limit ${Math.max(1, Math.min(500, limit))}`);
	return data.map(toEmailRow);
}

// E-mails à espera há mais tempo (pendentes e em envio), para ver a idade da fila.
export async function listWaitingEmails(limit = 20): Promise<EmailJobRow[]> {
	const data = await rows<EmailRawRow>(sql`
		select ${emailSelect}
		from email_jobs j
		where j.status in ('pending', 'processing')
		order by j.created_at asc, j.id
		limit ${Math.max(1, Math.min(500, limit))}`);
	return data.map(toEmailRow);
}

export async function getEmailJob(id: string): Promise<EmailJobRow | null> {
	if (!isUuid(id)) return null;
	const row = await firstRow<EmailRawRow>(sql`select ${emailSelect} from email_jobs j where j.id = ${id}::uuid`);
	return row ? toEmailRow(row) : null;
}

// Modelos existentes na fila, para o filtro.
export async function getEmailTemplateOptions(): Promise<{ value: string; label: string; total: number }[]> {
	const data = await rows<{ value: string; total: number }>(sql`
		select j.template as value, count(*)::int as total
		from email_jobs j
		group by j.template
		order by j.template`);
	return data.map((row) => ({ ...row, label: emailTemplateLabel(row.value) }));
}
