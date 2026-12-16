"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from "react";
import { getAssistantFacts, searchAssistantProgrammes } from "@/app/actions/assistant";
import { submitLead } from "@/app/actions/leads";
import { Arrow } from "@/app/components/ap-icons";
import Foto from "@/app/components/foto";
import { markLeadSent, setJourney, useJourney } from "@/app/components/journey/journey-store";
import { journeys, type Journey } from "@/app/components/journey/journeys";
import { leadFailureMessage, useLead, type LeadFailure } from "@/app/components/lead/lead-provider";
import { contacts } from "@/app/data/contacts";
import { assistente } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";
import { track } from "@/lib/track";
import * as A from "./answers";
import { say as sayIn } from "./copy";
import { plan } from "./engine";
import { createFactsStore, type FactsSnapshot } from "./facts";
import * as F from "./lead-form";
import { closeAssistant, CONVERSATION_KEY, currentOpener, setConversation, useAssistant } from "./store";
import type { SearchResult } from "./types";

// Conversa do assistente virtual. Carrega com next/dynamic quando o painel abre
// pela primeira vez e fica montada (a conversa sobrevive à navegação no site).
// A sessão do navegador guarda o histórico sem nome, e-mail nem telefone: as
// respostas de um pedido nunca se guardam.

type Msg =
	| { id: string; from: "bot"; parts: A.Part[]; stored?: A.Part[] | null }
	| { id: string; from: "me"; text: string; stored?: string | null };

type Conv = {
	// A primeira mensagem (escolha do perfil ou o programa da página) desenha-se
	// com o estado actual até o visitante responder; então fica no registo.
	started: boolean;
	msgs: Msg[];
	options: A.Option[];
	fallbacks: number;
	focus: string[];
	// Última pergunta escrita (só em memória): pode seguir com um pedido, se o visitante quiser.
	question: string;
};

type LeadState = {
	kind: A.AssistantLeadKind;
	steps: F.LeadField[][];
	step: number;
	// A corrigir a partir do resumo: volta ao resumo no fim do passo.
	back: boolean;
	phase: "collect" | "review" | "consent" | "sending" | "failed";
	values: Partial<Record<F.LeadField, string>>;
	errors: Partial<Record<F.LeadField, string>>;
	programme: { value: string; label: string };
	include: boolean;
	failures: number;
	failure: string;
	// Depois de uma excepção de rede, o reenvio espera 30 segundos.
	waiting: boolean;
	mailto: boolean;
	previous: A.Option[];
};

const EMPTY: Conv = { started: false, msgs: [], options: [], fallbacks: 0, focus: [], question: "" };

// A primeira mensagem guarda a mesma chave quando passa para o registo: o nó
// fica, sem voltar a entrar nem a ser anunciado.
const OPENING_ID = "abertura";

// ---------- Factos publicados (renovados quando faltam, falham ou têm mais de 5 minutos) ----------
const factsStore = createFactsStore(() => getAssistantFacts());

// Parte da jornada que uma resposta rápida escolhe.
function journeyPatch(act: A.Act): Partial<Journey> | null {
	switch (act.a) {
		case "who":
			return { who: act.who };
		case "intent":
			return { intent: act.intent };
		case "area":
			return act.area ? { area: act.area } : null;
		case "level":
			return { level: act.level };
		default:
			return null;
	}
}

// O contexto com a jornada já mudada pela escolha (como setJourney a guarda).
function withJourney(base: A.Ctx, patch: Partial<Journey>): A.Ctx {
	const next = { ...base.journey, ...patch };
	if (patch.intent) next.who = journeys[patch.intent].who;
	else if (patch.who && next.intent && journeys[next.intent].who !== patch.who) next.intent = null;
	return { ...base, journey: next };
}

// ---------- Sessão ----------
const EMAIL_IN_TEXT = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const PHONE_IN_TEXT = /\+?\d[\d\s().-]{5,}\d/g;

// Texto escrito pelo visitante, sem e-mails nem números de telefone, para guardar.
const scrub = (text: string) => text.replace(EMAIL_IN_TEXT, "…").replace(PHONE_IN_TEXT, "…");

function restore(): Conv | null {
	try {
		const raw = window.sessionStorage.getItem(CONVERSATION_KEY);
		if (!raw) return null;
		const saved = JSON.parse(raw) as Partial<{ v: number; msgs: Msg[]; options: A.Option[]; fallbacks: number; focus: string[] }>;
		if (saved.v !== 1 || !Array.isArray(saved.msgs) || !saved.msgs.length) return null;
		const msgs = saved.msgs.filter(
			(msg) =>
				msg &&
				typeof msg.id === "string" &&
				((msg.from === "bot" && Array.isArray(msg.parts)) || (msg.from === "me" && typeof msg.text === "string"))
		);
		return {
			started: true,
			msgs,
			options: Array.isArray(saved.options) ? saved.options : [],
			fallbacks: typeof saved.fallbacks === "number" ? saved.fallbacks : 0,
			focus: Array.isArray(saved.focus) ? saved.focus.filter((slug) => typeof slug === "string") : [],
			question: "",
		};
	} catch {
		return null;
	}
}

function save(conv: Conv) {
	const msgs = conv.msgs.flatMap((msg): Msg[] => {
		if (msg.stored === null) return [];
		if (msg.from === "me") return [{ id: msg.id, from: "me", text: msg.stored ?? scrub(msg.text) }];
		return [{ id: msg.id, from: "bot", parts: msg.stored ?? msg.parts }];
	});
	try {
		window.sessionStorage.setItem(
			CONVERSATION_KEY,
			JSON.stringify({
				v: 1,
				active: msgs.some((msg) => msg.from === "me"),
				msgs: msgs.slice(-60),
				options: conv.options,
				fallbacks: conv.fallbacks,
				focus: conv.focus,
			})
		);
	} catch {
		// Sem armazenamento: a conversa vale só para esta página.
	}
}

let sequence = 0;
const nextId = () => `${Date.now().toString(36)}-${(sequence += 1)}`;

const programmeSlug = (pathname: string | null) => {
	const match = pathname?.match(/^\/courses\/([^/?#]+)/);
	return match ? decodeURIComponent(match[1]) : null;
};

export default function AssistantPanel() {
	const { t, locale } = useI18n();
	const pathname = usePathname();
	const journey = useJourney();
	const openLead = useLead();
	const id = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	const scrollRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	// Para onde vai o foco depois da próxima resposta.
	const focusNext = useRef<string | null>(null);
	const { open } = useAssistant();
	const facts = useSyncExternalStore(factsStore.subscribe, factsStore.get, factsStore.get);
	const [conv, setConv] = useState<Conv>(() => restore() ?? EMPTY);
	const [busy, setBusy] = useState(false);
	const [lead, setLead] = useState<LeadState | null>(null);
	const [draft, setDraft] = useState("");
	// Conta as respostas que esperam (pelos factos ou pela pesquisa): "Recomeçar"
	// e um pedido mudam a conta, e a resposta que chega depois já não entra.
	const answerSeq = useRef(0);

	const say = (key: string, vars?: Record<string, string | number>) => sayIn(locale, key, vars);

	// Os factos lêem-se logo que o painel abre e de novo quando reabre, se os que
	// há não servem (a loja decide e guarda o intervalo entre tentativas).
	useEffect(() => {
		if (open) void factsStore.refresh();
	}, [open]);

	const slug = programmeSlug(pathname);
	// Contexto das respostas com uns factos dados: os do momento ou os que acabaram de chegar.
	const contextFrom = (snapshot: FactsSnapshot): A.Ctx => {
		const data = snapshot.data;
		return {
			locale,
			t,
			say,
			facts: data,
			factsError: snapshot.error,
			journey,
			page: slug ? (data?.programmes.find((x) => x.slug === slug) ?? null) : null,
			focus: conv.focus.flatMap((focus) => data?.programmes.find((x) => x.slug === focus) ?? []),
		};
	};
	const ctx = contextFrom(facts);
	// Numa ficha, a primeira mensagem espera pelos dados para dizer o nome do programa.
	const waitingPage = !conv.started && Boolean(slug) && !facts.data && facts.loading;
	const opening = conv.started || waitingPage ? null : A.startReply(ctx);
	const shown: Msg[] = opening ? [...conv.msgs, { id: OPENING_ID, from: "bot", parts: opening.parts }] : conv.msgs;
	const options = conv.started ? conv.options : (opening?.options ?? []);

	// Guarda a conversa na sessão (sem os dados dos pedidos).
	useEffect(() => {
		if (conv.started) save(conv);
	}, [conv]);

	// Depois de cada resposta: o foco no sítio combinado.
	useEffect(() => {
		const target = focusNext.current;
		if (!target) return;
		focusNext.current = null;
		const root = rootRef.current;
		if (!root) return;
		const first = (selector: string) => root.querySelector<HTMLElement>(selector);
		if (target === "options") (first(".ap-as-opts :is(button, a)") ?? inputRef.current)?.focus();
		else if (target === "form") first(".ap-as-card :is(input, select, textarea)")?.focus();
		else if (target === "card") first(".ap-as-card [data-card-title]")?.focus();
		else if (target === "retry") (first(".ap-as-card .ap-btn:not(:disabled)") ?? first(".ap-as-card [data-card-title]"))?.focus();
		else if (target.startsWith("field:")) document.getElementById(`${id}-${target.slice(6)}`)?.focus();
		else inputRef.current?.focus();
	});

	// A conversa segue para baixo; uma resposta mais alta do que o registo mostra-se do princípio.
	const shownCount = shown.length;
	const leadPhase = lead?.phase;
	const leadStep = lead?.step;
	useEffect(() => {
		const scroller = scrollRef.current;
		if (!scroller || (shownCount <= 1 && !leadPhase)) return;
		const target =
			scroller.querySelector<HTMLElement>(".ap-as-card") ?? scroller.querySelector<HTMLElement>("[data-last-bot]");
		if (target && target.offsetHeight > scroller.clientHeight * 0.75) scroller.scrollTop = target.offsetTop - 12;
		else scroller.scrollTop = scroller.scrollHeight;
	}, [shownCount, leadPhase, leadStep]);

	const isModal = () => Boolean(rootRef.current?.closest("dialog")?.matches(":modal"));

	// Ligações da conversa: no telemóvel a folha fecha para mostrar a página.
	const onNavigate = () => {
		if (isModal()) closeAssistant("navigation");
	};

	function materialize(current: Conv): Conv {
		if (current.started) return current;
		return {
			...current,
			started: true,
			msgs: opening ? [{ id: OPENING_ID, from: "bot", parts: opening.parts }] : [],
			focus: opening?.focus ?? current.focus,
		};
	}

	const botMsg = (reply: A.Reply, stored?: A.Part[] | null): Msg => ({ id: nextId(), from: "bot", parts: reply.parts, stored });
	const meMsg = (text: string, stored?: string | null): Msg => ({ id: nextId(), from: "me", text, stored });

	// Acrescenta ao registo a mensagem do visitante (se houver) e a resposta.
	function commit(me: Msg | null, reply: A.Reply | null, extra: Partial<Conv> = {}) {
		const bot = reply ? botMsg(reply) : null;
		setConv((current) => {
			const base = materialize(current);
			return {
				...base,
				msgs: [...base.msgs, ...(me ? [me] : []), ...(bot ? [bot] : [])],
				options: reply ? reply.options : base.options,
				focus: reply?.focus ?? base.focus,
				...extra,
			};
		});
		if (me) setConversation(true);
		if (reply?.unanswered) track("assistente_sem_resposta");
		focusNext.current = reply?.options.length ? "options" : "input";
	}

	function choose(option: A.Option, button: HTMLElement) {
		if (busy || lead) return;
		const act = option.act;
		if (act.a === "link") return;
		if (act.a === "dialog") {
			openDialog(act, button);
			return;
		}
		if (act.a === "lead") {
			startLead(act.kind, option.label);
			return;
		}
		// A escolha conta logo (jornada, medição); a resposta pode esperar pelos factos.
		const patch = journeyPatch(act);
		if (patch) setJourney(patch);
		if (act.a === "intent") track("assistente_intencao", { intencao: `percurso:${act.intent}`, origem: "opcao" });
		if (act.a === "topic") track("assistente_intencao", { intencao: act.topic, origem: "opcao" });
		const answer = (snapshot: FactsSnapshot) => {
			const base = contextFrom(snapshot);
			return A.choiceReply(patch ? withJourney(base, patch) : base, act);
		};
		const me = meMsg(option.label);
		if (!A.needsFacts(act) || !factsStore.worthWaiting()) {
			commit(me, answer(factsStore.get()));
			return;
		}
		// Os factos não servem (a carregar, com falha, vazios ou com mais de 5
		// minutos): a escolha fica no registo e a resposta espera por eles, com
		// "A procurar…". As opções ficam (indisponíveis) e o foco no botão tocado.
		const seq = ++answerSeq.current;
		commit(me, null, { options });
		focusNext.current = null;
		setBusy(true);
		void factsStore.refresh().then((snapshot) => {
			if (seq !== answerSeq.current) return;
			setBusy(false);
			commit(null, answer(snapshot));
		});
	}

	async function ask(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const question = draft.trim().slice(0, 300);
		if (!question || busy || lead) return;
		setDraft("");
		const me = meMsg(question);
		const seq = ++answerSeq.current;
		let snapshot = factsStore.get();
		let logged = false;
		// A frase lê-se com os factos (nomes de programas, perguntas frequentes): se
		// os que há não servem, a pergunta fica no registo e espera por eles.
		if (factsStore.worthWaiting()) {
			commit(me, null, { options: [], question });
			logged = true;
			focusNext.current = null;
			setBusy(true);
			snapshot = await factsStore.refresh();
			if (seq !== answerSeq.current) return;
		}
		const current = contextFrom(snapshot);
		const next = plan(question, snapshot.data);
		if (next.kind === "search") {
			if (!logged) commit(me, null, { options: [], question });
			focusNext.current = null;
			setBusy(true);
			let result: SearchResult;
			try {
				result = await searchAssistantProgrammes(next.terms);
			} catch {
				result = { ok: false, code: "failed" };
			}
			// Entretanto o visitante recomeçou ou pediu um consultor: a resposta fica de fora.
			if (seq !== answerSeq.current) return;
			setBusy(false);
			const found = result.ok ? result.programmes : [];
			const reply = !result.ok
				? A.errorReply(current, result.code)
				: found.length
					? A.searchReply(current, found)
					: A.fallbackReply(current, conv.fallbacks);
			commit(null, reply, result.ok && !found.length ? { fallbacks: conv.fallbacks + 1 } : {});
			focusNext.current = "input";
			return;
		}
		setBusy(false);
		let reply: A.Reply;
		let extra: Partial<Conv> = { question };
		switch (next.kind) {
			case "topic":
				track("assistente_intencao", { intencao: next.topic, origem: "texto" });
				reply = A.topicReply(current, next.topic, next.programmes);
				break;
			case "area":
				track("assistente_intencao", { intencao: `area:${next.area}`, origem: "texto" });
				setJourney({ area: next.area });
				reply = A.areaReply(withJourney(current, { area: next.area }), next.area);
				break;
			case "offer":
				track("assistente_intencao", { intencao: `oferta:${next.offer}`, origem: "texto" });
				reply = A.offerReply(current, next.offer);
				break;
			case "faq":
				track("assistente_intencao", { intencao: "pergunta_frequente", origem: "texto" });
				reply = A.faqReply(current, next.item);
				break;
			case "none":
				reply = A.fallbackReply(current, conv.fallbacks);
				extra = { question, fallbacks: conv.fallbacks + 1 };
				break;
		}
		commit(logged ? null : me, reply, extra);
		focusNext.current = "input";
	}

	// Brochura, inscrição e aviso: o diálogo normal de pedidos, com o programa.
	function openDialog(act: Extract<A.Act, { a: "dialog" }>, button: HTMLElement) {
		const programme = facts.data?.programmes.find((x) => x.slug === act.slug);
		if (!programme) return;
		const title = A.pick(programme.title, locale);
		if (isModal()) {
			const back = currentOpener();
			closeAssistant();
			openLead({ kind: act.kind, programme: title }, { returnFocus: back });
		} else {
			openLead({ kind: act.kind, programme: title }, { returnFocus: button });
		}
	}

	// ---------- Pedidos na conversa ----------
	function startLead(kind: A.AssistantLeadKind, label: string) {
		if (lead) return;
		// Uma resposta que ainda espera (factos, pesquisa) já não entra na conversa.
		answerSeq.current += 1;
		setBusy(false);
		const intro: A.Reply = { parts: [{ t: "p", text: say(`lead.${kind}`) }], options: [] };
		const me = meMsg(label, null);
		const bot = botMsg(intro, null);
		const previous = conv.started ? conv.options : (opening?.options ?? []);
		setConv((current) => {
			const base = materialize(current);
			return { ...base, msgs: [...base.msgs, me, bot], options: [] };
		});
		setLead({
			kind,
			steps: F.stepsFor(kind, journey),
			step: 0,
			back: false,
			phase: "collect",
			values: F.defaults(journey),
			errors: {},
			programme: A.leadProgramme(ctx),
			include: false,
			failures: 0,
			failure: "",
			waiting: false,
			mailto: false,
			previous,
		});
		focusNext.current = "form";
	}

	function setValue(name: F.LeadField, value: string) {
		setLead((current) =>
			current ? { ...current, values: { ...current.values, [name]: value }, errors: { ...current.errors, [name]: undefined } } : current
		);
	}

	function submitStep(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!lead || lead.phase !== "collect") return;
		const names = lead.steps[lead.step] ?? [];
		const errors: Partial<Record<F.LeadField, string>> = {};
		for (const name of names) {
			const error = F.fieldError(name, lead.values[name], t);
			if (error) errors[name] = error;
		}
		const invalid = names.find((name) => errors[name]);
		if (invalid) {
			setLead({ ...lead, errors });
			focusNext.current = `field:${invalid}`;
			return;
		}
		const answer = names.map((name) => `${t(`lead.fields.${name}`)}: ${F.displayValue(name, lead.values[name], t)}`).join(" · ");
		setConv((current) => ({ ...current, msgs: [...current.msgs, meMsg(answer, null)] }));
		const done = lead.back || lead.step >= lead.steps.length - 1;
		setLead({ ...lead, errors: {}, back: false, phase: done ? "review" : "collect", step: done ? lead.step : lead.step + 1 });
		focusNext.current = done ? "card" : "form";
	}

	function fix(name: F.LeadField) {
		if (!lead) return;
		const at = lead.steps.findIndex((names) => names.includes(name));
		const steps = at === -1 ? [...lead.steps, [name]] : lead.steps;
		setLead({ ...lead, steps, step: at === -1 ? steps.length - 1 : at, back: true, phase: "collect" });
		focusNext.current = `field:${name}`;
	}

	function cancelLead() {
		if (!lead || lead.phase === "sending") return;
		const reply: A.Reply = { parts: [{ t: "p", text: say("lead.cancelled") }], options: lead.previous };
		setLead(null);
		commit(null, reply);
	}

	const subject = lead ? F.subjectLine(journey, lead.include ? conv.question : undefined) : "";

	function summaryLines(current: LeadState) {
		return [
			{ label: say("lead.kind"), value: t(`lead.${current.kind}.title`) },
			{ label: say("lead.topic"), value: current.programme.label },
			...F.fieldsFor(current.kind).map((name) => ({
				label: t(`lead.fields.${name}`),
				value: F.displayValue(name, current.values[name], t),
			})),
			{ label: say("lead.line"), value: subject },
		];
	}

	async function send() {
		if (!lead || lead.phase === "sending" || lead.waiting) return;
		const current = lead;
		const email = (current.values.email ?? "").trim();
		const key = F.leadKey(current.kind, email, current.programme.value);
		if (F.wasSent(key)) {
			setLead(null);
			commit(null, {
				parts: [{ t: "p", text: say("lead.duplicate") }],
				options: [{ label: say("lead.another"), act: { a: "question" } }],
			});
			return;
		}
		const payload = F.buildPayload(current.kind, current.values, {
			programme: current.programme.value,
			origin: pathname ?? "",
			subject,
		});
		setLead({ ...current, phase: "sending", failure: "" });
		let result: Awaited<ReturnType<typeof submitLead>>;
		try {
			result = await submitLead(payload);
		} catch {
			// Sem resposta: o pedido pode ter chegado. O reenvio só passados 30 segundos.
			const failures = current.failures + 1;
			setLead({ ...current, phase: "failed", failure: say("lead.network"), failures, waiting: true, mailto: failures >= 2 });
			window.setTimeout(() => setLead((now) => (now ? { ...now, waiting: false } : now)), 30_000);
			focusNext.current = "card";
			return;
		}
		if (result.ok) {
			markLeadSent(current.kind);
			F.rememberSent(key);
			track("assistente_pedido_enviado", { tipo: current.kind });
			const okTitle = t(`lead.${current.kind}.okTitle`);
			const okText = t(`lead.${current.kind}.okText`, { email });
			const nextOptions: A.Option[] =
				current.kind === "catalogue"
					? [
							{ label: say("panel.consultant"), act: { a: "lead", kind: "conversation" } },
							{ label: say("lead.another"), act: { a: "question" } },
						]
					: [
							{ label: say("lead.programmes"), act: { a: "link", href: "/catalogo" } },
							{ label: say("lead.another"), act: { a: "question" } },
						];
			setLead(null);
			const bot: Msg = {
				id: nextId(),
				from: "bot",
				parts: [
					{ t: "p", text: okTitle, strong: true },
					{ t: "p", text: okText },
				],
				// Na sessão fica só o título: o texto pode ter o e-mail.
				stored: [{ t: "p", text: okTitle, strong: true }],
			};
			setConv((now) => ({ ...now, msgs: [...now.msgs, bot], options: nextOptions }));
			focusNext.current = "options";
			return;
		}
		const failure: LeadFailure = result;
		const message = leadFailureMessage(t, failure);
		const field = failure.field as F.LeadField | undefined;
		if (field && F.fieldsFor(current.kind).includes(field)) {
			const at = current.steps.findIndex((names) => names.includes(field));
			const steps = at === -1 ? [...current.steps, [field]] : current.steps;
			setLead({
				...current,
				steps,
				step: at === -1 ? steps.length - 1 : at,
				back: true,
				phase: "collect",
				errors: { [field]: message },
			});
			focusNext.current = `field:${field}`;
			return;
		}
		const failures = current.failures + 1;
		setLead({
			...current,
			phase: "failed",
			failure: message,
			failures,
			mailto: result.code === "rate_limited" || failures >= 2,
		});
		focusNext.current = "retry";
	}

	function restart() {
		if (lead?.phase === "sending") return;
		answerSeq.current += 1;
		setLead(null);
		setBusy(false);
		setDraft("");
		setConv(EMPTY);
		setConversation(false);
		try {
			window.sessionStorage.removeItem(CONVERSATION_KEY);
		} catch {
			// Nada a apagar.
		}
		focusNext.current = "options";
	}

	const mailHref =
		lead?.mailto && contacts.email
			? `mailto:${contacts.email}?subject=${encodeURIComponent(say("lead.mailSubject"))}&body=${encodeURIComponent(
					F.summaryText(summaryLines(lead))
				)}`
			: "";
	let lastBot = -1;
	shown.forEach((msg, index) => {
		if (msg.from === "bot") lastBot = index;
	});
	const [consentBefore, consentAfter] = t("lead.consent").split("{link}");

	return (
		<div ref={rootRef} className="ap-as-body">
			<div ref={scrollRef} className="ap-as-scroll">
				<div className="ap-as-log" role="log" aria-live="polite" aria-label={say("panel.logLabel")}>
					<div className="ap-as-id">
						<Foto picture={assistente.retrato} sizes="112px" ratio="4 / 5" tag={false} focus="30% 20%" className="ap-as-id-face" />
						<p className="ap-as-id-role">{say("panel.role")}</p>
						<p className="ap-as-id-text">{say("panel.welcome")}</p>
					</div>
					{shown.map((msg, index) =>
						msg.from === "me" ? (
							<div key={msg.id} className="ap-as-msg is-me">
								<span className="visually-hidden">{say("panel.you")} </span>
								{msg.text}
							</div>
						) : (
							<div key={msg.id} className="ap-as-msg is-bot" data-last-bot={index === lastBot ? "" : undefined}>
								<span className="visually-hidden">{say("panel.bot")} </span>
								{msg.parts.map((part, at) => (
									<MessagePart key={at} part={part} onNavigate={onNavigate} />
								))}
							</div>
						)
					)}
				</div>

				{lead ? (
					lead.phase === "collect" ? (
						<form className="ap-as-card" onSubmit={submitStep} noValidate aria-labelledby={`${id}-lead`}>
							<p className="ap-as-card-kicker" id={`${id}-lead`}>
								{t(`lead.${lead.kind}.title`)}
								{lead.steps.length > 1 ? (
									<>
										<span aria-hidden="true"> · {say("lead.step", { n: lead.step + 1, total: lead.steps.length })}</span>
										<span className="visually-hidden">
											{" "}
											{say("lead.stepLabel", { n: lead.step + 1, total: lead.steps.length })}
										</span>
									</>
								) : null}
							</p>
							{lead.steps.length > 1 ? (
								<div className="ap-as-progress" aria-hidden="true">
									<i style={{ "--p": (lead.step + 1) / lead.steps.length } as CSSProperties} />
								</div>
							) : null}
							{(lead.steps[lead.step] ?? []).map((name) => {
								const def = F.FIELDS[name];
								const error = lead.errors[name];
								const common = {
									id: `${id}-${name}`,
									name,
									value: lead.values[name] ?? "",
									"aria-invalid": error ? true : undefined,
									"aria-describedby": error ? `${id}-${name}-error` : undefined,
								};
								return (
									<div key={name} className="ap-field">
										<label htmlFor={`${id}-${name}`}>{t(`lead.fields.${name}`)}</label>
										{def.options ? (
											<select {...common} onChange={(event) => setValue(name, event.target.value)}>
												{def.options.map((option) => (
													<option key={option} value={option}>
														{t(`lead.options.${name}.${option}`)}
													</option>
												))}
											</select>
										) : def.textarea ? (
											<textarea {...common} rows={3} maxLength={def.max} onChange={(event) => setValue(name, event.target.value)} />
										) : (
											<input
												{...common}
												type={def.type ?? "text"}
												autoComplete={def.autoComplete}
												inputMode={def.type === "tel" ? "tel" : def.type === "email" ? "email" : undefined}
												maxLength={def.max}
												onChange={(event) => setValue(name, event.target.value)}
											/>
										)}
										{error ? (
											<p className="ap-error" id={`${id}-${name}-error`} role="alert">
												{error}
											</p>
										) : null}
									</div>
								);
							})}
							<div className="ap-as-card-acts">
								<button type="submit" className="ap-btn ap-btn-sm">
									{say("lead.next")}
									<Arrow />
								</button>
								<button type="button" className="ap-link" onClick={cancelLead}>
									{say("lead.cancel")}
								</button>
							</div>
						</form>
					) : lead.phase === "review" ? (
						<section className="ap-as-card" aria-labelledby={`${id}-review`}>
							<h3 id={`${id}-review`} tabIndex={-1} data-card-title="">
								{say("lead.reviewTitle")}
							</h3>
							<dl className="ap-as-sum">
								<div>
									<dt>{say("lead.kind")}</dt>
									<dd>{t(`lead.${lead.kind}.title`)}</dd>
								</div>
								<div>
									<dt>{say("lead.topic")}</dt>
									<dd>{lead.programme.label}</dd>
								</div>
								{F.fieldsFor(lead.kind).map((name) => (
									<div key={name}>
										<dt>{t(`lead.fields.${name}`)}</dt>
										{/* "Corrigir" vai dentro da resposta: cada grupo do <dl> só tem dt e dd. */}
										<dd className="ap-as-sum-fix">
											<span>{F.displayValue(name, lead.values[name], t)}</span>
											<button
												type="button"
												className="ap-link ap-as-fix"
												aria-label={say("lead.fixLabel", { field: t(`lead.fields.${name}`) })}
												onClick={() => fix(name)}
											>
												{say("lead.fix")}
											</button>
										</dd>
									</div>
								))}
								<div>
									<dt>{say("lead.line")}</dt>
									<dd className="ap-as-sum-line">{subject}</dd>
								</div>
							</dl>
							{conv.question ? (
								<label className="ap-check">
									<input
										type="checkbox"
										checked={lead.include}
										onChange={(event) => setLead({ ...lead, include: event.target.checked })}
									/>
									<span>
										{say("lead.include", {
											question: conv.question.length > 90 ? `${conv.question.slice(0, 89)}…` : conv.question,
										})}
									</span>
								</label>
							) : null}
							<div className="ap-as-card-acts">
								<button
									type="button"
									className="ap-btn ap-btn-sm"
									onClick={() => {
										setLead({ ...lead, phase: "consent" });
										focusNext.current = "card";
									}}
								>
									{say("lead.confirm")}
									<Arrow />
								</button>
								<button type="button" className="ap-link" onClick={cancelLead}>
									{say("lead.cancel")}
								</button>
							</div>
						</section>
					) : (
						<section className="ap-as-card" aria-labelledby={`${id}-consent`} aria-busy={lead.phase === "sending"}>
							<h3 id={`${id}-consent`} tabIndex={-1} data-card-title="">
								{say("lead.consentTitle")}
							</h3>
							<p className="ap-as-consent">
								{consentBefore}
								<Link href="/privacidade" target="_blank">
									{t("lead.consentLink")}
								</Link>
								{consentAfter}
							</p>
							{lead.failure ? (
								<p className="ap-error" role="alert">
									{lead.failure}
								</p>
							) : null}
							{lead.waiting ? <p className="ap-as-note">{say("lead.wait")}</p> : null}
							{mailHref ? (
								<p className="ap-as-note">
									{say("lead.mailtoText")} <a href={mailHref}>{say("lead.mailto")}</a>
								</p>
							) : null}
							<div className="ap-as-card-acts">
								<button
									type="button"
									className="ap-btn ap-btn-sm"
									onClick={send}
									disabled={lead.phase === "sending" || lead.waiting}
								>
									{lead.phase === "sending"
										? say("lead.sending")
										: lead.phase === "failed"
											? say("lead.retry")
											: say("lead.accept")}
								</button>
								{lead.phase === "sending" ? null : (
									<button
										type="button"
										className="ap-link"
										onClick={() => {
											setLead({ ...lead, phase: "review", failure: "" });
											focusNext.current = "card";
										}}
									>
										{say("lead.back")}
									</button>
								)}
							</div>
						</section>
					)
				) : options.length ? (
					<div className="ap-as-opts" role="group" aria-label={say("panel.options")}>
						{options.map((option, index) =>
							option.act.a === "link" ? (
								<Link key={`${index}-${option.label}`} href={option.act.href} className="ap-as-opt is-link" onClick={onNavigate}>
									{option.label}
									<Arrow />
								</Link>
							) : (
								<button
									key={`${index}-${option.label}`}
									type="button"
									className={option.primary ? "ap-btn ap-btn-sm ap-as-opt-main" : "ap-as-opt"}
									aria-disabled={busy || undefined}
									onClick={(event) => choose(option, event.currentTarget)}
								>
									{option.label}
								</button>
							)
						)}
					</div>
				) : null}

				{/* Enquanto uma acção de servidor está pendente (factos ou pesquisa). */}
				<p className="ap-as-status" role="status">
					{busy || facts.loading ? say("panel.searching") : ""}
				</p>
			</div>

			<div className="ap-as-foot">
				{lead ? null : (
					<form className="ap-as-compose" onSubmit={ask}>
						<label className="visually-hidden" htmlFor={`${id}-q`}>
							{say("panel.inputLabel")}
						</label>
						<input
							ref={inputRef}
							id={`${id}-q`}
							className="ap-input"
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
							placeholder={say("panel.placeholder")}
							autoComplete="off"
							enterKeyHint="send"
							maxLength={300}
						/>
						<button type="submit" className="ap-as-send" disabled={busy}>
							<Arrow />
							<span className="visually-hidden">{say("panel.send")}</span>
						</button>
					</form>
				)}
				<div className="ap-as-tools">
					{lead ? null : (
						<button type="button" className="ap-link" onClick={() => startLead("conversation", say("panel.consultant"))}>
							{say("panel.consultant")}
						</button>
					)}
					<button type="button" className="ap-link ap-as-restart" onClick={restart} disabled={lead?.phase === "sending"}>
						{say("panel.restart")}
					</button>
				</div>
			</div>
		</div>
	);
}

function MessagePart({ part, onNavigate }: { part: A.Part; onNavigate: () => void }) {
	switch (part.t) {
		case "p":
			return <p className={part.strong ? "is-strong" : undefined}>{part.text}</p>;
		case "rows":
			return (
				<dl className="ap-as-rows">
					{part.rows.map((row) => (
						<div key={`${row.label}-${row.value}`}>
							<dt>{row.label}</dt>
							<dd>
								{row.href ? (
									row.href.startsWith("/") ? (
										<Link href={row.href} onClick={onNavigate}>
											{row.value}
										</Link>
									) : (
										<a href={row.href}>{row.value}</a>
									)
								) : (
									row.value
								)}
							</dd>
						</div>
					))}
				</dl>
			);
		case "items":
			return (
				<ul className="ap-as-items">
					{part.items.map((entry) => (
						<li key={`${entry.href ?? ""}-${entry.title}`}>
							{entry.href ? (
								<Link href={entry.href} onClick={onNavigate}>
									<span className="ap-as-item-title">{entry.title}</span>
									{entry.meta ? <span className="ap-as-item-meta">{entry.meta}</span> : null}
								</Link>
							) : (
								<>
									<span className="ap-as-item-title">{entry.title}</span>
									{entry.meta ? <span className="ap-as-item-meta">{entry.meta}</span> : null}
								</>
							)}
						</li>
					))}
				</ul>
			);
		case "steps":
			return (
				<ol className="ap-as-steps">
					{part.items.map((step) => (
						<li key={step.title}>
							<strong>{step.title}</strong>
							{step.text ? <span>{step.text}</span> : null}
						</li>
					))}
				</ol>
			);
		case "links":
			return (
				<p className="ap-as-links">
					{part.links.map((entry) => (
						<Link key={entry.href} href={entry.href} onClick={onNavigate}>
							{entry.label}
							<Arrow />
						</Link>
					))}
				</p>
			);
	}
}
