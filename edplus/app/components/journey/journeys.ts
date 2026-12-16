import { personas, type Picture } from "@/app/data/imagery";
import type { AudienceLevel, LeadKind } from "@/db/schema/types";
import { isAreaSlug, isAudienceLevel, type AreaSlug } from "@/lib/programme-meta";

// As seis situações em que um visitante chega ao site (protótipo de jornadas).
// Cada uma tem um percurso de três passos, que acaba sempre num pedido, e uma
// acção principal. Textos: journey.intents.<id>.* em app/i18n/imersao/journey.ts.
//
// Este ficheiro corre no servidor e no navegador (sem "use client"): o layout
// raiz lê a jornada do cookie para a página já sair certa do servidor.

export const INTENT_IDS = ["need", "diagnostic", "compare", "approve", "executive", "technical"] as const;
export type IntentId = (typeof INTENT_IDS)[number];
export type JourneyWho = "company" | "person";

export function isIntentId(value: unknown): value is IntentId {
	return INTENT_IDS.includes(value as IntentId);
}

// ---------- Estado ----------
export type Journey = {
	who: JourneyWho | null;
	intent: IntentId | null;
	level: AudienceLevel | null;
	area: AreaSlug | null;
};

export const EMPTY_JOURNEY: Journey = { who: null, intent: null, level: null, area: null };

// Cookie próprio do site, só com estas quatro escolhas (nenhum dado pessoal).
export const JOURNEY_COOKIE = "academia-jornada";
export const JOURNEY_MAX_AGE = 60 * 60 * 24 * 30;

export function sameJourney(a: Journey, b: Journey) {
	return a.who === b.who && a.intent === b.intent && a.level === b.level && a.area === b.area;
}

// "v1.company.need.manage.hsse"; "-" onde não há escolha. Vazio = sem jornada.
export function serializeJourney(journey: Journey) {
	if (sameJourney(journey, EMPTY_JOURNEY)) return "";
	return ["v1", journey.who ?? "-", journey.intent ?? "-", journey.level ?? "-", journey.area ?? "-"].join(".");
}

export function parseJourney(raw: string | null | undefined): Journey {
	if (!raw) return EMPTY_JOURNEY;
	const [version, who, intent, level, area] = raw.split(".");
	if (version !== "v1") return EMPTY_JOURNEY;
	const validIntent = isIntentId(intent) ? intent : null;
	const validWho = who === "company" || who === "person" ? who : null;
	const journey: Journey = {
		// A situação manda no perfil: não podem ficar desencontrados.
		who: validIntent ? journeys[validIntent].who : validWho,
		intent: validIntent,
		level: isAudienceLevel(level) ? level : null,
		area: isAreaSlug(area) ? area : null,
	};
	return sameJourney(journey, EMPTY_JOURNEY) ? EMPTY_JOURNEY : journey;
}

// ---------- Percursos ----------
// Um passo leva a uma página (ou âncora) ou abre um pedido.
export type JourneyTarget = { href: string; lead?: undefined } | { lead: LeadKind; href?: undefined };

export type JourneyStep = {
	target: JourneyTarget;
	// Caminhos em que o visitante "está neste passo" (prefixos de pathname).
	match?: string[];
	// Numa ficha de programa (/courses/…), o passo aponta para esta âncora da
	// própria página (a caixa de acções da ficha é "#pedido").
	onProgramme?: string;
};

export type JourneyDef = {
	id: IntentId;
	who: JourneyWho;
	picture: Picture;
	// Tema que segue com os pedidos feitos neste percurso. Sempre em português e
	// sempre igual, para o backoffice os agrupar.
	label: string;
	steps: [JourneyStep, JourneyStep, JourneyStep];
	action: JourneyTarget;
};

const CATALOGUE = ["/catalogo", "/courses"];
// Âncora da caixa de acções de uma ficha de programa.
export const PROGRAMME_ACTIONS_ANCHOR = "#pedido";

export const journeys: Record<IntentId, JourneyDef> = {
	need: {
		id: "need",
		who: "company",
		picture: personas.need,
		label: "Percurso: necessidade concreta",
		steps: [
			{ target: { href: "/#areas" }, match: CATALOGUE },
			{ target: { href: "/parceiros#empresas" }, match: ["/parceiros"] },
			{ target: { lead: "proposal" } },
		],
		action: { lead: "proposal" },
	},
	diagnostic: {
		id: "diagnostic",
		who: "company",
		picture: personas.diagnostic,
		// O mesmo tema da conversa de diagnóstico de "Para empresas".
		label: "Diagnóstico de competências",
		steps: [
			{ target: { href: "/parceiros" }, match: ["/parceiros"] },
			{ target: { href: "/parceiros#necessidades" } },
			{ target: { lead: "conversation" } },
		],
		action: { lead: "conversation" },
	},
	compare: {
		id: "compare",
		who: "company",
		picture: personas.compare,
		label: "Percurso: comparar opções",
		steps: [
			{ target: { href: "/catalogo" }, match: CATALOGUE },
			{ target: { lead: "catalogue" } },
			{ target: { lead: "proposal" } },
		],
		action: { lead: "catalogue" },
	},
	approve: {
		id: "approve",
		who: "company",
		picture: personas.approve,
		label: "Percurso: decidir sobre uma proposta",
		steps: [
			{ target: { href: "/catalogo" }, match: CATALOGUE },
			{ target: { href: "/parceiros#empresas" }, match: ["/parceiros"] },
			{ target: { lead: "conversation" } },
		],
		action: { lead: "conversation" },
	},
	executive: {
		id: "executive",
		who: "person",
		picture: personas.executive,
		label: "Percurso: programa executivo",
		steps: [
			{ target: { href: "/catalogo?oferta=executiva" }, match: ["/catalogo", "/orientador"] },
			{ target: { href: "/catalogo?oferta=executiva" }, match: ["/courses"] },
			{ target: { lead: "conversation" }, onProgramme: PROGRAMME_ACTIONS_ANCHOR },
		],
		action: { href: "/catalogo?oferta=executiva" },
	},
	technical: {
		id: "technical",
		who: "person",
		picture: personas.technical,
		label: "Percurso: formação técnica",
		steps: [
			{ target: { href: "/catalogo?oferta=tecnica" }, match: ["/catalogo", "/orientador"] },
			{ target: { href: "/catalogo?oferta=tecnica" }, match: ["/courses"] },
			{ target: { lead: "conversation" }, onProgramme: PROGRAMME_ACTIONS_ANCHOR },
		],
		action: { href: "/catalogo?oferta=tecnica" },
	},
};

export const journeyList = (who: JourneyWho) => INTENT_IDS.map((id) => journeys[id]).filter((item) => item.who === who);

const onPath = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export const isProgrammePath = (pathname: string | null) => Boolean(pathname && onPath(pathname, "/courses"));

// Índice do passo em que o visitante está, pela página actual: o último passo
// cujo prefixo coincide. Os anteriores contam como feitos. -1 se nenhum.
export function currentStep(def: JourneyDef, pathname: string | null) {
	if (!pathname) return -1;
	let found = -1;
	def.steps.forEach((step, index) => {
		if (step.match?.some((prefix) => onPath(pathname, prefix))) found = index;
	});
	return found;
}

// Destino de um passo na página actual: numa ficha, a âncora da própria ficha.
export function stepTarget(step: JourneyStep, pathname: string | null): JourneyTarget {
	return step.onProgramme && isProgrammePath(pathname) ? { href: step.onProgramme } : step.target;
}
