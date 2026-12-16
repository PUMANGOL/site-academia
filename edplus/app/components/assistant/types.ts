import type { AudienceLevel, CourseModality, OfferType } from "@/db/schema/types";
import type { AreaSlug } from "@/lib/programme-meta";

// Tipos partilhados entre o painel do assistente (navegador) e as acções de
// servidor de app/actions/assistant.ts. Só dados públicos do site: nenhum
// formador, aluno, contacto ou pedido.

export type TextFact = { pt: string; en: string };

// Um programa publicado, com o que o assistente pode dizer dele.
export type ProgrammeFact = {
	slug: string;
	title: TextFact;
	area: AreaSlug | null;
	offer: OfferType;
	levels: AudienceLevel[];
	// Próxima edição (AAAA-MM-DD), já filtrada pelo servidor: null = sem edição marcada.
	start: string | null;
	end: string | null;
	hours: number | null;
	modality: CourseModality;
	// getCoursePricing: gratuito, sob consulta ou valor publicado.
	free: boolean;
	onRequest: boolean;
	price: number;
	currency: string;
	featured: boolean;
};

export type FaqFact = { q: TextFact; a: TextFact };
export type StepFact = { title: TextFact; text: TextFact };

export type AssistantFacts = {
	programmes: ProgrammeFact[];
	// Programas publicados por área.
	areas: Partial<Record<AreaSlug, number>>;
	// Slugs dos programas com edição marcada, da mais próxima para a mais distante.
	editions: string[];
	// Perguntas frequentes e passos dos blocos publicados (ou os textos por omissão).
	faq: FaqFact[];
	steps: StepFact[];
};

export type FactsResult = { ok: true; facts: AssistantFacts } | { ok: false; code: "rate_limited" | "failed" };

export type SearchResult =
	| { ok: true; programmes: ProgrammeFact[] }
	| { ok: false; code: "rate_limited" | "invalid" | "failed" };
