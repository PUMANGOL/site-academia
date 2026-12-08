"use server";

import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { isSiteOriginPath } from "@/db/queries/backoffice/leads";
import { companyRequests, courses, emailJobs } from "@/db/schema";
import { reportDbError } from "@/lib/content";
import { LEAD_KINDS, LEAD_NO_COMPANY, leadHeadcountLine, leadHeadcounts, leadKindLabels } from "@/lib/leads";
import { EMAIL_PRIORITY, type EmailJobInput } from "@/lib/mail/jobs";
import { dispatchEmails, enqueueEmails, type QueuedEmail } from "@/lib/mail/queue";
import { ACADEMY_INBOX } from "@/lib/mail/templates";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const text = (max: number) =>
	z.string("Valor inválido.").trim().max(max, `Use no máximo ${max} caracteres.`).optional().default("");

const PHONE = /^[+\d\s().-]{6,40}$/;

// Campos do diálogo de pedidos: um erro num destes volta ao passo do campo.
const DIALOG_FIELDS = new Set([
	"contactName",
	"email",
	"phone",
	"whatsapp",
	"companyName",
	"jobTitle",
	"profile",
	"period",
	"payer",
	"participants",
	"subject",
	"need",
]);

// Códigos de erro que o diálogo traduz (lead.serverErrors.*); `error` fica como texto de recurso.
export type LeadErrorCode =
	| "invalid_email"
	| "invalid_phone"
	| "invalid_whatsapp"
	| "required"
	| "too_long"
	| "consent"
	| "rate_limited"
	| "invalid"
	| "failed";

export type LeadResult =
	| { ok: true }
	| { ok: false; field?: string; code: LeadErrorCode; max?: number; error: string };

const schema = z
	.object({
		kind: z.enum(LEAD_KINDS as [string, ...string[]]),
		contactName: text(180),
		email: z.email("Indique um e-mail válido, por exemplo nome@empresa.ao.").max(320, "Use no máximo 320 caracteres."),
		phone: text(40),
		whatsapp: text(40),
		companyName: text(180),
		jobTitle: text(120),
		profile: text(80),
		period: text(40),
		payer: text(60),
		participants: text(4),
		need: text(2000),
		subject: text(2000),
		programme: text(300),
		origin: text(200),
		privacyConsent: z.literal(true, "Assinale a autorização para continuar."),
		// Campo escondido: só robôs o preenchem.
		website: z.string().max(0).optional(),
	})
	.superRefine((value, ctx) => {
		const issue = (field: string, code: LeadErrorCode, message: string) =>
			ctx.addIssue({ code: "custom", path: [field], message, params: { code } });
		const need = (field: "contactName" | "phone" | "companyName" | "jobTitle" | "need", message: string) => {
			if (value[field].length < 2) issue(field, "required", message);
		};
		// Telefone e WhatsApp validados em separado: cada erro vai para o seu campo.
		if (value.phone && !PHONE.test(value.phone)) {
			issue("phone", "invalid_phone", "Indique um telefone válido.");
		}
		if (value.whatsapp && !PHONE.test(value.whatsapp)) {
			issue("whatsapp", "invalid_whatsapp", "Indique um número de WhatsApp válido.");
		}
		if (value.kind !== "catalogue") need("contactName", "Indique o seu nome.");
		if (value.kind === "conversation" || value.kind === "proposal" || value.kind === "enrolment") {
			need("phone", "Indique um telefone de contacto.");
		}
		if (value.kind === "proposal" || value.kind === "brochure") need("companyName", "Indique o nome da empresa.");
		if (value.kind === "brochure") need("jobTitle", "Indique o seu cargo.");
		if (value.kind === "proposal") need("need", "Descreva a necessidade numa ou duas frases.");
		if (value.participants && !leadHeadcounts.some((item) => item.value === value.participants)) {
			issue("participants", "invalid", "Número de formandos inválido.");
		}
	});

export type LeadInput = z.input<typeof schema>;

// Primeiro problema da validação, no formato que o diálogo entende.
function invalidResult(issue: z.core.$ZodIssue | undefined): LeadResult {
	const path = issue?.path[0];
	if (path === "privacyConsent") {
		return { ok: false, code: "consent", error: "Assinale a autorização para continuar." };
	}
	if (!issue || typeof path !== "string" || !DIALOG_FIELDS.has(path)) {
		return { ok: false, code: "invalid", error: "Não foi possível enviar o pedido. Actualize a página e tente novamente." };
	}
	if (issue.code === "too_big") {
		return { ok: false, field: path, code: "too_long", max: Number(issue.maximum), error: issue.message };
	}
	if (issue.code === "custom" && typeof issue.params?.code === "string") {
		return { ok: false, field: path, code: issue.params.code as LeadErrorCode, error: issue.message };
	}
	return { ok: false, field: path, code: path === "email" ? "invalid_email" : "invalid", error: issue.message };
}

const RATE_LIMITED: LeadResult = {
	ok: false,
	code: "rate_limited",
	error: "Recebemos vários pedidos seguidos. Tente novamente dentro de alguns minutos.",
};

// Limite simples por IP (por instância do servidor): 6 pedidos a cada 10 minutos.
// O X-Forwarded-For pode ser forjado: o limite por destinatário (abaixo) é o que
// impede o envio repetido de emails para o mesmo endereço.
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 6;
const MAX_KEYS = 10_000;
const globalForLimit = globalThis as unknown as { leadHits?: Map<string, number[]> };
const hits: Map<string, number[]> = (globalForLimit.leadHits ??= new Map());

function rateLimited(ip: string) {
	const now = Date.now();
	const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
	const limited = recent.length >= MAX_PER_WINDOW;
	if (!limited) recent.push(now);
	// Reinserida no fim: o Map fica ordenado pela última actividade de cada IP.
	hits.delete(ip);
	hits.set(ip, recent);
	// Remove do início as chaves sem pedidos recentes (e as mais antigas, se forem demasiadas).
	for (const [key, times] of hits) {
		if (hits.size <= MAX_KEYS && now - times[times.length - 1] < WINDOW_MS) break;
		hits.delete(key);
	}
	return limited;
}

// Limite por destinatário, contado na BD (vale para todas as instâncias e não
// depende do IP): cada pedido envia emails para o endereço indicado.
const MAX_PER_ADDRESS_HOUR = 4;
const MAX_PER_ADDRESS_DAY = 10;

// Corre dentro da transacção do pedido. O bloqueio por endereço (libertado no fim
// da transacção) faz esperar os pedidos simultâneos para o mesmo email: cada um
// conta os anteriores já gravados, e uma rajada em paralelo não passa o limite.
async function addressLimited(tx: Transaction, email: string) {
	await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`lead:${email}`}))`);
	const [row] = await tx
		.select({
			hour: sql<number>`count(*) filter (where ${companyRequests.createdAt} > now() - interval '1 hour')`.mapWith(Number),
			day: sql<number>`count(*)`.mapWith(Number),
		})
		.from(companyRequests)
		.where(and(eq(companyRequests.email, email), sql`${companyRequests.createdAt} > now() - interval '1 day'`));
	return (row?.hour ?? 0) >= MAX_PER_ADDRESS_HOUR || (row?.day ?? 0) >= MAX_PER_ADDRESS_DAY;
}

// O programa só volta no email a quem fez o pedido se for o título (pt ou en) de um
// curso publicado. Outro contexto (tema pesquisado, página...) é texto vindo do
// navegador: fica no backoffice e no aviso interno, nunca no email ao requerente.
// Devolve também o id do curso, que liga o pedido ao programa (course_id).
async function publishedCourse(programme: string) {
	if (!programme) return null;
	const [course] = await db
		.select({ id: courses.id })
		.from(courses)
		.where(
			and(
				eq(courses.status, "published"),
				sql`(btrim(${courses.title}->>'pt') = ${programme} or btrim(${courses.title}->>'en') = ${programme})`
			)
		)
		.limit(1);
	return course ? { id: course.id, title: programme } : null;
}

// Dia em Luanda (aaaa-mm-dd), para a chave diária do catálogo.
function luandaDay(date: Date) {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Africa/Luanda",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(date);
}

// O PDF do catálogo segue uma vez por dia (dia de Luanda) para cada endereço: um
// novo pedido no mesmo dia não envia outra cópia, a menos que o envio anterior
// tenha falhado.
async function queueCatalog(tx: Transaction, email: string, requestedAt: Date) {
	// Hash do endereço: a chave cabe sempre nos 200 caracteres de dedupe_key.
	const address = createHash("sha256").update(email).digest("hex");
	const daily = `catalog:${address}:${luandaDay(requestedAt)}`;
	const job = (dedupeKey: string): EmailJobInput => ({
		template: "catalog",
		to: email,
		payload: { requestedAt: requestedAt.toISOString() },
		priority: EMAIL_PRIORITY.normal,
		dedupeKey,
	});
	const queued = await enqueueEmails([job(daily)], { tx });
	if (queued.length) return queued;
	const [existing] = await tx
		.select({ status: emailJobs.status })
		.from(emailJobs)
		.where(eq(emailJobs.dedupeKey, daily))
		.limit(1);
	if (existing?.status !== "failed") return [];
	// A cópia do dia falhou: nova tentativa, com chave própria (as anteriores ficam registadas).
	const [retry] = await tx
		.select({ status: emailJobs.status })
		.from(emailJobs)
		.where(and(sql`${emailJobs.dedupeKey} like ${`${daily}:%`}`, sql`${emailJobs.status} <> 'failed'`))
		.limit(1);
	if (retry) return [];
	return enqueueEmails([job(`${daily}:${requestedAt.toISOString()}`)], { tx });
}

export async function submitLead(input: LeadInput): Promise<LeadResult> {
	const parsed = schema.safeParse(input);
	if (!parsed.success) {
		// Robô (campo escondido preenchido): responde como se tivesse corrido bem.
		if (parsed.error.issues.some((issue) => issue.path[0] === "website")) return { ok: true };
		return invalidResult(parsed.error.issues[0]);
	}

	const headerList = await headers();
	const ip = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() || headerList.get("x-real-ip") || "local";
	if (rateLimited(ip)) return RATE_LIMITED;

	const data = parsed.data;
	const kind = data.kind as (typeof LEAD_KINDS)[number];
	const email = data.email.toLowerCase();
	const headcount = leadHeadcounts.find((item) => item.value === data.participants);
	// O que não tem coluna própria segue na mensagem, uma linha por dado.
	const message = [
		data.subject,
		data.profile ? `Contacto em nome de: ${data.profile}` : "",
		data.period ? `Melhor período para o contacto: ${data.period}` : "",
		data.payer ? `Quem paga a formação: ${data.payer}` : "",
		headcount ? leadHeadcountLine(headcount.label) : "",
		data.whatsapp ? `WhatsApp: ${data.whatsapp}` : "",
	]
		.filter(Boolean)
		.join("\n");

	try {
		const course = await publishedCourse(data.programme);

		// Pedido e emails na mesma transacção (outbox): ou fica tudo gravado, ou nada.
		const queued = await db.transaction(async (tx) => {
			if (await addressLimited(tx, email)) return null;
			const [request] = await tx
				.insert(companyRequests)
				.values({
					kind,
					programme: data.programme || null,
					courseId: course?.id ?? null,
					// Só um caminho do site: outro valor (enviado à mão para a action) não é gravado.
					origin: isSiteOriginPath(data.origin) ? data.origin : null,
					// O perfil da conversa ("Uma empresa"...) fica só na mensagem.
					companyName: data.companyName || LEAD_NO_COMPANY,
					// contact_name tem 180 caracteres; o email pode ter até 320.
					contactName: data.contactName || email.slice(0, 180),
					jobTitle: data.jobTitle || null,
					email,
					phone: data.phone || data.whatsapp || null,
					// Na proposta é o limite do intervalo; o intervalo segue na mensagem.
					participants: headcount ? Number(headcount.value) : null,
					trainingAreas: data.need || data.programme || leadKindLabels[kind],
					modality: "undecided",
					message: message || null,
					privacyConsent: true,
				})
				.returning();

			const jobs: EmailJobInput[] = [];
			// O catálogo é pedido muitas vezes: fica no backoffice, sem aviso à caixa da Academia.
			if (kind !== "catalogue") {
				jobs.push(
					{
						template: "company_request_notification",
						to: ACADEMY_INBOX,
						payload: {
							requestId: request.id,
							kind,
							programme: request.programme,
							origin: request.origin,
							companyName: request.companyName,
							contactName: request.contactName,
							jobTitle: request.jobTitle,
							email: request.email,
							phone: request.phone,
							sector: request.sector,
							participants: request.participants,
							trainingAreas: request.trainingAreas,
							modality: request.modality,
							message: request.message,
							createdAt: request.createdAt.toISOString(),
						},
						priority: EMAIL_PRIORITY.normal,
						dedupeKey: `company_request_notification:${request.id}`,
					},
					{
						template: "company_request_received",
						to: request.email,
						payload: {
							name: request.contactName,
							companyName: request.companyName,
							kind,
							programme: course?.title ?? null,
						},
						priority: EMAIL_PRIORITY.normal,
						dedupeKey: `company_request_received:${request.id}`,
					}
				);
			}
			const emails: QueuedEmail[] = await enqueueEmails(jobs, { tx });
			// Brochura e catálogo: o PDF do Catálogo 2026 segue de imediato.
			if (kind === "brochure" || kind === "catalogue") {
				emails.push(...(await queueCatalog(tx, email, request.createdAt)));
			}
			return emails;
		});
		if (!queued) return RATE_LIMITED;
		await dispatchEmails(queued);
		return { ok: true };
	} catch (error) {
		return {
			ok: false,
			code: "failed",
			error: reportDbError("submitLead", error, "Não foi possível enviar o pedido. Tente novamente."),
		};
	}
}
