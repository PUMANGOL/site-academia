"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { companyRequests } from "@/db/schema";
import { reportDbError } from "@/lib/content";
import { LEAD_KINDS, leadHeadcounts, leadKindLabels } from "@/lib/leads";
import { EMAIL_PRIORITY, type EmailJobInput } from "@/lib/mail/jobs";
import { dispatchEmails, enqueueEmails } from "@/lib/mail/queue";

// Caixa da Academia que recebe os pedidos do site.
const ACADEMY_INBOX = process.env.ACADEMY_INBOX_EMAIL || "academia@pumangol.co.ao";

const text = (max: number) => z.string().trim().max(max).optional().default("");

const schema = z
	.object({
		kind: z.enum(LEAD_KINDS as [string, ...string[]]),
		contactName: text(180),
		email: z.email("Indique um e-mail válido, por exemplo nome@empresa.ao.").max(320),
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
		const need = (field: "contactName" | "phone" | "companyName" | "jobTitle" | "need", message: string) => {
			if (value[field].length < 2) ctx.addIssue({ code: "custom", path: [field], message });
		};
		const phones = [value.phone, value.whatsapp].filter(Boolean);
		if (phones.some((item) => !/^[+\d\s().-]{6,40}$/.test(item))) {
			ctx.addIssue({ code: "custom", path: ["phone"], message: "Indique um telefone válido." });
		}
		if (value.kind !== "catalogue") need("contactName", "Indique o seu nome.");
		if (value.kind === "conversation" || value.kind === "proposal" || value.kind === "enrolment") {
			need("phone", "Indique um telefone de contacto.");
		}
		if (value.kind === "proposal" || value.kind === "brochure") need("companyName", "Indique o nome da empresa.");
		if (value.kind === "brochure") need("jobTitle", "Indique o seu cargo.");
		if (value.kind === "proposal") need("need", "Descreva a necessidade numa ou duas frases.");
		if (value.participants && !leadHeadcounts.some((item) => item.value === value.participants)) {
			ctx.addIssue({ code: "custom", path: ["participants"], message: "Número de formandos inválido." });
		}
	});

export type LeadInput = z.input<typeof schema>;

// Limite simples por IP (por instância do servidor): 6 pedidos a cada 10 minutos.
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 6;
const globalForLimit = globalThis as unknown as { leadHits?: Map<string, number[]> };
const hits: Map<string, number[]> = (globalForLimit.leadHits ??= new Map());

function rateLimited(ip: string) {
	const now = Date.now();
	const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
	if (recent.length >= MAX_PER_WINDOW) {
		hits.set(ip, recent);
		return true;
	}
	hits.set(ip, [...recent, now]);
	return false;
}

export async function submitLead(input: LeadInput) {
	const parsed = schema.safeParse(input);
	if (!parsed.success) {
		// Robô (campo escondido preenchido): responde como se tivesse corrido bem.
		if (parsed.error.issues.some((issue) => issue.path[0] === "website")) return { ok: true as const };
		const issue = parsed.error.issues[0];
		return {
			ok: false as const,
			field: typeof issue?.path[0] === "string" ? issue.path[0] : undefined,
			error: issue?.message ?? "Dados inválidos.",
		};
	}

	const headerList = await headers();
	const ip = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() || headerList.get("x-real-ip") || "local";
	if (rateLimited(ip)) {
		return {
			ok: false as const,
			error: "Recebemos vários pedidos seguidos. Tente novamente dentro de alguns minutos.",
		};
	}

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
		headcount ? `Formandos: ${headcount.label}` : "",
		data.whatsapp ? `WhatsApp: ${data.whatsapp}` : "",
	]
		.filter(Boolean)
		.join("\n");

	try {
		// Pedido e emails na mesma transacção (outbox): ou fica tudo gravado, ou nada.
		const queued = await db.transaction(async (tx) => {
			const [request] = await tx
				.insert(companyRequests)
				.values({
					kind,
					programme: data.programme || null,
					origin: data.origin || null,
					companyName: data.companyName || data.profile || "Particular",
					contactName: data.contactName || email,
					jobTitle: data.jobTitle || null,
					email,
					phone: data.phone || data.whatsapp || null,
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
							programme: request.programme,
						},
						priority: EMAIL_PRIORITY.normal,
						dedupeKey: `company_request_received:${request.id}`,
					}
				);
			}
			// Brochura e catálogo: o PDF do Catálogo 2026 segue de imediato.
			if (kind === "brochure" || kind === "catalogue") {
				jobs.push({
					template: "catalog",
					to: request.email,
					payload: { requestedAt: request.createdAt.toISOString() },
					priority: EMAIL_PRIORITY.normal,
					dedupeKey: `catalog:${request.id}`,
				});
			}
			return enqueueEmails(jobs, { tx });
		});
		await dispatchEmails(queued);
		return { ok: true as const };
	} catch (error) {
		return {
			ok: false as const,
			error: reportDbError("submitLead", error, "Não foi possível enviar o pedido. Tente novamente."),
		};
	}
}
