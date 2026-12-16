"use client";

import { useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { submitLead } from "@/app/actions/leads";
import { Arrow, Icon, type IconName, ICON_PATHS } from "@/app/components/ap-icons";
import { CatalogueCover, RouteMark } from "@/app/components/area-cover";
import BottomBar from "@/app/components/bottom-bar";
import Foto from "@/app/components/foto";
import { markLeadSent, useJourney } from "@/app/components/journey/journey-store";
import {
	CtaLink,
	LeadButton,
	leadFailureMessage,
	type LeadFailure,
} from "@/app/components/lead/lead-provider";
import {
	useBlockContent,
	type BlockData,
	type BlockItem,
} from "@/app/components/page-blocks/use-block-content";
import ProgrammeCard from "@/app/components/programme-card";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel } from "@/db/schema/types";
import { AUDIENCE_LEVELS } from "@/lib/programme-meta";
import { safeImageSrc } from "@/lib/safe-image";
import { track } from "@/lib/track";

// Blocos do sistema "trajecto": secções da página inicial e das páginas de
// captação. O conteúdo vem do construtor de páginas (lib/page-blocks.ts).
// Nenhum bloco lança excepção com valores incompletos: a pré-visualização do
// construtor manda o que está a ser escrito, a cada tecla.

const delay = (index: number) => ({ "--d": `${index * 0.08}s` }) as CSSProperties;
const iconName = (value: string, fallback: IconName): IconName =>
	value in ICON_PATHS ? (value as IconName) : fallback;
// Itens de lista: só objectos (um item a meio de ser criado pode chegar vazio).
const isItem = (value: unknown): value is BlockItem =>
	Boolean(value) && typeof value === "object" && !Array.isArray(value);
// Endereço de imagem de um campo do construtor; vazio quando não serve.
const imageOf = (value: unknown) => safeImageSrc(value)?.src ?? "";

// Cabeçalho de página com as duas acções principais e, opcionalmente, uma
// imagem ao lado do texto em ecrã largo (no telemóvel fica por baixo do texto:
// a primeira coisa grande do ecrã é o título).
export function PageIntro({ data }: { data?: BlockData }) {
	const { text, flag } = useBlockContent("pageIntro", data);
	const actions = useRef<HTMLDivElement>(null);
	const image = imageOf(text("image"));
	const primary = (className: string) => (
		<CtaLink href={text("button1Href")} className={className} context={text("button1Context") || undefined} arrow>
			{text("button1Label")}
		</CtaLink>
	);
	const header = (
		<header className="ap-cab">
			{text("tag") ? <span className="ap-chip">{text("tag")}</span> : null}
			<h1>{text("title")}</h1>
			{text("lead") ? <p className="ap-lead">{text("lead")}</p> : null}
			<div className="ap-acts" ref={actions}>
				{text("button1Label") ? primary("ap-btn") : null}
				{text("button2Label") ? (
					<CtaLink
						href={text("button2Href")}
						className="ap-btn ap-btn-alt"
						context={text("button2Context") || undefined}
					>
						{text("button2Label")}
					</CtaLink>
				) : null}
			</div>
			{text("micro") && text("button1Label") ? (
				<p className="ap-micro">
					<Icon name="check" />
					<span>{text("micro")}</span>
				</p>
			) : null}
		</header>
	);
	return (
		<section className="ap-sec ap-sec-first">
			<div className="container">
				{image ? (
					<div className="ap-intro-duo">
						{header}
						<Foto
							picture={image}
							sizes="(min-width: 82rem) 34rem, (min-width: 62rem) 40vw, calc(100vw - 1.5rem)"
							className="ap-intro-media"
						/>
					</div>
				) : (
					header
				)}
			</div>
			{flag("mobileBar") && text("button1Label") ? (
				<BottomBar anchor={actions}>{primary("ap-btn ap-btn-block")}</BottomBar>
			) : null}
		</section>
	);
}

// "Três formas de trabalhar connosco": a solução à medida vem primeiro e em destaque.
// O link de cada cartão pode ser uma página ou um pedido (lead:proposal).
export function Offers({ data }: { data?: BlockData }) {
	const { text, list, itemText } = useBlockContent("offers", data);
	return (
		<section className="ap-sec">
			<div className="container">
				<h2 data-r>{text("title")}</h2>
				<div className="ap-offers">
					{/* O cartão é um contentor com título; a acção é a ligação final, que
					    cobre o cartão todo (.ap-stretch). Assim um destino "lead:" pode ser
					    um botão sem levar o título lá para dentro. */}
					{list("items")
						.filter(isItem)
						.map((item, index) => (
							<div
								key={index}
								className={`ap-offer${item.highlight === true ? " is-main" : ""}`}
								data-r
								style={delay(index)}
							>
								<span className="ap-ball">
									<Icon name={iconName(itemText(item, "icon"), "tailored")} />
								</span>
								<h3>{itemText(item, "title")}</h3>
								<p>{itemText(item, "text")}</p>
								<CtaLink href={itemText(item, "href") || "/catalogo"} className="ap-go ap-stretch">
									{itemText(item, "linkLabel")}
									<Arrow />
								</CtaLink>
							</div>
						))}
				</div>
			</div>
		</section>
	);
}

// "Comece pela sua necessidade": cada frase abre o catálogo já filtrado (ou um pedido).
// id fixo "necessidades": é o destino do percurso "diagnóstico" (/parceiros#necessidades).
export function Needs({ data }: { data?: BlockData }) {
	const { text, flag, list, itemText } = useBlockContent("needs", data);
	return (
		<section id="necessidades" className="ap-sec">
			<div className="container">
				<h2 data-r>{text("title")}</h2>
				{text("lead") ? <p className="ap-sub">{text("lead")}</p> : null}
				<ul className="ap-needs" data-r style={delay(1)}>
					{list("items")
						.filter(isItem)
						.map((item, index) => (
							<li key={index}>
								<CtaLink href={itemText(item, "href") || "/catalogo"}>
									<Icon name={iconName(itemText(item, "icon"), "search")} />
									<span>{itemText(item, "text")}</span>
								</CtaLink>
							</li>
						))}
				</ul>
				{flag("showLink") && text("linkLabel") ? (
					<p className="ap-more">
						<Link href={text("linkHref") || "/orientador"}>{text("linkLabel")}</Link>
					</p>
				) : null}
			</div>
		</section>
	);
}

// "Programas em destaque", com separadores por nível de responsabilidade.
// Abre no nível escolhido na jornada só se esse nível tiver três ou mais
// programas; senão em "Em destaque". Depois de o visitante escolher aqui um
// separador, manda a escolha dele (este bloco só lê o nível, não o grava).
export function FeaturedPrograms({ data, courses = [] }: { data?: BlockData; courses?: CourseListItem[] }) {
	const { t, text } = useBlockContent("featuredPrograms", data);
	const journey = useJourney();
	const [picked, setPicked] = useState<AudienceLevel | "" | null>(null);
	const ofLevel = (item: AudienceLevel) => courses.filter((course) => course.audienceLevels.includes(item));
	const fromJourney = journey.level && ofLevel(journey.level).length >= 3 ? journey.level : "";
	const level = picked ?? fromJourney;
	const featured = courses.filter((course) => course.isFeatured);
	const shown = (level ? ofLevel(level) : featured.length ? featured : courses)
		.slice()
		.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
		.slice(0, 3);

	return (
		<section id="destaque" className="ap-sec">
			<div className="container">
				<h2 data-r>{text("title")}</h2>
				<div className="ap-tabs" role="group" aria-label={t("featured.tabsLabel")} data-r style={delay(1)}>
					{(["", ...AUDIENCE_LEVELS] as const).map((item) => (
						<button key={item} type="button" aria-pressed={item === level} onClick={() => setPicked(item)}>
							{item ? t(`levels.${item}.forWho`) : t("featured.tabAll")}
						</button>
					))}
				</div>
				{shown.length ? (
					<div key={level} className="ap-pcs">
						{shown.map((course, index) => (
							<ProgrammeCard key={course.id} course={course} index={index} />
						))}
					</div>
				) : (
					<p className="ap-sub">{t("featured.empty")}</p>
				)}
				<p className="ap-more">
					<Link href={text("allHref") || "/catalogo"}>{text("allLabel")}</Link>
				</p>
			</div>
		</section>
	);
}

// Faixa "Formação à medida, em quatro passos", com a linha do trajecto.
// Acordeão de abertura única (o primeiro aberto): cada passo é um botão com o
// título e a sua região tem o texto e a imagem do passo. O mesmo HTML serve as
// duas larguras: no telemóvel a região abre no sítio, numa lista vertical; em
// ecrã largo os passos ficam em linha e a região aberta por baixo, com a imagem
// ao lado do texto. Um passo guardado sem imagem fica só com texto; se nenhum
// tiver imagem, a faixa mantém o desenho de sempre.
export function StepsBand({ data }: { data?: BlockData }) {
	const { t, text, flag, list, itemText } = useBlockContent("forCompanies", data);
	const steps = list("steps").filter(isItem);
	const images = steps.map((step) => imageOf(step.image));
	const withImages = images.some(Boolean);
	const id = useId();
	const heads = useRef<(HTMLButtonElement | null)[]>([]);
	const [picked, setPicked] = useState(0);
	// Depois da primeira escolha do visitante, a região que abre entra com cortina.
	const [moved, setMoved] = useState(false);
	// A lista pode encolher na pré-visualização: o passo aberto nunca sai dela.
	const open = Math.min(picked, Math.max(steps.length - 1, 0));
	const titleOf = (step: BlockItem, index: number) => itemText(step, "title") || t("steps.step", { n: index + 1 });

	function choose(index: number) {
		if (index === open) return;
		setPicked(index);
		setMoved(true);
		track("passo_aberto", { passo: index + 1, total: steps.length });
	}

	// Setas, Início e Fim passam o foco de passo em passo (como num acordeão).
	function onHeadKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
		const last = steps.length - 1;
		let target = -1;
		if (event.key === "ArrowDown" || event.key === "ArrowRight") target = Math.min(index + 1, last);
		else if (event.key === "ArrowUp" || event.key === "ArrowLeft") target = Math.max(index - 1, 0);
		else if (event.key === "Home") target = 0;
		else if (event.key === "End") target = last;
		if (target < 0) return;
		event.preventDefault();
		heads.current[target]?.focus();
	}

	return (
		<section id="empresas" className="ap-sec">
			<div className="container">
				{/* A classe deste elemento não muda com o estado (a marca is-vis do
				    movimento de entrada é posta fora do React): a escolha vai num atributo. */}
				<div
					className={`ap-band${withImages ? " ap-steps-band" : ""}`}
					data-moved={withImages && moved ? "" : undefined}
					data-r
				>
					<h2>{text("title")}</h2>
					{text("text") ? <p className="ap-lead">{text("text")}</p> : null}
					{withImages ? (
						<ol
							className="ap-steps-list"
							aria-label={t("steps.tabsLabel")}
							style={{ "--n": steps.length, "--at": open } as CSSProperties}
						>
							{steps.map((step, index) => {
								const isOpen = index === open;
								const image = images[index];
								const description = itemText(step, "text");
								return (
									<li
										key={index}
										className={`ap-steps-item${index < open ? " is-past" : ""}`}
										style={{ "--i": index + 1 } as CSSProperties}
									>
										<h3 className="ap-steps-head">
											<button
												ref={(element) => {
													heads.current[index] = element;
												}}
												type="button"
												id={`${id}-b${index}`}
												className="ap-steps-btn"
												aria-expanded={isOpen}
												aria-controls={`${id}-r${index}`}
												// O passo aberto não fecha (há sempre um aberto).
												aria-disabled={isOpen || undefined}
												onClick={() => choose(index)}
												onKeyDown={(event) => onHeadKey(event, index)}
											>
												<span className="ap-steps-dot" aria-hidden="true" />
												<span className="ap-steps-num" aria-hidden="true">
													{String(index + 1).padStart(2, "0")}
												</span>
												<span className="ap-steps-title">{titleOf(step, index)}</span>
											</button>
										</h3>
										<div
											id={`${id}-r${index}`}
											role="region"
											aria-labelledby={`${id}-b${index}`}
											className={`ap-steps-region${image ? "" : " is-text"}`}
											hidden={!isOpen}
										>
											<div className="ap-steps-text">
												<p className="ap-steps-kicker">
													{t("steps.stepOf", { n: index + 1, total: steps.length })}
												</p>
												<p className="ap-steps-name" aria-hidden="true">
													{titleOf(step, index)}
												</p>
												{description ? <p className="ap-steps-desc">{description}</p> : null}
											</div>
											{image ? (
												<Foto
													picture={image}
													sizes="(min-width: 82rem) 33rem, (min-width: 62rem) 42vw, calc(100vw - 7rem)"
													className="ap-steps-media"
													wipe
												/>
											) : null}
										</div>
									</li>
								);
							})}
						</ol>
					) : (
						<ol className="ap-traj ap-traj-h" style={{ "--n": steps.length } as CSSProperties}>
							{steps.map((step, index) => (
								<li key={index}>
									<b>{itemText(step, "title")}</b>
									<p>{itemText(step, "text")}</p>
								</li>
							))}
						</ol>
					)}
					{flag("showActions") && text("buttonLabel") ? (
						<>
							<div className="ap-acts">
								<CtaLink
									href={text("buttonHref")}
									className="ap-btn"
									context={text("context") || undefined}
									arrow
								>
									{text("buttonLabel")}
								</CtaLink>
								{text("linkLabel") ? (
									<CtaLink href={text("linkHref")} className="ap-btn ap-btn-alt">
										{text("linkLabel")}
									</CtaLink>
								) : null}
							</div>
							{text("micro") ? (
								<p className="ap-micro">
									<Icon name="check" />
									<span>{text("micro")}</span>
								</p>
							) : null}
						</>
					) : null}
				</div>
			</div>
		</section>
	);
}

// Pedido do Catálogo de Formação 2026: um só campo, envio na hora.
export function CatalogForm() {
	const { t } = useI18n();
	const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
	const [error, setError] = useState("");
	const [email, setEmail] = useState("");
	const [consentBefore, consentAfter] = t("lead.consent").split("{link}");

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const value = String(form.get("email") ?? "").trim();
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || form.get("consent") !== "on") {
			setError(t("magnet.error"));
			return;
		}
		setError("");
		setStatus("sending");
		let result: Awaited<ReturnType<typeof submitLead>>;
		try {
			result = await submitLead({
				kind: "catalogue",
				email: value,
				programme: t("magnet.programme"),
				origin: window.location.pathname,
				privacyConsent: true,
				website: String(form.get("website") ?? ""),
			});
		} catch {
			// Sem rede ou servidor indisponível: o botão volta a estar activo.
			setStatus("idle");
			setError(t("lead.networkError"));
			return;
		}
		if (!result.ok) {
			const failure: LeadFailure = result;
			setStatus("idle");
			setError(leadFailureMessage(t, failure));
			return;
		}
		markLeadSent("catalogue");
		setEmail(value);
		setStatus("sent");
	}

	if (status === "sent") {
		return (
			<div className="ap-ok" role="status">
				<b>{t("magnet.sent", { email })}</b>
				<span>{t("magnet.sentNext")}</span>
				<LeadButton kind="conversation" context={t("magnet.programme")} className="ap-btn" arrow>
					{t("lead.conversation.title")}
				</LeadButton>
			</div>
		);
	}

	return (
		<form onSubmit={onSubmit} noValidate>
			<div className="company-request-trap" aria-hidden="true">
				<input name="website" tabIndex={-1} autoComplete="off" aria-label="Website" />
			</div>
			<div className="ap-inline">
				<input
					type="email"
					name="email"
					className="ap-input"
					placeholder={t("magnet.placeholder")}
					aria-label={t("magnet.placeholder")}
					autoComplete="email"
					maxLength={320}
					aria-invalid={error ? true : undefined}
				/>
				<button type="submit" className="ap-btn" disabled={status === "sending"}>
					{status === "sending" ? t("lead.sending") : t("lead.catalogue.submit")}
				</button>
			</div>
			{error ? (
				<p className="ap-error" role="alert">
					{error}
				</p>
			) : null}
			<label className="ap-check">
				<input type="checkbox" name="consent" />
				<span>
					{consentBefore}
					<Link href="/privacidade" target="_blank">
						{t("lead.consentLink")}
					</Link>
					{consentAfter}
				</span>
			</label>
		</form>
	);
}

export function CatalogMagnet({ data }: { data?: BlockData }) {
	const { t, text, flag, list, itemText } = useBlockContent("catalogMagnet", data);
	const points = flag("showPoints") ? list("points").filter(isItem) : [];
	return (
		<section id="catalogo" className="ap-sec">
			<div className="container">
				<div className="ap-magnet" data-r>
					<div className="ap-magnet-cover">
						<CatalogueCover title1={t("magnet.cover1")} title2={t("magnet.cover2")} />
					</div>
					<div>
						<h2>{text("title")}</h2>
						{text("lead") ? <p className="ap-lead">{text("lead")}</p> : null}
						{points.length ? (
							<ul className="ap-ticks">
								{points.map((item, index) => (
									<li key={index}>
										<Icon name="check" />
										<span>{itemText(item, "text")}</span>
									</li>
								))}
							</ul>
						) : null}
						<CatalogForm />
					</div>
				</div>
			</div>
		</section>
	);
}

// Painel de chamada à acção (por exemplo, a conversa de diagnóstico), com uma
// imagem opcional: ao lado do texto em ecrã largo, por cima no telemóvel.
export function CtaPanel({ data }: { data?: BlockData }) {
	const { text } = useBlockContent("ctaPanel", data);
	const image = imageOf(text("image"));
	return (
		<section className="ap-sec">
			<div className="container">
				<div className={`ap-panel${image ? " ap-panel-duo" : ""}`} data-r>
					<div className="ap-panel-text">
						<h2>{text("title")}</h2>
						{text("lead") ? <p className="ap-lead">{text("lead")}</p> : null}
						{text("buttonLabel") ? (
							<div className="ap-acts">
								<CtaLink href={text("buttonHref")} className="ap-btn" context={text("context") || undefined}>
									{text("buttonLabel")}
								</CtaLink>
							</div>
						) : null}
					</div>
					{image ? (
						<Foto
							picture={image}
							sizes="(min-width: 82rem) 30rem, (min-width: 62rem) 38vw, calc(100vw - 4.5rem)"
							className="ap-panel-media"
							wipe
						/>
					) : null}
				</div>
			</div>
		</section>
	);
}

// Fecho de página: a assinatura do site e as duas acções principais, sobre uma
// fotografia em duotom (a 22%, por trás do texto) e com a marca do trajecto.
// Para quem procura formação para si, a acção principal é ver os programas e a
// secundária falar com um consultor.
export function Closing({ data }: { data?: BlockData }) {
	const { t, text, flag } = useBlockContent("futureCta", data);
	const journey = useJourney();
	const person = journey.who === "person";
	const image = flag("showImage") ? imageOf(text("image")) : "";
	return (
		<section className="ap-sec">
			<div className="container">
				<div className={`ap-closing${image ? " ap-closing-duo" : ""}`} data-r>
					{image ? (
						<span className="ap-closing-photo" data-par aria-hidden="true">
							<Foto picture={image} decorative sizes="(min-width: 82rem) 40rem, 50vw" className="ap-foto-duo" />
						</span>
					) : null}
					<RouteMark />
					<h2>
						{text("title")}
						<br />
						{text("highlight")}
					</h2>
					{text("text") ? <p className="ap-lead">{text("text")}</p> : null}
					<div className="ap-acts">
						{person ? (
							<>
								<Link href="/catalogo" className="ap-btn">
									{t("hero.seePrograms")}
									<Arrow />
								</Link>
								<LeadButton kind="conversation" className="ap-btn ap-btn-alt">
									{t("futureCta.cta")}
								</LeadButton>
							</>
						) : (
							<>
								{text("buttonLabel") ? (
									<CtaLink href={text("buttonHref")} className="ap-btn" arrow>
										{text("buttonLabel")}
									</CtaLink>
								) : null}
								{text("programsLabel") ? (
									<CtaLink href={text("programsHref")} className="ap-btn ap-btn-alt">
										{text("programsLabel")}
									</CtaLink>
								) : null}
							</>
						)}
					</div>
					{text("micro") ? (
						<p className="ap-micro">
							<Icon name="check" />
							<span>{text("micro")}</span>
						</p>
					) : null}
				</div>
			</div>
		</section>
	);
}
