"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	useEffect,
	useId,
	useRef,
	useState,
	useSyncExternalStore,
	type CSSProperties,
	type KeyboardEvent,
	type ReactNode,
} from "react";
import { InlineScript } from "@/app/components/inline-script";
import { useLead } from "@/app/components/lead/lead-provider";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { LeadKind } from "@/db/schema/types";
import { isAuthPath } from "@/lib/auth-paths";
import { track } from "@/lib/track";
import { clearJourney, setJourney, useJourney, useSentLeads } from "./journey-store";
import {
	currentStep,
	journeyList,
	journeys,
	stepTarget,
	type IntentId,
	type JourneyDef,
	type JourneyStep,
} from "./journeys";

// Faixa "O seu percurso", logo a seguir ao cabeçalho das páginas públicas (menos
// a inicial, a pré-visualização, a área do formando e as de autenticação).
//
// Com uma situação escolhida: os três passos do percurso, o passo em que o
// visitante está (pela página, aria-current="step"), os já feitos e o próximo
// como ligação de texto. No telemóvel fica numa linha ("Passo 2 de 3 · Seguinte:
// …") e um botão abre os passos. "Mudar" mostra ali as situações do mesmo perfil
// e "Recomeçar". Sem situação, nas páginas da oferta, dos formadores e de "Para
// empresas", um convite com duas ou três situações que fazem sentido nessa página.
//
// "Fechar" esconde a faixa (e o convite) até ao fim da sessão, sem apagar a
// jornada. Escolher uma situação, aqui ou no bloco da página inicial, volta a
// mostrá-la.
//
// Este ficheiro também exporta o que o bloco "O que o traz cá hoje?" partilha
// (estado do percurso, ligação de um passo, escolha da situação): a faixa está
// em todas as páginas; o bloco, só onde for posto.

// ---------- Estado de um percurso na página actual ----------
// Numa ficha, a caixa de acções escolhe brochura, inscrição ou aviso: qualquer
// destes pedidos fecha o último passo das situações de pessoa.
const PROGRAMME_KINDS: readonly LeadKind[] = ["conversation", "brochure", "enrolment", "interest"];

export function stepSent(step: JourneyStep, sent: readonly LeadKind[]) {
	const kind = step.target.lead;
	if (!kind) return false;
	return sent.includes(kind) || (Boolean(step.onProgramme) && sent.some((item) => PROGRAMME_KINDS.includes(item)));
}

export type RouteState = {
	// Passo em que o visitante está, pela página (-1 se nenhum).
	current: number;
	// Feitos: os anteriores ao actual e os que já têm o pedido enviado (e os de antes deles).
	done: boolean[];
	// Próximo passo (-1 se não houver): leva a ponta vermelha.
	next: number;
	// O pedido do fim do percurso já foi enviado nesta visita.
	complete: boolean;
};

export function routeState(def: JourneyDef, pathname: string | null, sent: readonly LeadKind[]): RouteState {
	const current = currentStep(def, pathname);
	let lastSent = -1;
	def.steps.forEach((step, index) => {
		if (stepSent(step, sent)) lastSent = index;
	});
	const last = def.steps.length - 1;
	const reached = Math.max(current, lastSent);
	return {
		current,
		done: def.steps.map((_, index) => index !== current && (index < current || index <= lastSent)),
		next: reached < last ? reached + 1 : -1,
		complete: lastSent === last,
	};
}

// Ligação de texto de um passo: uma página, uma âncora da própria página (numa
// ficha, "#pedido") ou um pedido com o tema fixo do percurso.
export function JourneyStepLink({
	def,
	index,
	pathname,
	className,
	children,
}: {
	def: JourneyDef;
	index: number;
	pathname: string | null;
	className?: string;
	children: ReactNode;
}) {
	const open = useLead();
	const step = def.steps[index];
	if (!step) return <span className={className}>{children}</span>;
	const target = stepTarget(step, pathname);
	const note = () => track("jornada_passo", { situacao: def.id, passo: index + 1 });
	if (target.lead) {
		const kind = target.lead;
		return (
			<button
				type="button"
				className={className}
				onClick={() => {
					note();
					open({ kind, context: def.label });
				}}
			>
				{children}
			</button>
		);
	}
	if (target.href.startsWith("#")) {
		return (
			<a href={target.href} className={className} onClick={note}>
				{children}
			</a>
		);
	}
	return (
		<Link href={target.href} className={className} onClick={note}>
			{children}
		</Link>
	);
}

// Escolher uma situação (bloco da página inicial, convite ou "Mudar").
export function chooseIntent(id: IntentId) {
	reopenStrip();
	setJourney({ intent: id });
	track("jornada_escolhida", { quem: journeys[id].who, situacao: id });
}

// ---------- Fechada nesta sessão ----------
// Só a escolha de fechar, em sessionStorage. O servidor não a conhece: um script
// em linha esconde a faixa antes da primeira pintura e o React tira-a a seguir.
const CLOSED_KEY = "academia-percurso-fechado";
const CLOSED_ATTR = "data-ap-percurso";
const CLOSED_SCRIPT = `try{if(sessionStorage.getItem("${CLOSED_KEY}")==="1")document.documentElement.setAttribute("${CLOSED_ATTR}","fechado")}catch(e){}`;

let closed: boolean | null = null;
const closedListeners = new Set<() => void>();

function readClosed() {
	if (closed === null) {
		try {
			closed = window.sessionStorage.getItem(CLOSED_KEY) === "1";
		} catch {
			closed = false;
		}
	}
	return closed;
}

const serverClosed = () => false;

function subscribeClosed(listener: () => void) {
	closedListeners.add(listener);
	return () => {
		closedListeners.delete(listener);
	};
}

// A faixa vai sair do ecrã com o foco lá dentro: o foco passa para o título da página.
function focusPageStart() {
	const heading = document.querySelector<HTMLElement>("main h1, h1");
	if (!heading) return;
	if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
	heading.focus({ preventScroll: true });
}

function setClosed(value: boolean) {
	closed = value;
	try {
		if (value) window.sessionStorage.setItem(CLOSED_KEY, "1");
		else window.sessionStorage.removeItem(CLOSED_KEY);
	} catch {
		// Sem armazenamento: vale só para esta página.
	}
	if (!value) document.documentElement.removeAttribute(CLOSED_ATTR);
	for (const listener of closedListeners) listener();
}

function reopenStrip() {
	if (readClosed() || document.documentElement.hasAttribute(CLOSED_ATTR)) setClosed(false);
}

// ---------- Onde aparece ----------
const onPath = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
const HIDDEN_PREFIXES = ["/pre-visualizar", "/aluno", "/backoffice"];

function stripAllowed(pathname: string | null): pathname is string {
	if (!pathname || pathname === "/" || isAuthPath(pathname)) return false;
	return !HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

// Sem situação escolhida: as situações que fazem sentido em cada página.
const INVITES: readonly { prefix: string; ids: readonly IntentId[] }[] = [
	{ prefix: "/catalogo", ids: ["compare", "executive", "technical"] },
	{ prefix: "/courses", ids: ["technical", "executive", "approve"] },
	{ prefix: "/parceiros", ids: ["need", "diagnostic", "approve"] },
	{ prefix: "/instructors", ids: ["executive", "approve"] },
];

const inviteFor = (pathname: string) => INVITES.find((item) => onPath(pathname, item.prefix))?.ids ?? null;

// Foco depois de uma escolha que troca o conteúdo da faixa (o botão premido sai).
let focusRouteNext = false;
let focusInviteNext = false;

const firstVisible = (root: HTMLElement | null, selector: string) =>
	Array.from(root?.querySelectorAll<HTMLElement>(selector) ?? []).find((element) => element.offsetParent !== null);

export default function JourneyStrip() {
	const pathname = usePathname();
	const journey = useJourney();
	const isClosed = useSyncExternalStore(subscribeClosed, readClosed, serverClosed);
	if (isClosed || !stripAllowed(pathname)) return null;

	const script = <InlineScript html={CLOSED_SCRIPT} />;
	if (journey.intent) {
		return (
			<>
				{script}
				<Route def={journeys[journey.intent]} pathname={pathname} />
			</>
		);
	}
	const invite = inviteFor(pathname);
	return invite ? (
		<>
			{script}
			<Invite ids={invite} pathname={pathname} />
		</>
	) : null;
}

// ---------- Com situação: os três passos ----------
function Route({ def, pathname }: { def: JourneyDef; pathname: string }) {
	const { t } = useI18n();
	const sent = useSentLeads();
	const route = routeState(def, pathname, sent);
	const [open, setOpen] = useState(false);
	const [changing, setChanging] = useState(false);
	const navRef = useRef<HTMLElement>(null);
	const toggleRef = useRef<HTMLButtonElement>(null);
	const changeRef = useRef<HTMLButtonElement>(null);
	const bodyId = useId();
	const changeId = useId();
	const title = t(`journey.intents.${def.id}.title`);
	const stepName = (index: number) => t(`journey.intents.${def.id}.s${index + 1}`);
	const total = def.steps.length;

	useEffect(() => {
		if (!focusRouteNext) return;
		focusRouteNext = false;
		firstVisible(navRef.current, ".ap-strip-go, .ap-strip-tog, .ap-strip-chg")?.focus();
	}, []);

	// A linha de progresso vai da origem (o nome do percurso) até à ponta vermelha,
	// no próximo passo; com o pedido enviado, até ao fim. Cada troço antes de um
	// marco mostra a sua fatia do degradé, para a linha parecer uma só.
	const tip = route.next >= 0 ? route.next : total - 1;
	const slice = (index: number) =>
		index <= tip ? ({ "--n": tip + 1, "--pos": `${tip > 0 ? (index / tip) * 100 : 0}%` } as CSSProperties) : undefined;

	const restart = () => {
		focusInviteNext = Boolean(inviteFor(pathname));
		if (!focusInviteNext) focusPageStart();
		clearJourney();
	};

	const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.key !== "Escape") return;
		if (changing) {
			setChanging(false);
			changeRef.current?.focus();
		} else if (open) {
			setOpen(false);
			toggleRef.current?.focus();
		}
	};

	return (
		<nav
			ref={navRef}
			data-lead-return=""
			tabIndex={-1}
			className={`ap-strip${open ? " is-open" : ""}${route.complete ? " is-complete" : ""}`}
			aria-label={`${t("journey.strip.label")}: ${title}`}
			onKeyDown={onKeyDown}
		>
			<div className="container">
				<div className="ap-strip-row">
					<p className="ap-strip-name">
						<span className="ap-strip-k">{t("journey.strip.label")}</span>
						<span className="ap-strip-t">{title}</span>
					</p>

					{/* Telemóvel: uma linha. Ecrã largo: só depois de enviado o pedido. */}
					<p className="ap-strip-sum">
						{route.complete ? (
							<>
								<span className="ap-strip-ok">
									<CheckIcon />
									{t("journey.strip.sent")}
								</span>
								<span className="ap-strip-promise" aria-hidden="true">·</span>
								<span className="ap-strip-promise">{t("lead.promise")}</span>
							</>
						) : (
							<>
								<span>
									{route.current >= 0
										? t("journey.stepOf", { n: route.current + 1, total })
										: t("journey.strip.label")}
								</span>
								{route.next >= 0 ? (
									<>
										<span aria-hidden="true">·</span>
										<span>{t("journey.next")}:</span>
										<JourneyStepLink def={def} index={route.next} pathname={pathname} className="ap-strip-go">
											{stepName(route.next)}
										</JourneyStepLink>
									</>
								) : null}
							</>
						)}
					</p>

					<button
						ref={toggleRef}
						type="button"
						className="ap-strip-tog"
						aria-expanded={open}
						aria-controls={bodyId}
						aria-label={t("journey.strip.show")}
						onClick={() => setOpen(!open)}
					>
						<ChevronIcon />
					</button>

					<div id={bodyId} className="ap-strip-body">
						<ol className="ap-strip-steps">
							{def.steps.map((step, index) => {
								const done = route.done[index];
								const isNext = index === route.next;
								const state = done
									? stepSent(step, sent)
										? t("journey.strip.sent")
										: t("journey.done")
									: isNext
										? t("journey.next")
										: "";
								const classes = [done ? "is-done" : "", isNext ? "is-next" : "", index <= tip ? "is-prog" : ""]
									.filter(Boolean)
									.join(" ");
								return (
									<li
										key={index}
										className={classes || undefined}
										aria-current={index === route.current ? "step" : undefined}
										style={slice(index)}
									>
										<span className="ap-strip-dot" aria-hidden="true">
											{done ? <CheckIcon /> : index + 1}
										</span>
										{isNext ? (
											<JourneyStepLink
												def={def}
												index={index}
												pathname={pathname}
												className="ap-strip-n ap-strip-go"
											>
												{stepName(index)}
											</JourneyStepLink>
										) : (
											<span className="ap-strip-n">{stepName(index)}</span>
										)}
										{state ? <span className="visually-hidden"> ({state})</span> : null}
									</li>
								);
							})}
						</ol>
						<button
							ref={changeRef}
							type="button"
							className="ap-strip-chg"
							aria-expanded={changing}
							aria-controls={changeId}
							onClick={() => setChanging(!changing)}
						>
							{t("journey.strip.change")}
						</button>
					</div>

					<button
						type="button"
						className="ap-strip-x"
						aria-label={t("journey.strip.close")}
						onClick={() => {
							track("jornada_fechada", { situacao: def.id });
							focusPageStart();
							setClosed(true);
						}}
					>
						<CloseIcon />
					</button>
				</div>

				<div id={changeId} className="ap-strip-change" hidden={!changing}>
					<ul aria-label={t("journey.strip.changeLabel")}>
						{journeyList(def.who).map((item) => (
							<li key={item.id}>
								<button
									type="button"
									className="ap-strip-opt"
									aria-pressed={item.id === def.id}
									onClick={() => {
										if (item.id !== def.id) chooseIntent(item.id);
										setChanging(false);
										changeRef.current?.focus();
									}}
								>
									{t(`journey.intents.${item.id}.title`)}
								</button>
							</li>
						))}
					</ul>
					<button type="button" className="ap-strip-restart" onClick={restart}>
						{t("journey.strip.restart")}
					</button>
				</div>
			</div>
		</nav>
	);
}

// ---------- Sem situação: o convite ----------
function Invite({ ids, pathname }: { ids: readonly IntentId[]; pathname: string }) {
	const { t } = useI18n();
	const [open, setOpen] = useState(false);
	const rowRef = useRef<HTMLDivElement>(null);
	const toggleRef = useRef<HTMLButtonElement>(null);
	const listId = useId();
	const question = t("journey.strip.invite");

	useEffect(() => {
		if (!focusInviteNext) return;
		focusInviteNext = false;
		firstVisible(rowRef.current, ".ap-strip-qb, .ap-strip-opt")?.focus();
	}, []);

	return (
		<section
			className={`ap-strip ap-strip-inv${open ? " is-open" : ""}`}
			aria-label={question}
			onKeyDown={(event) => {
				if (event.key !== "Escape" || !open) return;
				setOpen(false);
				toggleRef.current?.focus();
			}}
		>
			<div className="container">
				<div ref={rowRef} className="ap-strip-row">
					<p className="ap-strip-q">{question}</p>
					<button
						ref={toggleRef}
						type="button"
						className="ap-strip-qb"
						aria-expanded={open}
						aria-controls={listId}
						onClick={() => setOpen(!open)}
					>
						<span>{question}</span>
						<ChevronIcon />
					</button>
					<ul id={listId} className="ap-strip-opts" aria-label={t("journey.strip.options")}>
						{ids.map((id) => (
							<li key={id}>
								<button
									type="button"
									className="ap-strip-opt"
									onClick={() => {
										focusRouteNext = true;
										chooseIntent(id);
									}}
								>
									{t(`journey.intents.${id}.title`)}
								</button>
							</li>
						))}
					</ul>
					<button
						type="button"
						className="ap-strip-x"
						aria-label={t("journey.strip.dismiss")}
						onClick={() => {
							track("jornada_fechada", { situacao: null, pagina: pathname });
							focusPageStart();
							setClosed(true);
						}}
					>
						<CloseIcon />
					</button>
				</div>
			</div>
		</section>
	);
}

// ---------- Ícones (traço único, como em ap-icons) ----------
function CheckIcon() {
	return (
		<svg className="ap-strip-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M5 12.5l4.5 4.5L19 7.5" />
		</svg>
	);
}

function CloseIcon() {
	return (
		<svg className="ap-strip-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
			<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
		</svg>
	);
}

function ChevronIcon() {
	return (
		<svg className="ap-strip-ic ap-strip-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
			<path d="M6 9.5l6 6 6-6" />
		</svg>
	);
}
