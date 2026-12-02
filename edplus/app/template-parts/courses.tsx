"use client";
import { useMemo, useRef, useState } from "react";
import { LeadButton } from "@/app/components/lead/lead-provider";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import ProgrammeCard from "@/app/components/programme-card";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel, OfferType } from "@/db/schema/types";
import { AREA_SLUGS, AUDIENCE_LEVELS, OFFER_TYPES } from "@/lib/programme-meta";
import { matchesAllTerms } from "@/lib/search";

export type CatalogFilter = { q: string; offer: OfferType | ""; level: AudienceLevel | ""; area: string };

function pageItems(current: number, total: number): Array<number | "gap"> {
	if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
	const pages = [1, total, current - 1, current, current + 1].filter(
		(page) => page >= 1 && page <= total
	);
	const unique = [...new Set(pages)].sort((a, b) => a - b);
	const items: Array<number | "gap"> = [];
	for (let index = 0; index < unique.length; index += 1) {
		if (index > 0 && unique[index] - unique[index - 1] > 1) items.push("gap");
		items.push(unique[index]);
	}
	return items;
}

const EMPTY: CatalogFilter = { q: "", offer: "", level: "", area: "" };

// Catálogo: pesquisa e filtros por tipo de oferta, nível de responsabilidade e
// área. Sem resultados, encaminha para a lista de interesse ou para um consultor.
export default function Courses({
	courses,
	initialFilter,
	data,
}: {
	courses: CourseListItem[];
	initialFilter?: Partial<CatalogFilter>;
	data?: BlockData;
}) {
	const { t, text, flag } = useBlockContent("catalog", data);
	const showSearch = flag("showSearch");
	const showFilters = flag("showFilters");
	const [filter, setFilter] = useState<CatalogFilter>({ ...EMPTY, ...initialFilter });
	const [page, setPage] = useState(1);
	const gridRef = useRef<HTMLDivElement>(null);
	const pageSize = 9;

	const filtered = useMemo(
		() =>
			courses.filter(
				(course) =>
					(!filter.offer || course.offerType === filter.offer) &&
					(!filter.level || course.audienceLevels.includes(filter.level)) &&
					(!filter.area || course.categorySlugs.includes(filter.area)) &&
					matchesAllTerms(filter.q, course.searchText)
			),
		[courses, filter]
	);

	const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
	const currentPage = Math.min(page, pageCount);
	const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

	function change(next: Partial<CatalogFilter>) {
		setFilter((current) => ({ ...current, ...next }));
		setPage(1);
	}

	function goTo(next: number) {
		setPage(next);
		gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
	}

	// Os critérios activos (pesquisa, oferta, nível e área) seguem com o pedido,
	// sem aparecer ao visitante, para a equipa saber o que faltou. A pesquisa é
	// cortada para o contexto caber no limite do servidor (300 caracteres).
	const search = filter.q.trim().slice(0, 120);
	const criteria = [
		search ? `"${search}"` : "",
		filter.offer ? `${t("catalog.offer")}: ${t(`offer.${filter.offer}.short`)}` : "",
		filter.level ? `${t("catalog.level")}: ${t(`levels.${filter.level}.name`)}` : "",
		filter.area ? `${t("catalog.area")}: ${t(`areas.${filter.area}.name`)}` : "",
	].filter(Boolean);
	const topic = t("catalog.topic", { topic: criteria.length ? criteria.join(", ") : t("catalog.topicAny") });

	return (
		<section className="ap-sec ap-sec-first">
			<div className="container">
				<header className="ap-cab">
					<h1>{text("title")}</h1>
					<p className="ap-lead">{text("lead")}</p>
				</header>

				{showSearch || showFilters ? (
					<div className={`ap-filters${showSearch ? "" : " no-search"}`}>
						{showSearch ? (
							<label>
								{t("catalog.search")}
								<input
									type="search"
									className="ap-input"
									placeholder={t("catalog.searchPlaceholder")}
									value={filter.q}
									onChange={(event) => change({ q: event.target.value })}
								/>
							</label>
						) : null}
						{showFilters ? (
							<>
								<label>
									{t("catalog.offer")}
									<select
										className="ap-input"
										value={filter.offer}
										onChange={(event) => change({ offer: event.target.value as OfferType | "" })}
									>
										<option value="">{t("catalog.offerAll")}</option>
										{OFFER_TYPES.map((item) => (
											<option key={item} value={item}>
												{t(`offer.${item}.short`)}
											</option>
										))}
									</select>
								</label>
								<label>
									{t("catalog.level")}
									<select
										className="ap-input"
										value={filter.level}
										onChange={(event) => change({ level: event.target.value as AudienceLevel | "" })}
									>
										<option value="">{t("catalog.levelAll")}</option>
										{AUDIENCE_LEVELS.map((item) => (
											<option key={item} value={item}>
												{t(`levels.${item}.name`)}
											</option>
										))}
									</select>
								</label>
								<label>
									{t("catalog.area")}
									<select
										className="ap-input"
										value={filter.area}
										onChange={(event) => change({ area: event.target.value })}
									>
										<option value="">{t("catalog.areaAll")}</option>
										{AREA_SLUGS.map((item) => (
											<option key={item} value={item}>
												{t(`areas.${item}.name`)}
											</option>
										))}
									</select>
								</label>
							</>
						) : null}
					</div>
				) : null}

				<div ref={gridRef} className="ap-results">
					{/* Só a contagem é anunciada ao filtrar, não o texto de todos os cartões. */}
					<p className={filtered.length ? "ap-count" : "visually-hidden"} role="status">
						{t(filtered.length === 1 ? "catalog.countOne" : "catalog.count", { count: filtered.length })}
					</p>
					{filtered.length === 0 ? (
						<div className="ap-empty">
							<h2>{courses.length ? t("catalog.emptyTitle") : t("courses.empty")}</h2>
							<p>{t("catalog.emptyText")}</p>
							<div className="ap-acts">
								<button type="button" className="ap-btn" onClick={() => change(EMPTY)}>
									{t("catalog.clear")}
								</button>
								<LeadButton kind="interest" context={topic} className="ap-btn ap-btn-alt">
									{t("catalog.notify")}
								</LeadButton>
								<LeadButton kind="conversation" context={topic} className="ap-btn ap-btn-alt">
									{t("lead.conversation.title")}
								</LeadButton>
							</div>
						</div>
					) : (
						<div className="ap-pcs" key={`${filter.offer}-${filter.level}-${filter.area}-${currentPage}`}>
							{visible.map((course, index) => (
								<ProgrammeCard key={course.id} course={course} index={index} />
							))}
						</div>
					)}
				</div>

				{pageCount > 1 ? (
					<nav className="ap-catalog-pages" aria-label={t("courses.pagination")}>
						<button type="button" onClick={() => goTo(currentPage - 1)} disabled={currentPage === 1}>
							<i className="ph ph-caret-left" aria-hidden />
							{t("courses.prevPage")}
						</button>
						{pageItems(currentPage, pageCount).map((item, index) =>
							item === "gap" ? (
								<span key={`gap-${index}`} className="ap-catalog-gap" aria-hidden>
									…
								</span>
							) : (
								<button
									key={item}
									type="button"
									className={item === currentPage ? "is-on" : ""}
									aria-current={item === currentPage ? "page" : undefined}
									aria-label={t("courses.pageLabel", { page: item })}
									onClick={() => goTo(item)}
								>
									{item}
								</button>
							)
						)}
						<button type="button" onClick={() => goTo(currentPage + 1)} disabled={currentPage === pageCount}>
							{t("courses.nextPage")}
							<i className="ph ph-caret-right" aria-hidden />
						</button>
					</nav>
				) : null}
			</div>
		</section>
	);
}
