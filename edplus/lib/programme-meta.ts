import type { AudienceLevel, OfferType, SkillLevel } from "@/db/schema/types";

// Etiquetas do catálogo usadas pelo site: tipo de oferta, nível de
// responsabilidade e área. Alimentam os filtros, as fichas e o orientador.

export const AUDIENCE_LEVELS: AudienceLevel[] = ["decide", "manage", "execute"];
export const OFFER_TYPES: OfferType[] = ["executive", "technical"];

// As cinco áreas do Catálogo 2026 (slug das categorias).
export const AREA_SLUGS = ["hsse", "lideranca", "atendimento", "gestao", "tecnologia"] as const;
export type AreaSlug = (typeof AREA_SLUGS)[number];

export function isAudienceLevel(value: unknown): value is AudienceLevel {
	return AUDIENCE_LEVELS.includes(value as AudienceLevel);
}

export function isOfferType(value: unknown): value is OfferType {
	return OFFER_TYPES.includes(value as OfferType);
}

export function isAreaSlug(value: unknown): value is AreaSlug {
	return AREA_SLUGS.includes(value as AreaSlug);
}

// Área principal de um programa, a partir das suas categorias.
export function areaOf(categorySlugs: string[]): AreaSlug | null {
	return categorySlugs.find(isAreaSlug) ?? null;
}

// Ponto de partida quando um programa ainda não foi classificado no backoffice.
// A migração 0010 aplica a mesma regra aos programas já existentes.
export function defaultAudience(
	categorySlug: string,
	skillLevel: SkillLevel
): { offerType: OfferType; audienceLevels: AudienceLevel[] } {
	if (categorySlug === "lideranca" || categorySlug === "gestao") {
		return {
			offerType: "executive",
			audienceLevels:
				skillLevel === "advanced"
					? ["decide", "manage"]
					: skillLevel === "intermediate"
						? ["manage"]
						: ["manage", "execute"],
		};
	}
	return {
		offerType: "technical",
		audienceLevels: skillLevel === "beginner" ? ["execute"] : ["manage", "execute"],
	};
}

// As imagens genéricas do modelo não dizem respeito a nenhum programa: nesses
// casos o site mostra a capa gráfica da área. Só conta como fotografia própria
// a que foi carregada no backoffice (ou um endereço externo).
export function hasOwnPhoto(imageUrl: string | null | undefined) {
	if (!imageUrl) return false;
	return imageUrl.startsWith("/media/") || /^https?:\/\//i.test(imageUrl);
}

// Parâmetros de URL do catálogo, em português.
export const LEVEL_PARAM: Record<string, AudienceLevel> = {
	decidir: "decide",
	gerir: "manage",
	executar: "execute",
};
export const OFFER_PARAM: Record<string, OfferType> = {
	executiva: "executive",
	tecnica: "technical",
};

// Lê um parâmetro do URL só nas chaves próprias do mapa: "constructor" ou
// "__proto__" no URL não podem devolver membros de Object.prototype.
export function fromParam<T>(map: Record<string, T>, value: string): T | "" {
	return Object.hasOwn(map, value) ? map[value] : "";
}

// Ordem fixa dos níveis (decidir, gerir, executar), seja qual for a ordem guardada.
export function sortLevels(levels: readonly AudienceLevel[]): AudienceLevel[] {
	return AUDIENCE_LEVELS.filter((level) => levels.includes(level));
}

export function catalogHref(
	filter: { offer?: OfferType; level?: AudienceLevel; area?: string; q?: string } = {}
) {
	const params = new URLSearchParams();
	if (filter.offer) params.set("oferta", filter.offer === "executive" ? "executiva" : "tecnica");
	if (filter.level) {
		const entry = Object.entries(LEVEL_PARAM).find(([, value]) => value === filter.level);
		if (entry) params.set("nivel", entry[0]);
	}
	if (filter.area) params.set("area", filter.area);
	if (filter.q) params.set("q", filter.q);
	const query = params.toString();
	return query ? `/catalogo?${query}` : "/catalogo";
}

// A descrição do catálogo vem em parágrafos com rótulo ("Objectivos: ...",
// "Conteúdos: ...", "Público-alvo: ..."). A ficha separa-os por secção.
export type DescriptionParts = {
	objectives: string;
	contents: string;
	audience: string;
	rest: string[];
};

const LABELS: { key: "objectives" | "contents" | "audience"; pattern: RegExp }[] = [
	{ key: "objectives", pattern: /^(objectivos?|objetivos?|objectives?)\s*:\s*/i },
	{ key: "contents", pattern: /^(conteúdos?|conteudos?|contents?|programa)\s*:\s*/i },
	{ key: "audience", pattern: /^(público-alvo|publico-alvo|destinatários|audience)\s*:\s*/i },
];

export function splitDescription(description: string): DescriptionParts {
	const parts: DescriptionParts = { objectives: "", contents: "", audience: "", rest: [] };
	const paragraphs = description
		.split(/\n{2,}/)
		.map((item) => item.trim())
		.filter(Boolean);
	for (const paragraph of paragraphs) {
		const label = LABELS.find((item) => item.pattern.test(paragraph));
		if (label && !parts[label.key]) parts[label.key] = paragraph.replace(label.pattern, "");
		else parts.rest.push(paragraph);
	}
	return parts;
}

// Troca o que está entre parênteses por "_" (com o mesmo comprimento), para que
// as vírgulas e conjunções lá dentro não separem itens. null se não fecharem.
function maskBrackets(text: string) {
	let depth = 0;
	let masked = "";
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (char === "(" || char === "[") depth++;
		masked += depth > 0 ? "_" : char;
		if (char === ")" || char === "]") {
			depth--;
			if (depth < 0) return null;
		}
	}
	return depth === 0 ? masked : null;
}

// Corta `text` nos pontos em que `pattern` encontra `masked` (as posições coincidem).
function splitMasked(text: string, masked: string, pattern: RegExp) {
	const parts: { text: string; masked: string }[] = [];
	let start = 0;
	for (const match of masked.matchAll(pattern)) {
		parts.push({ text: text.slice(start, match.index), masked: masked.slice(start, match.index) });
		start = match.index + match[0].length;
	}
	parts.push({ text: text.slice(start), masked: masked.slice(start) });
	return parts;
}

// "Normas de segurança, operação prática e requisitos legais." -> itens de lista.
// Separa nas vírgulas fora de parênteses e na conjunção final da lista ("e"/"and").
// Quando a separação é duvidosa (mais de uma frase, parênteses por fechar ou
// várias conjunções no último troço), mantém a frase inteira.
export function toItems(text: string) {
	const lines = text
		.split("\n")
		.map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
		.filter(Boolean);
	if (lines.length !== 1) return lines;
	const sentence = lines[0].replace(/\.$/, "");
	const masked = maskBrackets(sentence);
	if (masked === null || /[.;:!?]\s/.test(masked)) return lines;
	const segments = splitMasked(sentence, masked, /,\s+/g);
	const last = segments.pop()!;
	// "A, B e C" ou "A, B, and C": só uma conjunção no último troço.
	const tail = splitMasked(last.text, last.masked, /(?:^|\s+)(?:e|and)\s+/g);
	if (tail.length > 2) return lines;
	const items = [...segments, ...tail].map((item) => item.text.trim()).filter(Boolean);
	if (items.length < 3) return lines;
	return items.map((item) => item.charAt(0).toUpperCase() + item.slice(1));
}
