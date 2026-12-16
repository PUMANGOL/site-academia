"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState, type CSSProperties } from "react";
import { Arrow, Icon } from "@/app/components/ap-icons";
import Foto from "@/app/components/foto";
import { useLead } from "@/app/components/lead/lead-provider";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { LeadKind } from "@/db/schema/types";
import { track } from "@/lib/track";
import { setJourney, useJourney, useSentLeads } from "./journey-store";
import { journeyList, journeys, type IntentId, type JourneyDef, type JourneyWho } from "./journeys";
import { chooseIntent, JourneyStepLink, routeState, stepSent } from "./journey-strip";

// "O que o traz cá hoje?" (bloco "journey" do construtor de páginas).
//
// O visitante diz para quem procura formação (empresa ou para si) e escolhe a
// situação mais próxima da sua; o painel "O seu percurso" mostra os três passos
// até a um pedido, com a linha que se desenha até ao próximo passo (a ponta
// vermelha), uma ligação de texto em cada passo e a acção da situação como único
// botão principal, com a promessa de resposta.
//
// A escolha é a jornada do site (cookie próprio): o topo, a faixa das páginas
// interiores, o fecho e o assistente lêem-na. O servidor já desenha o bloco com
// a jornada guardada. O painel tem sempre a altura final: os estados (vazio e
// uma situação por cartão) ocupam a mesma célula e só o activo se vê.
//
// Os retratos são ilustrativos e decorativos (o texto do cartão diz o mesmo).

const WHO: readonly JourneyWho[] = ["company", "person"];
const CARD_SIZES = "(min-width: 62rem) 15rem, 46vw";

export default function JourneyBlock({ data }: { data?: BlockData }) {
	const { text, t } = useBlockContent("journey", data);
	const journey = useJourney();
	const pathname = usePathname();
	const sent = useSentLeads();
	const panelRef = useRef<HTMLDivElement>(null);
	const baseId = useId();
	const [announce, setAnnounce] = useState("");
	const who: JourneyWho = journey.who ?? "company";
	const list = journeyList(who);
	const chosen = journey.intent && journeys[journey.intent].who === who ? journey.intent : null;
	const kicker = text("kicker");
	const lead = text("lead");

	const pickWho = (next: JourneyWho) => {
		if (next !== journey.who) setJourney({ who: next });
	};

	const choose = (id: IntentId) => {
		if (id !== journey.intent) {
			chooseIntent(id);
			setAnnounce(`${t("journey.routeTitle")}: ${t(`journey.intents.${id}.title`)}`);
		}
		// Abaixo de 62rem o painel fica por baixo dos cartões: trazê-lo à vista.
		const panel = panelRef.current;
		if (!panel || !window.matchMedia("(max-width: 61.98rem)").matches) return;
		const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		window.requestAnimationFrame(() => panel.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" }));
	};

	return (
		<section id="percurso" className="ap-sec ap-jr" aria-labelledby={`${baseId}-h`}>
			<div className="container">
				{kicker ? <p className="ap-kicker">{kicker}</p> : null}
				<h2 id={`${baseId}-h`} data-r>
					{text("title")}
				</h2>
				{lead ? <p className="ap-sub">{lead}</p> : null}

				<div className="ap-jr-grid">
					<div className="ap-jr-pick">
						<div className="ap-jr-who" role="group" aria-label={t("journey.whoLabel")}>
							{WHO.map((item) => (
								<button key={item} type="button" aria-pressed={who === item} onClick={() => pickWho(item)}>
									{t(item === "company" ? "journey.whoCompany" : "journey.whoPerson")}
								</button>
							))}
						</div>
						<ul className="ap-jr-cards" aria-label={t("journey.listLabel")}>
							{list.map((def, index) => (
								<li key={def.id} data-r style={{ "--d": `${index * 0.07}s` } as CSSProperties}>
									<Card def={def} on={chosen === def.id} describedBy={`${baseId}-${def.id}`} onChoose={choose} />
								</li>
							))}
						</ul>
						<p className="ap-jr-note">{t("journey.portraits")}</p>
					</div>

					<div
						ref={panelRef}
						className="ap-jr-panel"
						data-r
						data-lead-return=""
						tabIndex={-1}
						style={{ "--d": "0.1s" } as CSSProperties}
					>
						<p className="visually-hidden" role="status">
							{announce}
						</p>
						<EmptyState on={!chosen} />
						{list.map((def) => (
							<PanelRoute key={def.id} def={def} on={chosen === def.id} pathname={pathname} sent={sent} />
						))}
					</div>
				</div>

				<p className="ap-jr-member">
					{t("journey.member")} <Link href="/aluno">{t("journey.memberLink")}</Link>
				</p>
			</div>
		</section>
	);
}

// Cartão de uma situação: o retrato, a frase da situação (o botão, sobre o véu
// próprio na base do retrato) e a quem se dirige, por baixo. O botão cobre o
// cartão todo.
function Card({
	def,
	on,
	describedBy,
	onChoose,
}: {
	def: JourneyDef;
	on: boolean;
	describedBy: string;
	onChoose: (id: IntentId) => void;
}) {
	const { t } = useI18n();
	return (
		<div className={`ap-jr-card${on ? " is-on" : ""}`}>
			<Foto picture={def.picture} sizes={CARD_SIZES} ratio="4 / 5" decorative tag={false} />
			<span className="ap-jr-tick" aria-hidden="true">
				<Icon name="check" />
			</span>
			<h3 className="ap-jr-t">
				<button type="button" aria-pressed={on} aria-describedby={describedBy} onClick={() => onChoose(def.id)}>
					{t(`journey.intents.${def.id}.title`)}
				</button>
			</h3>
			<p id={describedBy} className="ap-jr-for">
				{t(`journey.intents.${def.id}.who`)}
			</p>
		</div>
	);
}

// Antes de escolher: o convite e o desenho do percurso ainda por acender.
function EmptyState({ on }: { on: boolean }) {
	const { t } = useI18n();
	return (
		<div className={`ap-jr-state ap-jr-empty${on ? " is-on" : ""}`} inert={!on}>
			<p className="ap-kicker">{t("journey.routeTitle")}</p>
			<h3>{t("journey.routeEmpty")}</h3>
			<ol className="ap-jr-ghost" aria-hidden="true">
				{[1, 2, 3].map((n) => (
					<li key={n}>
						<span>{n}</span>
						{t("journey.step", { n })}
					</li>
				))}
			</ol>
		</div>
	);
}

// O percurso de uma situação: três marcos sobre a linha, cada passo com a sua
// ligação, e a acção principal (ou "Pedido enviado.") com a promessa.
function PanelRoute({
	def,
	on,
	pathname,
	sent,
}: {
	def: JourneyDef;
	on: boolean;
	pathname: string | null;
	sent: readonly LeadKind[];
}) {
	const { t } = useI18n();
	const route = routeState(def, pathname, sent);
	const k = (key: string) => t(`journey.intents.${def.id}.${key}`);
	const actionSent = def.action.lead ? sent.includes(def.action.lead) : route.complete;
	// Linha de grelha onde acaba a linha de progresso: o marco do próximo passo
	// (a linha 1 é a origem; os passos estão nas linhas 2 a 4).
	const to = route.next >= 0 ? route.next + 2 : def.steps.length + 1;

	return (
		<div className={`ap-jr-state${on ? " is-on" : ""}`} inert={!on}>
			<p className="ap-kicker">{t("journey.routeTitle")}</p>
			<h3>{k("title")}</h3>
			<p className="ap-jr-sit">{k("text")}</p>
			<ol className="ap-jr-steps" style={{ "--to": to } as CSSProperties}>
				{def.steps.map((step, index) => {
					const done = route.done[index];
					const isNext = index === route.next;
					const isCurrent = index === route.current;
					const classes = [done ? "is-done" : "", isNext ? "is-next" : ""].filter(Boolean).join(" ");
					return (
						<li key={index} className={classes || undefined} aria-current={isCurrent ? "step" : undefined}>
							<span className="ap-jr-dot" aria-hidden="true" style={{ "--i": index } as CSSProperties}>
								{done ? <Icon name="check" className="ap-jr-ic" /> : index + 1}
							</span>
							<div className="ap-jr-body">
								<p className="ap-jr-head">
									<JourneyStepLink def={def} index={index} pathname={pathname} className="ap-jr-go">
										{k(`s${index + 1}`)}
									</JourneyStepLink>
									{isNext ? (
										<span className="ap-jr-tag">{t("journey.next")}</span>
									) : isCurrent ? (
										<span className="ap-jr-tag">{t("journey.current")}</span>
									) : null}
									{done ? (
										<span className="visually-hidden">
											{" "}
											({stepSent(step, sent) ? t("journey.strip.sent") : t("journey.done")})
										</span>
									) : null}
								</p>
								<p className="ap-jr-desc">{k(`s${index + 1}Text`)}</p>
							</div>
						</li>
					);
				})}
			</ol>
			<div className="ap-jr-act">
				{actionSent ? (
					<p className="ap-jr-sent">
						<Icon name="check" />
						{t("journey.sent")}
					</p>
				) : (
					<PanelAction def={def} label={k("action")} />
				)}
				<p className="ap-micro">
					<Icon name="clock" />
					{t("lead.promise")}
				</p>
			</div>
		</div>
	);
}

// A acção da situação: um pedido com o tema fixo do percurso ou uma ligação.
function PanelAction({ def, label }: { def: JourneyDef; label: string }) {
	const open = useLead();
	const action = def.action;
	// O passo que a acção cumpre, para a medição.
	const stepIndex = def.steps.findIndex((step) =>
		action.lead ? step.target.lead === action.lead : step.target.href === action.href
	);
	const note = () => track("jornada_passo", { situacao: def.id, passo: stepIndex >= 0 ? stepIndex + 1 : "accao" });

	if (action.lead) {
		const kind = action.lead;
		return (
			<button
				type="button"
				className="ap-btn"
				onClick={() => {
					note();
					open({ kind, context: def.label });
				}}
			>
				{label}
				<Arrow />
			</button>
		);
	}
	return (
		<Link href={action.href} className="ap-btn" onClick={note}>
			{label}
			<Arrow />
		</Link>
	);
}
