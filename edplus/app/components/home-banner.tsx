"use client";

import Link from "next/link";
import {
	useEffect,
	useId,
	useRef,
	useState,
	useSyncExternalStore,
	type AnimationEvent,
	type CSSProperties,
	type ReactNode,
} from "react";
import { Icon } from "@/app/components/ap-icons";
import Foto from "@/app/components/foto";
import { setJourney, useJourney } from "@/app/components/journey/journey-store";
import { journeys, type JourneyWho } from "@/app/components/journey/journeys";
import { CtaLink, LeadButton } from "@/app/components/lead/lead-provider";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import { fotos, type Picture } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel } from "@/db/schema/types";
import { pickLocale } from "@/lib/i18n-content";
import { AUDIENCE_LEVELS, catalogHref } from "@/lib/programme-meta";
import { safeImageSrc } from "@/lib/safe-image";

// Campos do bloco com a fotografia e a legenda de cada nível.
const LEVEL_SHOT: Record<AudienceLevel, { image: string; caption: string }> = {
	decide: { image: "imageDecide", caption: "captionDecide" },
	manage: { image: "imageManage", caption: "captionManage" },
	execute: { image: "imageExecute", caption: "captionExecute" },
};

// O palco abre com a "Fotografia" do bloco e passa, devagar, por mais três
// fotografias reais da Academia. Escolhido um nível, fica a desse nível.
const MORE_SHOTS: { picture: Picture; caption: string }[] = [
	{ picture: fotos.sessaoConversa, caption: "stage.slideSession" },
	{ picture: fotos.conversa, caption: "stage.captionDecide" },
	{ picture: fotos.palco, caption: "gallery.c8" },
];
const SLIDE_MS = 6500;

// Larguras reais das duas molduras (cada uma só aparece numa largura de ecrã):
// abaixo de 62rem nenhuma fotografia é pedida com prioridade.
const WIDE_SIZES = "(min-width: 87.5rem) 34rem, (min-width: 62rem) 40vw, 1px";
const NARROW_SIZES = "(min-width: 62rem) 1px, calc(100vw - 2.5rem)";

type Shot = { src: string; caption: string };

// Movimento reduzido e página visível, lidos fora do React.
function subscribeMotion(listener: () => void) {
	const query = window.matchMedia("(prefers-reduced-motion: reduce)");
	query.addEventListener("change", listener);
	return () => query.removeEventListener("change", listener);
}
function subscribeVisibility(listener: () => void) {
	document.addEventListener("visibilitychange", listener);
	return () => document.removeEventListener("visibilitychange", listener);
}
const useReducedMotion = () =>
	useSyncExternalStore(
		subscribeMotion,
		() => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
		() => true
	);
const usePageVisible = () =>
	useSyncExternalStore(
		subscribeVisibility,
		() => document.visibilityState === "visible",
		() => false
	);

// Topo da página inicial: o cartão de visitas da Academia. O visitante diz se
// procura para a empresa ou para si e escolhe um nível; as duas escolhas ficam
// na jornada (cookie), por isso o servidor já desenha o topo certo a quem
// regressa. Com uma situação escolhida no bloco "O que o traz cá hoje?", a
// acção principal passa a ser a dessa situação.
export default function HomeBanner({ data, courses = [] }: { data?: BlockData; courses?: CourseListItem[] }) {
	const { t, locale, text, flag } = useBlockContent("hero", data);
	const journey = useJourney();
	const levelsLabel = useId();

	// Jornada vazia = o que o site sempre mostrou: "Para a empresa", sem nível.
	const who: JourneyWho = journey.who ?? "company";
	const company = who === "company";
	const level = journey.level;
	const route = journey.intent && journeys[journey.intent].who === who ? journeys[journey.intent] : null;
	const seal = flag("showSeal") ? text("seal") : "";

	// Fotografias do palco: sem nível, a do bloco e as da Academia, em sequência;
	// com nível, só a desse nível.
	const slides: Shot[] = level
		? [{ src: text(LEVEL_SHOT[level].image), caption: text(LEVEL_SHOT[level].caption) }]
		: [
				{ src: text("image"), caption: text("caption") },
				...MORE_SHOTS.map((item) => ({ src: item.picture.src, caption: t(item.caption) })),
			];

	// Acção principal: a da situação escolhida (os pedidos levam o tema do
	// percurso) ou, sem situação, a de sempre para o perfil.
	const primary = route ? (
		<CtaLink
			href={route.action.lead ? `lead:${route.action.lead}` : route.action.href}
			context={route.label}
			className="ap-btn"
			arrow
		>
			{t(`journey.intents.${route.id}.action`)}
		</CtaLink>
	) : company ? (
		<LeadButton kind="proposal" className="ap-btn" arrow>
			{t("lead.proposal.title")}
		</LeadButton>
	) : (
		<CtaLink href="/catalogo" className="ap-btn" arrow>
			{t("hero.seePrograms")}
		</CtaLink>
	);

	// A acção secundária mantém-se; só quando a principal já é a conversa com um
	// consultor (diagnóstico, decidir sobre uma proposta) passa a ser o pedido de
	// proposta, para não haver dois botões com o mesmo pedido.
	const secondary = !company ? (
		<Link href="/orientador" className="ap-btn ap-btn-alt">
			{t("hero.findMine")}
		</Link>
	) : route?.action.lead === "conversation" ? (
		<LeadButton kind="proposal" context={route.label} className="ap-btn ap-btn-alt">
			{t("lead.proposal.title")}
		</LeadButton>
	) : (
		<LeadButton kind="conversation" context={route?.label} className="ap-btn ap-btn-alt">
			{t("lead.conversation.title")}
		</LeadButton>
	);

	// Cartão de recomendação: só com um nível escolhido.
	const forLevel = level
		? courses.filter((course) => Array.isArray(course.audienceLevels) && course.audienceLevels.includes(level))
		: [];
	const recommended = forLevel.find((course) => course.isFeatured) ?? forLevel[0];
	const card = level ? (
		<div key={level} className="ap-rec ap-swap">
			<span className="ap-chip">{t(`levels.${level}.forWho`)}</span>
			{recommended ? (
				<>
					<b>{pickLocale(recommended.title, locale)}</b>
					<span>{t(`offer.${recommended.offerType}.name`)}</span>
					<Link href={catalogHref({ level })}>{t("hero.recLink")}</Link>
				</>
			) : (
				<>
					<b>{t("hero.recEmpty")}</b>
					<LeadButton kind="conversation" context={t(`levels.${level}.audience`)} className="ap-link">
						{t("lead.conversation.title")}
					</LeadButton>
				</>
			)}
		</div>
	) : null;

	return (
		<section className="ap-top" data-stage="">
			<div className="container">
				<div className="ap-top-grid">
					<div className="ap-top-copy">
						<div className="ap-seg" data-s={who} role="group" aria-label={t("hero.segLabel")}>
							{(["company", "person"] as const).map((item) => (
								<button
									key={item}
									type="button"
									aria-pressed={who === item}
									onClick={() => setJourney({ who: item })}
								>
									{t(`hero.seg.${item}`)}
								</button>
							))}
						</div>
						<h1>
							<span className="ap-ln">
								<span>{text("headline1")}</span>
							</span>
							<span className="ap-ln">
								<span>{text("headline2")}</span>
							</span>
						</h1>
						<div key={`${who}-${route?.id ?? ""}`} className="ap-swap">
							<p className="ap-top-lead">{text(company ? "leadCompany" : "leadPerson")}</p>
							<div className="ap-acts">
								{primary}
								{secondary}
							</div>
							<p className="ap-micro">
								<Icon name="check" />
								<span>{t(company ? "lead.promise" : "hero.microPerson")}</span>
							</p>
						</div>
					</div>

					{/* Antes do palco no DOM: escolhe-se o nível e o passo seguinte do
					    teclado é o cartão de recomendação. */}
					<div className="ap-top-levels">
						<p id={levelsLabel} className="ap-top-levels-label">
							{t("stage.levelsLabel")}
						</p>
						<ol className="ap-traj ap-traj-h ap-traj-sel" aria-labelledby={levelsLabel}>
							{AUDIENCE_LEVELS.map((item) => (
								<li key={item} className={item === level ? "is-on" : undefined}>
									<button type="button" aria-pressed={item === level} onClick={() => setJourney({ level: item })}>
										<b>{t(`levels.${item}.name`)}</b>
										<span>{t(`levels.${item}.audience`)}</span>
									</button>
								</li>
							))}
						</ol>
					</div>

					<Stage slides={slides} seal={seal} card={card} rotating={!level} />
				</div>
			</div>
		</section>
	);
}

// Palco: a fotografia grande (as da Academia passam devagar, com uma leve
// aproximação), uma segunda fotografia sobreposta, o selo, a linha do trajecto
// em volta e, com um nível escolhido, o cartão de recomendação.
// As fotografias só avançam sozinhas com movimento permitido, com o palco à vista
// e a página visível, sem o rato ou o foco em cima, e sem pausa.
function Stage({
	slides,
	seal,
	card,
	rotating,
}: {
	slides: Shot[];
	seal: string;
	card: ReactNode;
	rotating: boolean;
}) {
	const { t } = useI18n();
	const ribbonId = useId();
	const box = useRef<HTMLDivElement>(null);
	const [active, setActive] = useState(0);
	const [paused, setPaused] = useState(false);
	const [hold, setHold] = useState(false);
	const [inView, setInView] = useState(true);
	const reduced = useReducedMotion();
	const visible = usePageVisible();
	const total = slides.length;
	const index = total ? active % total : 0;
	const shot = slides[index] ?? { src: "", caption: "" };
	const browsing = rotating && total > 1;
	const running = browsing && !paused && !hold && inView && visible && !reduced;

	useEffect(() => {
		const element = box.current;
		if (!element || typeof IntersectionObserver === "undefined") return;
		const io = new IntersectionObserver((entries) => setInView(Boolean(entries[0]?.isIntersecting)), {
			threshold: 0.2,
		});
		io.observe(element);
		return () => io.disconnect();
	}, []);

	useEffect(() => {
		if (!running) return;
		const timer = window.setTimeout(() => setActive((value) => (value + 1) % total), SLIDE_MS);
		return () => window.clearTimeout(timer);
	}, [running, active, total]);

	// A próxima fotografia carrega antes de ser precisa (só no palco largo).
	const next = browsing && !reduced ? slides[(index + 1) % total] : null;

	const controls = browsing ? (
		<div className="ap-stage-ctrl" role="group" aria-label={t("stage.photosLabel")}>
			{slides.map((item, position) => (
				<button
					key={item.src || position}
					type="button"
					className="ap-stage-dot"
					aria-label={t("stage.slide", { n: position + 1, total })}
					aria-current={position === index ? "true" : undefined}
					onClick={() => setActive(position)}
				/>
			))}
			{reduced ? null : (
				<button
					type="button"
					className="ap-stage-pause"
					aria-label={t(paused ? "stage.play" : "stage.pause")}
					onClick={() => setPaused((value) => !value)}
				>
					{paused ? <PlayIcon /> : <PauseIcon />}
				</button>
			)}
		</div>
	) : null;

	return (
		<div
			ref={box}
			className={`ap-stage${card ? " has-card" : ""}`}
			onMouseEnter={() => setHold(true)}
			onMouseLeave={() => setHold(false)}
			onFocus={() => setHold(true)}
			onBlur={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHold(false);
			}}
		>
			{/* A linha do trajecto passa por trás da fotografia e termina na seta. */}
			<svg className="ap-stage-ribbon" viewBox="0 0 126 150" aria-hidden="true" focusable="false" data-depth="">
				<defs>
					<linearGradient id={ribbonId} gradientUnits="userSpaceOnUse" x1="0" y1="146" x2="122" y2="0">
						{/* O vermelho só na ponta (manual: pequenos apontamentos). */}
						<stop offset="0" stopColor="#CCD341" />
						<stop offset="0.28" stopColor="#75A63D" />
						<stop offset="0.55" stopColor="#2C8A55" />
						<stop offset="0.74" stopColor="#00764A" />
						<stop offset="0.9" stopColor="#5F5438" />
						<stop offset="0.97" stopColor="#891625" />
						<stop offset="1" stopColor="#D20523" />
					</linearGradient>
				</defs>
				<path
					className="ap-stage-ribbon-line"
					d="M 1 145.5 H 104 Q 120.5 145.5 120.5 129 V 9"
					pathLength={1}
					stroke={`url(#${ribbonId})`}
				/>
				<path className="ap-stage-ribbon-tip" d="M 114.5 15 L 120.5 7 L 126.5 15" />
				<circle className="ap-stage-ribbon-dot" cx="52" cy="145.5" r="2.1" />
				<circle className="ap-stage-ribbon-dot" cx="76" cy="145.5" r="2.1" />
				<circle className="ap-stage-ribbon-dot" cx="100" cy="145.5" r="2.1" />
			</svg>

			<span
				className="ap-stage-frame ap-stage-wide"
				data-depth=""
				style={{ "--depth": 5 } as CSSProperties}
			>
				<StagePhoto shot={shot} sizes={WIDE_SIZES} eager kenBurns={!reduced} />
				{next && next.src !== shot.src ? (
					<span className="ap-stage-next" aria-hidden="true">
						<Foto picture={next.src} sizes={WIDE_SIZES} decorative tag={false} />
					</span>
				) : null}
				{controls}
			</span>
			<span className="ap-stage-frame ap-stage-narrow">
				<StagePhoto shot={shot} sizes={NARROW_SIZES} kenBurns={!reduced} />
				{controls}
			</span>

			<span className="ap-stage-inset" data-depth="" style={{ "--depth": -9 } as CSSProperties} aria-hidden="true">
				<Foto picture={fotos.participantePortatil} sizes="(min-width: 62rem) 13rem, 1px" decorative tag={false} />
			</span>

			{seal ? (
				<span className="ap-stage-seal" data-depth="" style={{ "--depth": 12 } as CSSProperties}>
					{seal}
				</span>
			) : null}
			{card ? (
				<div className="ap-stage-rec" data-depth="" style={{ "--depth": 9 } as CSSProperties}>
					{card}
				</div>
			) : null}
		</div>
	);
}

function PauseIcon() {
	return (
		<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
			<path d="M8 5v14M16 5v14" />
		</svg>
	);
}

function PlayIcon() {
	return (
		<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
			<path d="M8 5l11 7-11 7z" />
		</svg>
	);
}

// Fotografia de uma moldura do palco, com a legenda. Monta-se só a fotografia
// activa: ao mudar, a nova entra por cima, invisível, e dissolve-se quando já
// carregou; a anterior fica por baixo até lá e sai no fim da dissolvência.
function StagePhoto({
	shot,
	sizes,
	eager = false,
	kenBurns = false,
}: {
	shot: Shot;
	sizes: string;
	eager?: boolean;
	kenBurns?: boolean;
}) {
	const [front, setFront] = useState(shot);
	const [back, setBack] = useState<Shot | null>(null);
	const [ready, setReady] = useState(true);
	// Só a fotografia desenhada pelo servidor é pedida com prioridade.
	const [first, setFirst] = useState(true);

	if (shot.src !== front.src) {
		if (back && back.src === shot.src) {
			// Voltou à fotografia que ainda se vê: a troca fica sem efeito.
			setBack(null);
			setReady(true);
		} else {
			// O que se vê agora fica por baixo até a nova carregar.
			setBack(ready ? front : back);
			// Sem endereço válido não há nada a esperar: a moldura fica vazia.
			setReady(!safeImageSrc(shot.src));
		}
		setFront(shot);
		setFirst(false);
	} else if (shot.caption !== front.caption) {
		setFront(shot);
	}

	const settle = () => {
		if (ready) return;
		setReady(true);
		// Sem dissolvência (movimento reduzido), a anterior sai logo.
		if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) setBack(null);
	};
	const faded = (event: AnimationEvent<HTMLSpanElement>) => {
		if (event.target === event.currentTarget && event.animationName === "ap-fade") setBack(null);
	};

	return (
		<>
			{back ? <ShotLayer key={back.src} shot={back} sizes={sizes} hidden /> : null}
			<ShotLayer
				key={front.src}
				shot={front}
				sizes={sizes}
				eager={eager && first}
				className={`${ready ? (back ? "ap-fade-in" : "") : "ap-stage-wait"}${kenBurns ? " is-kb" : ""}`.trim()}
				onSettle={settle}
				onFaded={faded}
			/>
		</>
	);
}

function ShotLayer({
	shot,
	sizes,
	eager = false,
	className,
	hidden = false,
	onSettle,
	onFaded,
}: {
	shot: Shot;
	sizes: string;
	eager?: boolean;
	className?: string;
	hidden?: boolean;
	onSettle?: () => void;
	onFaded?: (event: AnimationEvent<HTMLSpanElement>) => void;
}) {
	// O carregamento (ou a falha) da imagem chega aqui pelos eventos do React.
	return (
		<span
			className={`ap-stage-shot${className ? ` ${className}` : ""}`}
			aria-hidden={hidden || undefined}
			onLoad={onSettle}
			onError={onSettle}
			onAnimationEnd={onFaded}
		>
			<Foto picture={shot.src} alt={shot.caption} sizes={sizes} eager={eager} />
			{shot.caption ? <span className="ap-foto-cap">{shot.caption}</span> : null}
		</span>
	);
}
