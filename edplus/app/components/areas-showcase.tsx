"use client";

import Link from "next/link";
import { Fragment, useId, useLayoutEffect, useState, type CSSProperties } from "react";
import { Arrow, Icon } from "@/app/components/ap-icons";
import Foto from "@/app/components/foto";
import { setJourney, useJourney } from "@/app/components/journey/journey-store";
import { journeys } from "@/app/components/journey/journeys";
import { LeadButton } from "@/app/components/lead/lead-provider";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import { montra } from "@/app/data/imagery";
import type { CourseListItem } from "@/db/queries/courses";
import { pickLocale } from "@/lib/i18n-content";
import { blockDefinitionMap } from "@/lib/page-blocks";
import { catalogHref, isAreaSlug, type AreaSlug } from "@/lib/programme-meta";
import { safeImageSrc } from "@/lib/safe-image";
import { track } from "@/lib/track";

// Montra de áreas ("Comece pela sua necessidade"). Acordeão de abertura única,
// com o mesmo DOM nas duas larguras: no telemóvel cada região abre por baixo do
// seu botão; a partir de 62rem a região aberta fica ao lado da lista
// (imersao/areas.css). Todas as regiões saem no HTML do servidor (as inactivas
// com hidden e imagem preguiçosa), para as ligações existirem sem JavaScript.

// Larguras reais da imagem da região aberta.
const SIZES =
	"(min-width: 87.5rem) 46rem, (min-width: 75rem) 40rem, (min-width: 62rem) 33rem, (min-width: 48rem) 44rem, (min-width: 36rem) 33rem, calc(100vw - 1.5rem)";

// Área de um item ainda sem escolha no construtor: a mesma que o editor mostra.
const AREA_FALLBACK = (() => {
	const field = blockDefinitionMap
		.get("areasShowcase")
		?.lists?.find((list) => list.name === "items")
		?.fields.find((item) => item.name === "area");
	return typeof field?.fallback === "string" ? field.fallback : "";
})();

type ShowcaseArea = {
	area: AreaSlug;
	name: string;
	need: string;
	text: string;
	// Endereço válido do campo "Imagem"; sem ele, a imagem da área no registo.
	image: string | null;
	count: number;
	examples: CourseListItem[];
};

// Até três programas da área: os de destaque primeiro, depois os que já têm
// edição marcada, pela ordem do catálogo (a ordenação é estável).
function examplesOf(list: CourseListItem[]) {
	return [...list]
		.sort(
			(a, b) =>
				Number(b.isFeatured) - Number(a.isFeatured) || Number(Boolean(b.startDate)) - Number(Boolean(a.startDate))
		)
		.slice(0, 3);
}

export default function AreasShowcase({ data, courses = [] }: { data?: BlockData; courses?: CourseListItem[] }) {
	const { t, locale, text, flag, list, itemText } = useBlockContent("areasShowcase", data);
	const journey = useJourney();
	const uid = useId();
	// Área aberta pelo visitante e a posição do botão no momento do toque (para
	// o manter no sítio quando a região de cima fecha).
	const [chosen, setChosen] = useState<{ area: AreaSlug; top: number } | null>(null);

	// Itens da lista: áreas inválidas e repetidas ficam de fora; textos em falta
	// (pré-visualização a meio de ser escrita) caem nos da área.
	const seen = new Set<AreaSlug>();
	const areas: ShowcaseArea[] = [];
	for (const item of list("items")) {
		if (!item || typeof item !== "object") continue;
		const area = typeof item.area === "string" && item.area ? item.area : AREA_FALLBACK;
		if (!isAreaSlug(area) || seen.has(area)) continue;
		seen.add(area);
		const inArea = courses.filter((course) => Array.isArray(course.categorySlugs) && course.categorySlugs.includes(area));
		const name = t(`areas.${area}.name`);
		areas.push({
			area,
			name,
			need: itemText(item, "need") || name,
			text: itemText(item, "text") || t(`areasShow.desc.${area}`),
			image: typeof item.image === "string" && safeImageSrc(item.image) ? item.image.trim() : null,
			count: inArea.length,
			examples: examplesOf(inArea),
		});
	}

	// Aberta: a escolhida; senão a da jornada; senão a primeira. Sempre uma da lista actual.
	const has = (area: AreaSlug | null | undefined): area is AreaSlug =>
		Boolean(area && areas.some((item) => item.area === area));
	const chosenArea = chosen && has(chosen.area) ? chosen.area : null;
	const openArea = chosenArea ?? (has(journey.area) ? journey.area : null) ?? areas[0]?.area ?? null;

	function choose(area: AreaSlug, button: HTMLElement) {
		if (area === openArea) return;
		setChosen({ area, top: button.getBoundingClientRect().top });
		track("area_aberta", { area });
	}

	// Depois de o visitante mudar de área, antes de a página se pintar: o botão
	// tocado fica onde estava (no telemóvel a região de cima fecha) e a imagem da
	// nova área entra com a cortina, só quando já carregou.
	useLayoutEffect(() => {
		if (!chosen) return;
		const button = document.getElementById(`${uid}-b-${chosen.area}`);
		if (button) {
			const shift = button.getBoundingClientRect().top - chosen.top;
			if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
		}
		const media = document.getElementById(`${uid}-r-${chosen.area}`)?.querySelector<HTMLElement>(".ap-areas-media");
		const image = media?.querySelector("img");
		if (!media || !image) return;
		media.classList.remove("ap-wipe-in", "is-wait");
		const play = () => {
			media.classList.remove("is-wait");
			media.getBoundingClientRect(); // recomeça a animação
			media.classList.add("ap-wipe-in");
		};
		if (image.complete && image.naturalWidth > 0) {
			play();
			return;
		}
		const show = () => media.classList.remove("is-wait");
		media.classList.add("is-wait");
		image.addEventListener("load", play, { once: true });
		image.addEventListener("error", show, { once: true });
		const timer = window.setTimeout(show, 2500);
		return () => {
			image.removeEventListener("load", play);
			image.removeEventListener("error", show);
			window.clearTimeout(timer);
			show();
		};
	}, [chosen, uid]);

	const kicker = text("kicker");
	const lead = text("lead");
	const showGuide = flag("showGuide");

	return (
		<section id="areas" className="ap-sec ap-areas">
			<div className="container">
				{kicker ? <p className="ap-kicker">{kicker}</p> : null}
				<h2 data-r>{text("title")}</h2>
				{lead ? <p className="ap-sub">{lead}</p> : null}

				{areas.length || showGuide ? (
					<div className="ap-areas-acc" data-r style={{ "--n": Math.max(areas.length, 1) } as CSSProperties}>
						{areas.map((item) => {
							const open = item.area === openArea;
							const buttonId = `${uid}-b-${item.area}`;
							const panelId = `${uid}-r-${item.area}`;
							const count =
								item.count > 1
									? t("areasShow.count", { count: item.count })
									: item.count === 1
										? t("areasShow.countOne")
										: "";
							const meta = [item.need !== item.name ? item.name : "", count].filter(Boolean).join(" · ");
							const seeAll =
								item.count > 1
									? t("areasShow.seeAll", { count: item.count })
									: item.count === 1
										? t("areasShow.seeAllOne")
										: t("areasShow.seeArea");
							return (
								<Fragment key={item.area}>
									<h3 className="ap-areas-h">
										<button
											type="button"
											id={buttonId}
											className="ap-areas-btn"
											aria-expanded={open}
											aria-controls={panelId}
											aria-disabled={open || undefined}
											onClick={(event) => choose(item.area, event.currentTarget)}
										>
											<span className="ap-areas-ic">
												<Icon name={item.area} />
											</span>
											<span className="ap-areas-tx">
												<span className="ap-areas-need">{item.need}</span>
												{meta ? <span className="ap-areas-meta">{meta}</span> : null}
											</span>
											<span className="ap-areas-chev" aria-hidden="true" />
										</button>
									</h3>
									<div
										id={panelId}
										className="ap-areas-panel"
										role="region"
										aria-labelledby={buttonId}
										hidden={!open}
									>
										<div className="ap-areas-media">
											<Foto picture={item.image ?? montra[item.area]} sizes={SIZES} wipe />
										</div>
										<div className="ap-areas-body ap-fade-in">
											<div className="ap-areas-about">
												<p className="ap-areas-desc">{item.text}</p>
												<Link
													href={catalogHref({ area: item.area })}
													className="ap-btn ap-btn-alt"
													onClick={() => setJourney({ area: item.area })}
												>
													{seeAll}
													<Arrow />
												</Link>
											</div>
											{item.examples.length ? (
												<div className="ap-areas-progs">
													<p className="ap-areas-label">{t("areasShow.examples")}</p>
													<ul>
														{item.examples.map((course) => (
															<li key={course.id}>
																<Link href={`/courses/${course.slug}`}>
																	<span>{pickLocale(course.title, locale)}</span>
																	<Arrow />
																</Link>
															</li>
														))}
													</ul>
												</div>
											) : null}
										</div>
									</div>
								</Fragment>
							);
						})}
						{showGuide ? (
							<ul className="ap-areas-guide">
								<li>
									<LeadButton kind="conversation" context={journeys.diagnostic.label} className="ap-link">
										{t("needs.n6")}
									</LeadButton>
								</li>
								<li>
									<Link href="/orientador" className="ap-link">
										{t("needs.link")}
									</Link>
								</li>
							</ul>
						) : null}
					</div>
				) : null}
			</div>
		</section>
	);
}
