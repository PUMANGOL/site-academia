"use client";

import Link from "next/link";
import { useId, useState, type AnimationEvent } from "react";
import { Icon } from "@/app/components/ap-icons";
import Foto from "@/app/components/foto";
import { setJourney, useJourney } from "@/app/components/journey/journey-store";
import { journeys, type JourneyWho } from "@/app/components/journey/journeys";
import { CtaLink, LeadButton } from "@/app/components/lead/lead-provider";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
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

// Larguras reais das duas molduras (cada uma só aparece numa largura de ecrã):
// abaixo de 62rem nenhuma fotografia é pedida com prioridade.
const WIDE_SIZES = "(min-width: 62rem) 26rem, 1px";
const NARROW_SIZES = "(min-width: 62rem) 1px, calc(100vw - 2.5rem)";

type Shot = { src: string; caption: string };

// Topo da página inicial. O visitante diz se procura para a empresa ou para si e
// escolhe um nível; as duas escolhas ficam na jornada (cookie), por isso o
// servidor já desenha o topo certo a quem regressa. Com uma situação escolhida
// no bloco "O que o traz cá hoje?", a acção principal passa a ser a dessa situação.
export default function HomeBanner({ data, courses = [] }: { data?: BlockData; courses?: CourseListItem[] }) {
	const { t, locale, text, flag } = useBlockContent("hero", data);
	const journey = useJourney();
	const levelsLabel = useId();

	// Jornada vazia = o que o site sempre mostrou: "Para a empresa", sem nível.
	const who: JourneyWho = journey.who ?? "company";
	const company = who === "company";
	const level = journey.level;
	const route = journey.intent && journeys[journey.intent].who === who ? journeys[journey.intent] : null;

	// Antes de escolher o nível, a "Fotografia" do bloco; depois, a desse nível.
	const shot: Shot = level
		? { src: text(LEVEL_SHOT[level].image), caption: text(LEVEL_SHOT[level].caption) }
		: { src: text("image"), caption: text("caption") };
	const seal = flag("showSeal") ? text("seal") : "";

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

					<div className="ap-stage">
						<span className="ap-stage-frame ap-stage-wide" data-depth="">
							<StagePhoto shot={shot} sizes={WIDE_SIZES} eager />
						</span>
						<span className="ap-stage-frame ap-stage-narrow">
							<StagePhoto shot={shot} sizes={NARROW_SIZES} />
						</span>
						{seal ? (
							<span className="ap-stage-seal" data-depth="">
								{seal}
							</span>
						) : null}
						{card ? (
							<div className="ap-stage-rec" data-depth="">
								{card}
							</div>
						) : null}
					</div>
				</div>
			</div>
		</section>
	);
}

// Fotografia de uma moldura do palco, com a legenda. Monta-se só a fotografia
// activa: ao mudar, a nova entra por cima, invisível, e dissolve-se quando já
// carregou; a anterior fica por baixo até lá e sai no fim da dissolvência.
function StagePhoto({ shot, sizes, eager = false }: { shot: Shot; sizes: string; eager?: boolean }) {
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
				className={ready ? (back ? "ap-fade-in" : undefined) : "ap-stage-wait"}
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
