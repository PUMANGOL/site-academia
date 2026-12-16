import { contacts, mailtoHref, phoneHref, whatsappHref } from "@/app/data/contacts";
import { journeyList, journeys, type IntentId, type Journey, type JourneyWho } from "@/app/components/journey/journeys";
import type { Locale } from "@/app/i18n/messages";
import type { AudienceLevel, OfferType } from "@/db/schema/types";
import { formatDateRange, formatPrice } from "@/lib/i18n-content";
import { AREA_SLUGS, AUDIENCE_LEVELS, catalogHref, type AreaSlug } from "@/lib/programme-meta";
import { findFaq, type Topic } from "./engine";
import type { AssistantFacts, FaqFact, ProgrammeFact, TextFact } from "./types";

// Respostas do assistente. Cada resposta junta frases de ligação (copy.ts) a
// factos lidos em tempo de execução: os programas publicados, as perguntas
// frequentes e os passos dos blocos publicados (app/actions/assistant.ts), os
// textos do site (messages.ts) e os contactos (app/data/contacts.ts).
// Nada aqui inventa números, datas, valores, contactos nem certificações.

export type AssistantLeadKind = "conversation" | "catalogue" | "proposal";

export type Part =
	| { t: "p"; text: string; strong?: boolean }
	| { t: "rows"; rows: { label: string; value: string; href?: string }[] }
	| { t: "items"; items: { title: string; meta?: string; href?: string }[] }
	| { t: "steps"; items: { title: string; text: string }[] }
	| { t: "links"; links: { label: string; href: string }[] };

export type Act =
	| { a: "who"; who: JourneyWho }
	| { a: "question" }
	| { a: "continue" }
	| { a: "change" }
	| { a: "intent"; intent: IntentId }
	| { a: "area"; area: AreaSlug | null }
	| { a: "level"; level: AudienceLevel }
	| { a: "topic"; topic: Topic }
	| { a: "steps" }
	| { a: "lead"; kind: AssistantLeadKind }
	| { a: "dialog"; kind: "brochure" | "enrolment" | "interest"; slug: string }
	| { a: "link"; href: string };

export type Option = { label: string; act: Act; primary?: boolean };

export type Reply = {
	parts: Part[];
	options: Option[];
	// Programas de que a conversa passa a falar (para "e quanto custa?").
	focus?: string[];
	// Sem resposta publicada (para a medição).
	unanswered?: boolean;
};

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export type Ctx = {
	locale: Locale;
	t: Translate;
	say: Translate;
	facts: AssistantFacts | null;
	factsError: "rate_limited" | "failed" | null;
	journey: Journey;
	// Programa da página aberta (ficha /courses/…), se estiver publicado.
	page: ProgrammeFact | null;
	// Programas de que a conversa está a falar.
	focus: ProgrammeFact[];
};

// ---------- Peças ----------
const p = (text: string, strong?: boolean): Part => ({ t: "p", text, ...(strong ? { strong } : {}) });

export const pick = (text: TextFact, locale: Locale) => (text[locale] || text.pt).trim();

const areaName = (ctx: Ctx, area: AreaSlug) => ctx.t(`areas.${area}.name`);

function editionText(ctx: Ctx, programme: ProgrammeFact) {
	return programme.start
		? ctx.t("programme.nextEdition", { date: formatDateRange(programme.start, programme.end, ctx.locale) })
		: ctx.say("answers.noEdition");
}

function item(ctx: Ctx, programme: ProgrammeFact, withArea = true) {
	const meta = [
		withArea && programme.area ? areaName(ctx, programme.area) : "",
		ctx.t(`offer.${programme.offer}.short`),
		editionText(ctx, programme),
	].filter(Boolean);
	return { title: pick(programme.title, ctx.locale), meta: meta.join(" · "), href: `/courses/${programme.slug}` };
}

const items = (ctx: Ctx, list: ProgrammeFact[], withArea = true): Part => ({
	t: "items",
	items: list.map((programme) => item(ctx, programme, withArea)),
});

// Os programas em destaque primeiro; o resto pela ordem do catálogo.
const featuredFirst = (list: ProgrammeFact[]) => [...list.filter((x) => x.featured), ...list.filter((x) => !x.featured)];

function priceText(ctx: Ctx, programme: ProgrammeFact) {
	if (programme.free) return ctx.t("ficha.supportFree").replace(/\.$/, "");
	if (programme.onRequest) return ctx.say("answers.onRequest");
	return formatPrice(programme.price, programme.currency);
}

// O mesmo critério da ficha: programas sob consulta mostram todos os formatos.
function formatText(ctx: Ctx, programme: ProgrammeFact) {
	if (programme.onRequest) return ctx.t("courses.formats");
	return ctx.t(programme.modality === "online" ? "courseDetails.modalityOnline" : "courseDetails.modalityInPerson");
}

// A regra da ficha: executivo -> brochura; técnico com edição -> inscrição; sem edição -> aviso.
function enrolKind(programme: ProgrammeFact): "brochure" | "enrolment" | "interest" {
	if (programme.offer === "executive") return "brochure";
	return programme.start ? "enrolment" : "interest";
}

// ---------- Opções ----------
const consultant = (ctx: Ctx, primary = false): Option => ({
	label: ctx.say("panel.consultant"),
	act: { a: "lead", kind: "conversation" },
	primary,
});
const proposal = (ctx: Ctx, primary = true): Option => ({
	label: ctx.t("lead.proposal.title"),
	act: { a: "lead", kind: "proposal" },
	primary,
});
const catalogueLead = (ctx: Ctx, primary = false): Option => ({
	label: ctx.t("lead.catalogue.title"),
	act: { a: "lead", kind: "catalogue" },
	primary,
});
const link = (label: string, href: string): Option => ({ label, act: { a: "link", href } });
const topic = (ctx: Ctx, id: Topic, label?: string): Option => ({
	label: label ?? ctx.say(`topics.${id}`),
	act: { a: "topic", topic: id },
});
const TOPIC_CHIPS: Topic[] = ["what", "dates", "location", "price", "enrol", "catalogue"];
const topicChips = (ctx: Ctx) => TOPIC_CHIPS.map((id) => topic(ctx, id));

// A oferta segue o perfil: empresas pedem proposta, pessoas falam com um consultor.
const nextStep = (ctx: Ctx) => (ctx.journey.who === "company" ? proposal(ctx) : consultant(ctx, true));

// Sem factos (a carregar, com falha ou sem programas): dizer que não se
// consegue consultar agora, nunca "não há" nem um valor geral.
function unavailable(ctx: Ctx, key: string): Reply {
	return {
		parts: [p(ctx.say(ctx.factsError === "rate_limited" ? "answers.limited" : key))],
		options: [consultant(ctx, true)],
		unanswered: true,
	};
}

const offline = (ctx: Ctx) => unavailable(ctx, "answers.offline");

// Uma pergunta frequente publicada mostra-se sempre com a sua pergunta: a
// resposta ("Não nesta fase.") só se percebe junto dela.
const faqParts = (ctx: Ctx, faq: FaqFact): Part[] => [p(pick(faq.q, ctx.locale), true), p(pick(faq.a, ctx.locale))];

// Sem edição marcada, a frase segue a acção que a ficha oferece: aviso da
// próxima edição nos técnicos; brochura ou consultor nos executivos; nos
// gratuitos (que não têm aviso), o consultor.
function noEditionText(ctx: Ctx, programme: ProgrammeFact) {
	const title = pick(programme.title, ctx.locale);
	if (programme.offer === "executive") return ctx.say("answers.dateNoneExecutive", { title });
	if (programme.free) return ctx.say("answers.dateNoneAsk", { title });
	return ctx.say("answers.dateNoneOne", { title });
}

// Programas de que a pergunta fala: os que menciona, o da página aberta ou os
// da conversa.
function subjects(ctx: Ctx, mentioned: ProgrammeFact[]) {
	if (mentioned.length) return mentioned;
	if (ctx.page) return [ctx.page];
	return ctx.focus;
}

function byslug(ctx: Ctx, slug: string) {
	return ctx.facts?.programmes.find((programme) => programme.slug === slug) ?? null;
}

// Perguntas frequentes publicadas; sem resposta do servidor, os textos por
// omissão do bloco (faq.q1…q5 de messages.ts).
function faqList(ctx: Ctx): FaqFact[] {
	if (ctx.facts?.faq.length) return ctx.facts.faq;
	return [1, 2, 3, 4, 5].map((n) => ({
		q: { pt: ctx.t(`faq.q${n}`), en: ctx.t(`faq.q${n}`) },
		a: { pt: ctx.t(`faq.a${n}`), en: ctx.t(`faq.a${n}`) },
	}));
}

// Passos publicados (bloco forCompanies); sem resposta do servidor, os textos por omissão.
function stepsList(ctx: Ctx) {
	const list = ctx.facts?.steps.length
		? ctx.facts.steps.map((step) => ({ title: pick(step.title, ctx.locale), text: pick(step.text, ctx.locale) }))
		: [1, 2, 3, 4].map((n) => ({ title: ctx.t(`empresas.s${n}Title`), text: ctx.t(`empresas.s${n}Text`) }));
	return list.filter((step) => step.title);
}

// Acção de pedido de um programa: na própria ficha abre o diálogo normal; fora
// dela, leva à caixa de acções da ficha.
function programmeAction(ctx: Ctx, programme: ProgrammeFact): Option {
	const onPage = ctx.page?.slug === programme.slug;
	if (onPage && !programme.free) {
		const kind = enrolKind(programme);
		return { label: ctx.t(`ficha.cta.${kind}`), act: { a: "dialog", kind, slug: programme.slug }, primary: true };
	}
	return link(ctx.say("answers.goTo"), `/courses/${programme.slug}#pedido`);
}

// ---------- Início ----------
export function startReply(ctx: Ctx): Reply {
	if (ctx.page) {
		return {
			parts: [p(ctx.say("start.onProgramme", { title: pick(ctx.page.title, ctx.locale) }))],
			options: [
				topic(ctx, "dates", ctx.t("ficha.nextEdition")),
				topic(ctx, "price"),
				topic(ctx, "enrol"),
				{ label: ctx.say("start.question"), act: { a: "question" } },
			],
			focus: [ctx.page.slug],
		};
	}
	const { who, intent } = ctx.journey;
	if (who) {
		const route = [ctx.say(`who.${who}`), intent ? ctx.t(`journey.intents.${intent}.title`) : ""]
			.filter(Boolean)
			.join(" · ");
		return {
			parts: [p(ctx.say("start.remembered", { route }))],
			options: [
				{ label: ctx.say("start.continue"), act: { a: "continue" } },
				{ label: ctx.say("start.change"), act: { a: "change" } },
				{ label: ctx.say("start.question"), act: { a: "question" } },
			],
		};
	}
	return askWho(ctx);
}

export function askWho(ctx: Ctx): Reply {
	return {
		parts: [p(ctx.say("start.askWho"))],
		options: [
			{ label: ctx.say("who.company"), act: { a: "who", who: "company" } },
			{ label: ctx.say("who.person"), act: { a: "who", who: "person" } },
			{ label: ctx.say("start.question"), act: { a: "question" } },
		],
	};
}

export function questionReply(ctx: Ctx): Reply {
	return { parts: [p(ctx.say("topics.ask"))], options: topicChips(ctx) };
}

// ---------- Percursos ----------
export function whoReply(ctx: Ctx, who: JourneyWho): Reply {
	const intents = journeyList(who).map((def) => ({
		label: ctx.t(`journey.intents.${def.id}.title`),
		act: { a: "intent", intent: def.id } as Act,
	}));
	return { parts: [p(ctx.say(who === "company" ? "company.ask" : "person.ask"))], options: intents };
}

function areaOptions(ctx: Ctx, areas: readonly AreaSlug[], keep: AreaSlug | null, otherLabel: string): Option[] {
	const ordered = keep ? [keep, ...areas.filter((area) => area !== keep)] : [...areas];
	return [
		...ordered.map((area) => ({
			label: area === keep ? ctx.say("area.keep") : areaName(ctx, area),
			act: { a: "area", area } as Act,
		})),
		{ label: otherLabel, act: { a: "area", area: null } },
	];
}

function levelOptions(ctx: Ctx, keep: AudienceLevel | null): Option[] {
	return AUDIENCE_LEVELS.filter((level) => level !== keep).map((level) => ({
		label: `${ctx.t(`levels.${level}.name`)} · ${ctx.t(`levels.${level}.audience`)}`,
		act: { a: "level", level },
	}));
}

// Áreas com programas técnicos publicados (ou todas, sem dados).
function technicalAreas(ctx: Ctx) {
	if (!ctx.facts?.programmes.length) return [...AREA_SLUGS];
	return AREA_SLUGS.filter((area) => ctx.facts!.programmes.some((x) => x.offer === "technical" && x.area === area));
}

export function intentReply(ctx: Ctx, intent: IntentId): Reply {
	const facts = ctx.facts;
	switch (intent) {
		case "need": {
			const keep = ctx.journey.area;
			return {
				parts: [p(keep ? ctx.say("area.confirm", { area: areaName(ctx, keep) }) : ctx.say("area.ask"))],
				options: areaOptions(ctx, AREA_SLUGS, keep, ctx.say("area.other")),
			};
		}
		case "diagnostic":
			return {
				parts: [p(ctx.t("companies.diagnosticLead"))],
				options: [
					{ label: ctx.t("companies.diagnosticCta"), act: { a: "lead", kind: "conversation" }, primary: true },
					topic(ctx, "what", ctx.say("route.areas")),
				],
			};
		case "compare": {
			if (!facts?.programmes.length) return offline(ctx);
			const areas = Object.values(facts.areas).filter((count) => (count ?? 0) > 0).length;
			return {
				parts: [p(ctx.say("route.compare", { count: facts.programmes.length, areas }))],
				options: [catalogueLead(ctx, true), link(ctx.say("route.filter"), "/catalogo"), proposal(ctx, false)],
			};
		}
		case "approve":
			return {
				parts: [p(ctx.say("route.approve")), { t: "steps", items: stepsList(ctx) }],
				options: [consultant(ctx, true), link(ctx.say("answers.catalogue"), "/catalogo")],
			};
		case "executive":
			if (ctx.journey.level) return levelReply(ctx, ctx.journey.level);
			return { parts: [p(ctx.say("person.askLevel"))], options: levelOptions(ctx, null) };
		case "technical": {
			const keep = ctx.journey.area && technicalAreas(ctx).includes(ctx.journey.area) ? ctx.journey.area : null;
			if (keep) return technicalReply(ctx, keep);
			return {
				parts: [p(ctx.say("person.askArea"))],
				options: areaOptions(ctx, technicalAreas(ctx), null, ctx.say("person.anyArea")),
			};
		}
	}
}

// Programas executivos para um nível.
export function levelReply(ctx: Ctx, level: AudienceLevel): Reply {
	const facts = ctx.facts;
	if (!facts?.programmes.length) return offline(ctx);
	const executive = featuredFirst(facts.programmes.filter((x) => x.offer === "executive"));
	const forLevel = executive.filter((x) => x.levels.includes(level));
	const list = (forLevel.length ? forLevel : executive).slice(0, 4);
	if (!list.length) return offline(ctx);
	return {
		parts: [p(ctx.say(forLevel.length ? "person.found" : "person.nearest")), items(ctx, list)],
		options: [
			consultant(ctx, true),
			link(ctx.say("person.allExecutive"), catalogHref({ offer: "executive", level: forLevel.length ? level : undefined })),
			...levelOptions(ctx, level),
		],
		focus: list.map((x) => x.slug),
	};
}

// Formação técnica numa área (ou em todas).
export function technicalReply(ctx: Ctx, area: AreaSlug | null): Reply {
	const facts = ctx.facts;
	if (!facts?.programmes.length) return offline(ctx);
	const technical = facts.programmes.filter((x) => x.offer === "technical");
	// Com edição marcada primeiro: é o que se pode pedir já.
	const sorted = [...technical.filter((x) => x.start), ...technical.filter((x) => !x.start)];
	const inArea = area ? sorted.filter((x) => x.area === area) : sorted;
	const list = (inArea.length ? inArea : sorted).slice(0, 4);
	if (!list.length) return offline(ctx);
	return {
		parts: [p(ctx.say(inArea.length ? "person.found" : "person.nearest")), items(ctx, list, !area)],
		options: [
			topic(ctx, "enrol"),
			link(ctx.say("person.allTechnical"), catalogHref({ offer: "technical", area: inArea.length && area ? area : undefined })),
			consultant(ctx),
		],
		focus: list.map((x) => x.slug),
	};
}

// Programas de uma área (pedido de proposta para empresas; lista para os outros).
export function areaReply(ctx: Ctx, area: AreaSlug | null): Reply {
	const facts = ctx.facts;
	if (ctx.journey.intent === "technical") return technicalReply(ctx, area);
	if (!area) {
		if (!facts?.programmes.length) return offline(ctx);
		return {
			parts: [p(ctx.say("area.general")), areaRows(ctx, facts)],
			options: [nextStep(ctx), ...areaPick(ctx, facts)],
		};
	}
	if (!facts?.programmes.length) return offline(ctx);
	const inArea = featuredFirst(facts.programmes.filter((x) => x.area === area));
	const name = areaName(ctx, area);
	if (!inArea.length) {
		return { parts: [p(ctx.say("area.none", { area: name }))], options: [nextStep(ctx)] };
	}
	const company = ctx.journey.who === "company";
	const list = inArea.slice(0, 3);
	const parts: Part[] = [
		p(inArea.length === 1 ? ctx.say("area.countOne", { area: name }) : ctx.say("area.count", { area: name, count: inArea.length })),
		items(ctx, list, false),
		{
			t: "links",
			links: [
				{
					label: inArea.length === 1 ? ctx.say("area.allOne") : ctx.say("area.all", { count: inArea.length }),
					href: catalogHref({ area }),
				},
			],
		},
	];
	if (company) parts.push(p(ctx.say("area.offer")));
	return {
		parts,
		options: company
			? [proposal(ctx), { label: ctx.say("route.how"), act: { a: "steps" } }, consultant(ctx)]
			: [consultant(ctx, true), topic(ctx, "enrol"), topic(ctx, "dates")],
		focus: list.map((x) => x.slug),
	};
}

function areaRows(ctx: Ctx, facts: AssistantFacts): Part {
	return {
		t: "rows",
		rows: AREA_SLUGS.filter((area) => (facts.areas[area] ?? 0) > 0).map((area) => {
			const count = facts.areas[area] ?? 0;
			return {
				label: areaName(ctx, area),
				value: count === 1 ? ctx.say("answers.countOne") : ctx.say("answers.count", { count }),
				href: catalogHref({ area }),
			};
		}),
	};
}

function areaPick(ctx: Ctx, facts: AssistantFacts): Option[] {
	return AREA_SLUGS.filter((area) => (facts.areas[area] ?? 0) > 0).map((area) => ({
		label: areaName(ctx, area),
		act: { a: "area", area },
	}));
}

// Programas de um tipo de oferta ("programas executivos").
export function offerReply(ctx: Ctx, offer: OfferType): Reply {
	if (offer === "technical") return technicalReply(ctx, null);
	const facts = ctx.facts;
	if (!facts?.programmes.length) return offline(ctx);
	const list = featuredFirst(facts.programmes.filter((x) => x.offer === offer)).slice(0, 4);
	if (!list.length) return offline(ctx);
	return {
		parts: [p(ctx.say("person.found")), items(ctx, list)],
		options: [consultant(ctx, true), link(ctx.say("person.allExecutive"), catalogHref({ offer }))],
		focus: list.map((x) => x.slug),
	};
}

export function stepsReply(ctx: Ctx): Reply {
	return {
		parts: [p(ctx.say("answers.companies")), { t: "steps", items: stepsList(ctx) }],
		options: [proposal(ctx), link(ctx.t("offers.o1Link"), "/parceiros")],
	};
}

// ---------- Perguntas ----------
export function topicReply(ctx: Ctx, id: Topic, mentioned: ProgrammeFact[]): Reply {
	const facts = ctx.facts;
	const about = subjects(ctx, mentioned);
	switch (id) {
		case "what":
			if (!facts?.programmes.length) return offline(ctx);
			return {
				parts: [p(ctx.say("answers.what", { count: facts.programmes.length })), areaRows(ctx, facts), p(ctx.say("answers.whatPick"))],
				options: [...areaPick(ctx, facts), link(ctx.say("answers.catalogue"), "/catalogo")],
			};

		case "dates": {
			if (about.length) {
				const one = about.length === 1 ? about[0] : null;
				return {
					parts: about.map((x) =>
						p(
							x.start
								? ctx.say("answers.dateOne", {
										title: pick(x.title, ctx.locale),
										date: formatDateRange(x.start, x.end, ctx.locale),
									})
								: noEditionText(ctx, x)
						)
					),
					options: one ? [programmeAction(ctx, one), consultant(ctx)] : [consultant(ctx)],
					focus: about.map((x) => x.slug),
				};
			}
			if (!facts?.programmes.length) return offline(ctx);
			const upcoming = facts.editions.map((slug) => byslug(ctx, slug)).filter((x): x is ProgrammeFact => Boolean(x));
			if (!upcoming.length) {
				// O texto publicado sobre novas edições (faq.a4) distingue técnicos e executivos.
				const faq = findFaq(faqList(ctx), ["edicao", "edicoes", "edition", "editions"]);
				return {
					parts: [p(ctx.say("answers.datesNone")), ...(faq ? faqParts(ctx, faq) : [p(ctx.t("faq.a4"))])],
					options: [link(ctx.say("answers.catalogue"), "/catalogo"), consultant(ctx)],
				};
			}
			const list = upcoming.slice(0, 5);
			return {
				parts: [p(ctx.say("answers.dates")), items(ctx, list)],
				options: [link(ctx.say("answers.catalogue"), "/catalogo"), consultant(ctx)],
				focus: list.map((x) => x.slug),
			};
		}

		case "price": {
			if (about.length) {
				const onRequest = about.some((x) => x.onRequest);
				return {
					parts: about.map((x) => p(ctx.say("answers.priceOne", { title: pick(x.title, ctx.locale), price: priceText(ctx, x) }))),
					options: onRequest ? [nextStep(ctx)] : about.length === 1 ? [programmeAction(ctx, about[0])] : [],
					focus: about.map((x) => x.slug),
				};
			}
			// Sem dados não se generaliza: há programas gratuitos e com valor publicado.
			if (!facts?.programmes.length) return unavailable(ctx, "answers.priceOffline");
			// "Sob consulta" só quando os dados chegaram e todos os programas publicados o estão.
			if (facts.programmes.every((x) => x.onRequest)) {
				return { parts: [p(ctx.say("answers.price"))], options: [nextStep(ctx)] };
			}
			return { parts: [p(ctx.say("answers.priceAsk"))], options: [link(ctx.say("answers.catalogue"), "/catalogo")] };
		}

		case "enrol": {
			if (about.length === 1) {
				const one = about[0];
				const parts: Part[] = [p(ctx.say("answers.enrolOne", { title: pick(one.title, ctx.locale) }))];
				parts.push(p(one.free ? ctx.t("ficha.supportFree") : ctx.t(`ficha.cta.${enrolKind(one)}`), true));
				if (!one.free && enrolKind(one) === "enrolment") parts.push(p(ctx.t("ficha.support.enrolment")));
				return { parts, options: [programmeAction(ctx, one), consultant(ctx)], focus: [one.slug] };
			}
			return {
				parts: [
					p(ctx.say("answers.enrol")),
					{
						t: "rows",
						rows: [
							{ label: ctx.t("offer.executive.name"), value: `${ctx.t("ficha.cta.brochure")} · ${ctx.t("ficha.cta.conversation")}` },
							{ label: `${ctx.t("offer.technical.name")}, ${ctx.say("answers.withEdition")}`, value: ctx.t("ficha.cta.enrolment") },
							{ label: `${ctx.t("offer.technical.name")}, ${ctx.say("answers.withoutEdition")}`, value: ctx.t("ficha.cta.interest") },
						],
					},
					p(ctx.t("ficha.support.enrolment")),
				],
				options: about.length
					? about.map((x) => link(pick(x.title, ctx.locale), `/courses/${x.slug}#pedido`))
					: [link(ctx.say("answers.catalogue"), "/catalogo"), consultant(ctx)],
			};
		}

		case "certification":
			return { parts: [p(ctx.say("answers.certification"))], options: [catalogueLead(ctx), consultant(ctx)], unanswered: true };

		case "payment": {
			// A pergunta publicada ("Há pagamento online?") vai antes da resposta;
			// outras formas de pagamento (Multicaixa, prestações) não estão publicadas.
			const faq = findFaq(faqList(ctx), ["pagamento", "pagamentos", "payment", "payments", "pagar", "pay"]);
			return faq
				? { parts: [...faqParts(ctx, faq), p(ctx.say("answers.paymentOther"))], options: [consultant(ctx, true)] }
				: { parts: [p(ctx.say("answers.payment"))], options: [consultant(ctx, true)], unanswered: true };
		}

		case "response": {
			const faq = findFaq(faqList(ctx), ["resposta", "responder", "respondem", "reply", "response", "respond"]);
			return { parts: faq ? faqParts(ctx, faq) : [p(ctx.t("lead.promise"))], options: [consultant(ctx)] };
		}

		case "format":
			if (about.length) {
				return {
					parts: about.map((x) => p(ctx.say("answers.formatOne", { title: pick(x.title, ctx.locale), format: formatText(ctx, x) }))),
					options: [],
					focus: about.map((x) => x.slug),
				};
			}
			return {
				parts: [{ t: "rows", rows: [{ label: ctx.say("answers.formats"), value: ctx.t("courses.formats") }] }],
				options: [link(ctx.say("answers.catalogue"), "/catalogo")],
			};

		case "duration":
			if (about.length) {
				return {
					parts: about.map((x) =>
						p(
							x.hours
								? ctx.say("answers.durationOne", { title: pick(x.title, ctx.locale), hours: ctx.t("courses.hours", { count: x.hours }) })
								: ctx.say("answers.durationNone", { title: pick(x.title, ctx.locale) })
						)
					),
					options: [],
					focus: about.map((x) => x.slug),
				};
			}
			return { parts: [p(ctx.say("answers.duration"))], options: [link(ctx.say("answers.catalogue"), "/catalogo")] };

		case "location":
			return {
				parts: [
					p(ctx.say("answers.location")),
					{
						t: "rows",
						rows: [
							{ label: ctx.t("contact.address"), value: ctx.t("contact.addressValue") },
							{ label: ctx.say("answers.formats"), value: ctx.t("courses.formats") },
						],
					},
					{ t: "links", links: [{ label: ctx.say("answers.contactsLink"), href: "/contact" }] },
				],
				options: [],
			};

		case "hours":
		case "contacts": {
			// Só os canais publicados: um contacto vazio não se menciona.
			const channels = [
				contacts.email ? { label: ctx.t("contact.email"), value: contacts.email, href: mailtoHref } : null,
				contacts.phone && phoneHref ? { label: ctx.t("contact.phone"), value: contacts.phone, href: phoneHref } : null,
				whatsappHref ? { label: "WhatsApp", value: contacts.whatsapp, href: whatsappHref } : null,
			].filter((row): row is { label: string; value: string; href: string } => Boolean(row));
			const hours = { label: ctx.t("contact.hours"), value: ctx.t("contact.hoursValue") };
			const rows = id === "hours" ? [hours, ...channels] : [...channels, hours];
			return {
				parts: [p(channels.length || id === "hours" ? ctx.say("answers.contacts") : ctx.say("answers.contactsAsk")), { t: "rows", rows }],
				options: [consultant(ctx, true)],
			};
		}

		case "catalogue":
			return {
				parts: [p(ctx.say("answers.catalogueOffer"))],
				options: [catalogueLead(ctx, true), link(ctx.say("answers.catalogue"), "/catalogo")],
			};

		case "companies":
			return stepsReply(ctx);

		case "trainers":
			// Só ao nível geral: nunca se atribuem formadores a programas.
			return { parts: [p(ctx.say("answers.trainers"))], options: [link(ctx.t("trainersHome.cta"), "/instructors")] };

		case "partnership":
			return {
				parts: [
					p(ctx.t("academia.novaText")),
					{
						t: "links",
						links: [
							{ label: ctx.say("answers.about"), href: "/about" },
							{ label: ctx.say("answers.forCompanies"), href: "/parceiros" },
						],
					},
				],
				options: [],
			};

		case "person":
			return { parts: [p(ctx.say("answers.person"))], options: [consultant(ctx, true)] };

		case "jobs":
			return {
				parts: [p(ctx.say("answers.jobs")), ...(contacts.email ? [p(ctx.say("answers.jobsEmail", { email: contacts.email }))] : [])],
				options: [],
				unanswered: true,
			};

		case "greeting":
			return { parts: [p(ctx.say("answers.greeting"))], options: topicChips(ctx) };

		case "thanks":
			return { parts: [p(ctx.say("answers.thanks"))], options: [] };

		case "consultant":
			return {
				parts: [p(ctx.say("answers.consultant"))],
				options: [{ label: ctx.t("lead.conversation.submit"), act: { a: "lead", kind: "conversation" }, primary: true }],
			};
	}
}

export function faqReply(ctx: Ctx, faq: FaqFact): Reply {
	return { parts: faqParts(ctx, faq), options: [] };
}

// Escolhas cuja resposta usa os factos publicados (programas, perguntas
// frequentes, passos): o painel espera por eles antes de responder.
export const needsFacts = (act: Act) =>
	act.a === "continue" || act.a === "intent" || act.a === "area" || act.a === "level" || act.a === "topic" || act.a === "steps";

// Resposta a uma resposta rápida. O contexto já leva a jornada com a escolha
// feita (perfil, situação, área, nível). null: a escolha não tem resposta no
// registo (ligação, diálogo, pedido).
export function choiceReply(ctx: Ctx, act: Act): Reply | null {
	switch (act.a) {
		case "who":
			return whoReply(ctx, act.who);
		case "question":
			return questionReply(ctx);
		case "continue": {
			const { intent, who } = ctx.journey;
			return intent ? intentReply(ctx, intent) : who ? whoReply(ctx, who) : askWho(ctx);
		}
		case "change":
			return askWho(ctx);
		case "intent":
			return intentReply(ctx, act.intent);
		case "area":
			return areaReply(ctx, act.area);
		case "level":
			return levelReply(ctx, act.level);
		case "topic":
			return topicReply(ctx, act.topic, []);
		case "steps":
			return stepsReply(ctx);
		default:
			return null;
	}
}

export function searchReply(ctx: Ctx, found: ProgrammeFact[]): Reply {
	return {
		parts: [p(ctx.say(found.length === 1 ? "answers.foundOne" : "answers.found")), items(ctx, found)],
		options: found.length === 1 ? [topic(ctx, "dates", ctx.t("ficha.nextEdition")), topic(ctx, "price"), consultant(ctx)] : [consultant(ctx)],
		focus: found.map((x) => x.slug),
	};
}

// Duas respostas de recurso diferentes, alternadas; ambas com o consultor.
export function fallbackReply(ctx: Ctx, count: number): Reply {
	return count % 2 === 0
		? { parts: [p(ctx.say("answers.fallback1"))], options: [consultant(ctx, true), ...topicChips(ctx).slice(0, 3)], unanswered: true }
		: { parts: [p(ctx.say("answers.fallback2")), p(ctx.t("lead.promise"))], options: [consultant(ctx, true)], unanswered: true };
}

export function errorReply(ctx: Ctx, code: "rate_limited" | "failed" | "invalid"): Reply {
	return {
		parts: [p(ctx.say(code === "rate_limited" ? "answers.limited" : "answers.error"))],
		options: [consultant(ctx, true)],
		unanswered: true,
	};
}

// Tema que segue com um pedido feito na conversa: o título exacto (em
// português) do programa de que se fala, o tema do percurso, ou o tema geral.
export const GENERAL_TOPIC = "Assistente virtual: pergunta geral";

export function leadProgramme(ctx: Ctx): { value: string; label: string } {
	const one = ctx.page ?? (ctx.focus.length === 1 ? ctx.focus[0] : null);
	if (one) return { value: one.title.pt.trim(), label: pick(one.title, ctx.locale) };
	if (ctx.journey.intent) {
		return { value: journeys[ctx.journey.intent].label, label: ctx.t(`journey.intents.${ctx.journey.intent}.title`) };
	}
	return { value: GENERAL_TOPIC, label: ctx.say("lead.general") };
}
