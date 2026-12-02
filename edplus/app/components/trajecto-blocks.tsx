"use client";

import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { submitLead } from "@/app/actions/leads";
import { Arrow, Icon, type IconName, ICON_PATHS } from "@/app/components/ap-icons";
import { CatalogueCover, RouteMark } from "@/app/components/area-cover";
import BottomBar from "@/app/components/bottom-bar";
import {
	CtaLink,
	LeadButton,
	leadFailureMessage,
	type LeadFailure,
} from "@/app/components/lead/lead-provider";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import ProgrammeCard from "@/app/components/programme-card";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel } from "@/db/schema/types";
import { AUDIENCE_LEVELS } from "@/lib/programme-meta";

// Blocos do sistema "trajecto": secções da página inicial e das páginas de
// captação. O conteúdo vem do construtor de páginas (lib/page-blocks.ts).

const delay = (index: number) => ({ "--d": `${index * 0.08}s` }) as CSSProperties;
const iconName = (value: string, fallback: IconName): IconName =>
	value in ICON_PATHS ? (value as IconName) : fallback;

// Cabeçalho de página com as duas acções principais.
export function PageIntro({ data }: { data?: BlockData }) {
	const { text, flag } = useBlockContent("pageIntro", data);
	const actions = useRef<HTMLDivElement>(null);
	const primary = (className: string) => (
		<CtaLink href={text("button1Href")} className={className} context={text("button1Context") || undefined} arrow>
			{text("button1Label")}
		</CtaLink>
	);
	return (
		<section className="ap-sec ap-sec-first">
			<div className="container">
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
					{list("items").map((item, index) => (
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
export function Needs({ data }: { data?: BlockData }) {
	const { text, flag, list, itemText } = useBlockContent("needs", data);
	return (
		<section className="ap-sec">
			<div className="container">
				<h2 data-r>{text("title")}</h2>
				{text("lead") ? <p className="ap-sub">{text("lead")}</p> : null}
				<ul className="ap-needs" data-r style={delay(1)}>
					{list("items").map((item, index) => (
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
export function FeaturedPrograms({ data, courses = [] }: { data?: BlockData; courses?: CourseListItem[] }) {
	const { t, text } = useBlockContent("featuredPrograms", data);
	const [level, setLevel] = useState<AudienceLevel | "">("");
	const featured = courses.filter((course) => course.isFeatured);
	const shown = (level ? courses.filter((course) => course.audienceLevels.includes(level)) : featured.length ? featured : courses)
		.slice()
		.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
		.slice(0, 3);

	return (
		<section id="destaque" className="ap-sec">
			<div className="container">
				<h2 data-r>{text("title")}</h2>
				<div className="ap-tabs" role="group" aria-label={t("featured.tabsLabel")} data-r style={delay(1)}>
					{(["", ...AUDIENCE_LEVELS] as const).map((item) => (
						<button key={item} type="button" aria-pressed={item === level} onClick={() => setLevel(item)}>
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
export function StepsBand({ data }: { data?: BlockData }) {
	const { text, flag, list, itemText } = useBlockContent("forCompanies", data);
	const steps = list("steps");
	return (
		<section id="empresas" className="ap-sec">
			<div className="container">
				<div className="ap-band" data-r>
					<h2>{text("title")}</h2>
					{text("text") ? <p className="ap-lead">{text("text")}</p> : null}
					<ol className="ap-traj ap-traj-h" style={{ "--n": steps.length } as CSSProperties}>
						{steps.map((step, index) => (
							<li key={index}>
								<b>{itemText(step, "title")}</b>
								<p>{itemText(step, "text")}</p>
							</li>
						))}
					</ol>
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
	const points = flag("showPoints") ? list("points") : [];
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

// Painel de chamada à acção (por exemplo, a conversa de diagnóstico).
export function CtaPanel({ data }: { data?: BlockData }) {
	const { text } = useBlockContent("ctaPanel", data);
	return (
		<section className="ap-sec">
			<div className="container">
				<div className="ap-panel" data-r>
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
			</div>
		</section>
	);
}

// Fecho de página: a assinatura do site e as duas acções principais.
export function Closing({ data }: { data?: BlockData }) {
	const { text } = useBlockContent("futureCta", data);
	return (
		<section className="ap-sec">
			<div className="container">
				<div className="ap-closing" data-r>
					<RouteMark />
					<h2>
						{text("title")}
						<br />
						{text("highlight")}
					</h2>
					{text("text") ? <p className="ap-lead">{text("text")}</p> : null}
					<div className="ap-acts">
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
