"use server";

import { headers } from "next/headers";
import type { AssistantFacts, FactsResult, FaqFact, ProgrammeFact, SearchResult, StepFact, TextFact } from "@/app/components/assistant/types";
import { getPageBySlug } from "@/db/queries/content";
import { getPublishedCourses, type CourseListItem } from "@/db/queries/courses";
import type { PageBlock } from "@/db/schema/types";
import { getCoursePricing } from "@/lib/i18n-content";
import { blockDefinitionMap, editablePageOrder, editablePages, isLocalized } from "@/lib/page-blocks";
import { AREA_SLUGS, areaOf, type AreaSlug } from "@/lib/programme-meta";
import { normalizeSearch } from "@/lib/search";

// Dados públicos para o assistente virtual ("Falar connosco"): o que o site
// publica neste momento. Nunca devolve dados pessoais (formadores, alunos,
// inscrições, pedidos), só programas publicados, perguntas frequentes e passos.

// Limite simples por IP (por instância do servidor), como em app/actions/leads.ts.
const WINDOW_MS = 5 * 60_000;
const MAX_PER_WINDOW = 80;
const MAX_KEYS = 10_000;
const globalForAssistant = globalThis as unknown as {
	assistantHits?: Map<string, number[]>;
	assistantFacts?: { at: number; facts: AssistantFacts };
};
const hits: Map<string, number[]> = (globalForAssistant.assistantHits ??= new Map());

async function rateLimited() {
	const headerList = await headers();
	const ip = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() || headerList.get("x-real-ip") || "local";
	const now = Date.now();
	const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
	const limited = recent.length >= MAX_PER_WINDOW;
	if (!limited) recent.push(now);
	hits.delete(ip);
	hits.set(ip, recent);
	for (const [key, times] of hits) {
		if (hits.size <= MAX_KEYS && now - (times[times.length - 1] ?? 0) < WINDOW_MS) break;
		hits.delete(key);
	}
	return limited;
}

const text = (value: unknown): TextFact | null => {
	if (!isLocalized(value)) return null;
	const pt = typeof value.pt === "string" ? value.pt.trim() : "";
	const en = typeof value.en === "string" ? value.en.trim() : "";
	if (!pt && !en) return null;
	return { pt: pt || en, en: en || pt };
};

function toFact(course: CourseListItem): ProgrammeFact {
	const pricing = getCoursePricing(course);
	return {
		slug: course.slug,
		title: { pt: course.title.pt.trim() || course.title.en.trim(), en: course.title.en.trim() || course.title.pt.trim() },
		area: areaOf(course.categorySlugs),
		offer: course.offerType,
		levels: course.audienceLevels,
		start: course.startDate,
		end: course.endDate,
		hours: course.durationMinutes ? Math.round(course.durationMinutes / 60) : null,
		modality: course.modality,
		free: pricing.isFree,
		onRequest: pricing.onRequest,
		price: pricing.price,
		currency: course.currency,
		featured: course.isFeatured,
	};
}

// Itens de uma lista de um bloco publicado; lista vazia = os itens por omissão
// do bloco (é o que o site mostra).
function listItems(block: PageBlock, list: string): Record<string, unknown>[] {
	const saved = block.data?.[list];
	if (Array.isArray(saved) && saved.length) return saved as Record<string, unknown>[];
	const def = blockDefinitionMap.get(block.type)?.lists?.find((item) => item.name === list);
	return (def?.defaultItems ?? []) as Record<string, unknown>[];
}

// Blocos publicados de cada página editável; sem base de dados, o layout padrão.
async function publishedBlocks() {
	const pages = await Promise.all(
		editablePageOrder.map(async (slug) => {
			try {
				const page = await getPageBySlug(slug);
				return page?.publishedBlocks ?? editablePages[slug].defaultBlocks;
			} catch {
				return editablePages[slug].defaultBlocks;
			}
		})
	);
	// "Para empresas" primeiro: é lá que estão as perguntas antes de uma proposta e os passos.
	const order = ["partners", "home", "courses", "about", "news"];
	return editablePageOrder
		.map((slug, index) => ({ slug, blocks: pages[index] }))
		.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug))
		.flatMap((page) => (Array.isArray(page.blocks) ? page.blocks : []))
		.filter((block): block is PageBlock => Boolean(block && typeof block === "object" && !block.hidden));
}

async function collectFacts(): Promise<AssistantFacts> {
	const [courses, blocks] = await Promise.all([getPublishedCourses(), publishedBlocks()]);
	const programmes = courses.map(toFact);

	const areas: Partial<Record<AreaSlug, number>> = {};
	for (const area of AREA_SLUGS) {
		const count = programmes.filter((programme) => programme.area === area).length;
		if (count) areas[area] = count;
	}

	const editions = programmes
		.filter((programme) => programme.start)
		.sort((a, b) => (a.start! < b.start! ? -1 : a.start! > b.start! ? 1 : 0))
		.map((programme) => programme.slug);

	const faq: FaqFact[] = [];
	const seen = new Set<string>();
	for (const block of blocks.filter((item) => item.type === "faq")) {
		for (const entry of listItems(block, "items")) {
			const q = text(entry.question);
			const a = text(entry.answer);
			if (!q || !a) continue;
			const key = normalizeSearch(q.pt);
			if (seen.has(key)) continue;
			seen.add(key);
			faq.push({ q, a });
		}
	}

	const stepsBlock = blocks.find((item) => item.type === "forCompanies");
	const steps: StepFact[] = stepsBlock
		? listItems(stepsBlock, "steps").flatMap((entry) => {
				const title = text(entry.title);
				const body = text(entry.text);
				return title ? [{ title, text: body ?? { pt: "", en: "" } }] : [];
			})
		: [];

	return { programmes, areas, editions, faq: faq.slice(0, 30), steps: steps.slice(0, 5) };
}

// Factos publicados: programas (área, oferta, nível, próxima edição, carga
// horária, valor), totais por área, próximas edições, perguntas frequentes e
// passos. Guardados 30 segundos por instância para não repetir as consultas.
// Uma lista de programas vazia não se guarda e conta como falha:
// getPublishedCourses devolve [] quando a base de dados falha, e uma falha
// passageira não pode ficar guardada como "não há programas".
export async function getAssistantFacts(): Promise<FactsResult> {
	if (await rateLimited()) return { ok: false, code: "rate_limited" };
	try {
		const cached = globalForAssistant.assistantFacts;
		if (cached && Date.now() - cached.at < 30_000) return { ok: true, facts: cached.facts };
		const facts = await collectFacts();
		if (!facts.programmes.length) return { ok: false, code: "failed" };
		globalForAssistant.assistantFacts = { at: Date.now(), facts };
		return { ok: true, facts };
	} catch (error) {
		console.error("assistant facts:", error);
		return { ok: false, code: "failed" };
	}
}

const MAX_TERMS = 5;
const MAX_RESULTS = 4;

// Um termo coincide com uma palavra igual (2) ou que começa por ele ("incendio" ->
// "incendios"), ou pela sua raiz quando é comprido ("liderar" -> "lideranca") (1).
function termMatches(term: string, words: readonly string[]) {
	if (words.includes(term)) return 2;
	const root = term.length >= 6 ? term.slice(0, term.length - 2) : term;
	return words.some((word) => word.startsWith(term) || (root !== term && word.startsWith(root))) ? 1 : 0;
}

const wordsOf = (value: string) => normalizeSearch(value).split(/[^a-z0-9]+/).filter(Boolean);

// Pesquisa por termos validados (até 5, só letras) nos programas publicados:
// ordena pelo número de termos encontrados no título e no resumo (basta um) e
// devolve no máximo quatro. Nunca recebe a frase do visitante.
export async function searchAssistantProgrammes(input: unknown): Promise<SearchResult> {
	if (!Array.isArray(input) || input.length === 0 || input.length > MAX_TERMS) return { ok: false, code: "invalid" };
	const terms: string[] = [];
	for (const raw of input) {
		if (typeof raw !== "string") return { ok: false, code: "invalid" };
		const term = normalizeSearch(raw);
		if (!/^[a-z]{2,24}$/.test(term)) return { ok: false, code: "invalid" };
		if (!terms.includes(term)) terms.push(term);
	}
	if (await rateLimited()) return { ok: false, code: "rate_limited" };
	try {
		const courses = await getPublishedCourses();
		// Sem programas é uma falha da base de dados, não "nada encontrado".
		if (!courses.length) return { ok: false, code: "failed" };
		const scored = courses
			.map((course) => {
				const title = wordsOf(`${course.title.pt} ${course.title.en}`);
				const summary = wordsOf(`${course.excerpt.pt} ${course.excerpt.en}`);
				let score = 0;
				let inTitle = 0;
				let exact = 0;
				for (const term of terms) {
					const inT = termMatches(term, title);
					const hit = inT || termMatches(term, summary);
					if (!hit) continue;
					score += 1;
					if (inT) inTitle += 1;
					if (hit === 2) exact += 1;
				}
				return { course, score, inTitle, exact };
			})
			.filter((entry) => entry.score > 0);
		// Havendo palavras iguais ao que foi escrito, os parecidos ficam de fora
		// ("excel" mostra os cursos de Excel, não "Excelência no Atendimento").
		const anyExact = scored.some((entry) => entry.exact > 0);
		const ranked = scored
			.filter((entry) => !anyExact || entry.exact > 0)
			.sort(
				(a, b) =>
					b.score - a.score ||
					b.exact - a.exact ||
					b.inTitle - a.inTitle ||
					Number(b.course.isFeatured) - Number(a.course.isFeatured) ||
					a.course.title.pt.localeCompare(b.course.title.pt, "pt")
			)
			.slice(0, MAX_RESULTS);
		return { ok: true, programmes: ranked.map((entry) => toFact(entry.course)) };
	} catch (error) {
		console.error("assistant search:", error);
		return { ok: false, code: "failed" };
	}
}
