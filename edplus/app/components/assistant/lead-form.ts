import type { LeadInput } from "@/app/actions/leads";
import type { Journey } from "@/app/components/journey/journeys";
import { messages } from "@/app/i18n/messages";
import { LEAD_EMAIL, LEAD_MAX, LEAD_MIN_TEXT, LEAD_PARTICIPANTS, LEAD_PHONE, LEAD_RESERVED_PREFIXES } from "@/lib/lead-fields";
import type { AssistantLeadKind } from "./answers";
import { assistant } from "./copy";

// Pedidos feitos dentro da conversa (só conversa, catálogo e proposta). As
// respostas juntam-se no navegador e seguem numa só chamada a submitLead, a
// mesma acção do diálogo de pedidos. Tudo o que vai para o servidor vai em
// português.

export type LeadField = "contactName" | "email" | "phone" | "companyName" | "participants" | "need" | "profile" | "period";

type FieldDef = {
	type?: "email" | "tel";
	autoComplete?: string;
	required?: boolean;
	textarea?: boolean;
	max?: number;
	// Chaves de lead.options.<campo>.*
	options?: readonly string[];
};

export const FIELDS: Record<LeadField, FieldDef> = {
	contactName: { autoComplete: "name", required: true, max: LEAD_MAX.contactName },
	email: { type: "email", autoComplete: "email", required: true, max: LEAD_MAX.email },
	phone: { type: "tel", autoComplete: "tel", required: true, max: LEAD_MAX.phone },
	companyName: { autoComplete: "organization", required: true, max: LEAD_MAX.companyName },
	participants: { options: LEAD_PARTICIPANTS },
	need: { textarea: true, required: true, max: LEAD_MAX.need },
	profile: { options: ["company", "professional", "individual"] },
	period: { options: ["morning", "afternoon"] },
};

// Perguntas juntas em passos. O perfil ("Contacto em nome de") não se pergunta
// quando a jornada já o sabe: fica no resumo, onde se pode corrigir.
export function stepsFor(kind: AssistantLeadKind, journey: Journey): LeadField[][] {
	if (kind === "catalogue") return [["email"]];
	if (kind === "proposal") return [["companyName", "participants"], ["need"], ["contactName", "email", "phone"]];
	return journey.who ? [["contactName", "email"], ["phone", "period"]] : [["contactName", "email"], ["phone", "period"], ["profile"]];
}

// Campos que vão no pedido e aparecem no resumo, por tipo.
export function fieldsFor(kind: AssistantLeadKind): LeadField[] {
	if (kind === "catalogue") return ["email"];
	if (kind === "proposal") return ["companyName", "participants", "need", "contactName", "email", "phone"];
	return ["contactName", "email", "phone", "period", "profile"];
}

export function defaults(journey: Journey): Partial<Record<LeadField, string>> {
	return {
		participants: LEAD_PARTICIPANTS[0],
		period: "morning",
		profile: journey.who === "person" ? "professional" : "company",
	};
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

// Validação no navegador com as regras do servidor (lib/lead-fields.ts).
export function fieldError(name: LeadField, raw: string | undefined, t: Translate): string | null {
	const def = FIELDS[name];
	const value = (raw ?? "").trim();
	if (def.options) return def.options.includes(value) ? null : t("lead.serverErrors.invalid");
	if (def.required && value.length < LEAD_MIN_TEXT) return t(`lead.errors.${name}`);
	if (def.max && value.length > def.max) return t("lead.serverErrors.too_long", { max: def.max });
	if (name === "email" && !LEAD_EMAIL.test(value)) return t("lead.errors.email");
	if (name === "phone" && !LEAD_PHONE.test(value)) return t("lead.serverErrors.invalid_phone");
	return null;
}

function lookup(tree: unknown, key: string) {
	let current = tree;
	for (const part of key.split(".")) {
		if (current && typeof current === "object" && part in current) current = (current as Record<string, unknown>)[part];
		else return "";
	}
	return typeof current === "string" ? current : "";
}

// Texto em português de messages.ts (o que vai para o servidor).
export const pt = (key: string) => lookup(messages.pt, key);

// Valor visível de um campo: a etiqueta da opção ou o texto escrito.
export function displayValue(name: LeadField, value: string | undefined, t: Translate) {
	if (FIELDS[name].options) return value ? t(`lead.options.${name}.${value}`) : "";
	return (value ?? "").trim();
}

function oneLine(text: string, max: number) {
	const line = text.replace(/\s+/g, " ").trim();
	return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

// "Assistente virtual — perfil: …; situação: …; nível: …; área: …" com o que a
// jornada já sabe (as partes vazias não entram), sempre numa só linha e nunca a
// começar por um prefixo que o backoffice lê.
export function subjectLine(journey: Journey, question?: string) {
	const parts = [
		journey.who ? `perfil: ${assistant.pt.who[journey.who]}` : "",
		journey.intent ? `situação: ${pt(`journey.intents.${journey.intent}.title`)}` : "",
		journey.level ? `nível: ${pt(`levels.${journey.level}.name`)}` : "",
		journey.area ? `área: ${pt(`areas.${journey.area}.name`)}` : "",
		question ? `última pergunta: «${oneLine(question, 300)}»` : "",
	].filter((part) => part && !part.endsWith(": "));
	let line = parts.length ? `Assistente virtual — ${parts.join("; ")}` : "Assistente virtual";
	if (LEAD_RESERVED_PREFIXES.some((prefix) => line.startsWith(prefix))) line = `Assistente virtual — ${line}`;
	return line.slice(0, LEAD_MAX.subject);
}

export function buildPayload(
	kind: AssistantLeadKind,
	values: Partial<Record<LeadField, string>>,
	extra: { programme: string; origin: string; subject: string }
): LeadInput {
	const used = new Set(fieldsFor(kind));
	const text = (name: LeadField) => (used.has(name) ? (values[name] ?? "").trim() : "");
	const option = (name: "profile" | "period") => (used.has(name) && values[name] ? pt(`lead.options.${name}.${values[name]}`) : "");
	return {
		kind,
		contactName: text("contactName"),
		email: text("email"),
		phone: text("phone"),
		whatsapp: "",
		companyName: text("companyName"),
		jobTitle: "",
		profile: option("profile"),
		period: option("period"),
		payer: "",
		participants: used.has("participants") ? (values.participants ?? "") : "",
		need: text("need"),
		subject: extra.subject,
		programme: extra.programme.slice(0, LEAD_MAX.programme),
		origin: extra.origin.slice(0, LEAD_MAX.origin),
		privacyConsent: true,
		// Campo-armadilha do diálogo: vazio.
		website: "",
	};
}

// Chave de um pedido aceite (tipo + e-mail + tema), guardada só como resumo
// numérico: a sessão nunca guarda o e-mail.
export function leadKey(kind: AssistantLeadKind, email: string, programme: string) {
	const source = `${kind}|${email.trim().toLowerCase()}|${programme}`;
	let hash = 0x811c9dc5;
	for (let index = 0; index < source.length; index += 1) {
		hash ^= source.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(36);
}

const SENT_KEY = "academia-assistente-enviados";

export function wasSent(key: string) {
	try {
		const list = JSON.parse(window.sessionStorage.getItem(SENT_KEY) ?? "[]") as unknown;
		return Array.isArray(list) && list.includes(key);
	} catch {
		return false;
	}
}

export function rememberSent(key: string) {
	try {
		const list = JSON.parse(window.sessionStorage.getItem(SENT_KEY) ?? "[]") as unknown;
		const next = Array.isArray(list) ? [...list.filter((item) => typeof item === "string"), key] : [key];
		window.sessionStorage.setItem(SENT_KEY, JSON.stringify(next.slice(-20)));
	} catch {
		// Sem armazenamento: o aviso de repetição vale só para esta página.
	}
}

// Resumo do pedido em texto simples, para o envio pelo e-mail do visitante.
export function summaryText(lines: { label: string; value: string }[]) {
	return lines
		.filter((line) => line.value)
		.map((line) => `${line.label}: ${line.value}`)
		.join("\n");
}
