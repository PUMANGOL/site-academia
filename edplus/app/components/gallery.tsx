"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Foto from "@/app/components/foto";
import {
	useBlockContent,
	type BlockData,
	type BlockItem,
} from "@/app/components/page-blocks/use-block-content";
import { pictureBySrc } from "@/app/data/imagery";
import { safeImageSrc } from "@/lib/safe-image";
import { track } from "@/lib/track";

// Galeria "Por dentro da Academia": fotografias reais da Academia com legenda.
//
// "strip": faixa com encaixe. No toque fica o scroll nativo; com o rato há
//   arrasto próprio (só depois de 6 px, e o clique que se segue não amplia),
//   botões anterior/seguinte e uma linha de progresso lisa.
// "mosaic": grelha sem buracos (a primeira fotografia maior, a última estica).
//
// Clicar numa fotografia amplia-a num <dialog> nativo: foco no botão de fechar,
// setas (botões e teclas), "Fotografia 3 de 8" anunciado, Escape fecha e o foco
// volta à miniatura da fotografia que estava à vista. Itens sem imagem válida
// são ignorados (a pré-visualização do construtor manda valores a meio).

type Shot = {
	src: string;
	caption: string;
	// Nome acessível: a legenda ou, sem ela, o texto alternativo do registo.
	label: string;
	// Proporção (largura / altura) para a faixa; 4:3 quando não se conhece.
	ratio: number;
};

const isItem = (value: unknown): value is BlockItem =>
	Boolean(value) && typeof value === "object" && !Array.isArray(value);

const reducedMotion = () =>
	typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Mosaico: colunas e filas de cada fotografia, sem deixar buracos.
// Ecrã largo (3 colunas): a primeira ocupa 2×2 e a última estica até ao fim da fila.
// Telemóvel (2 colunas): a primeira ocupa a largura toda e a última estica se ficar sozinha.
function mosaicSpan(index: number, total: number) {
	let lgCol = 1;
	let lgRow = 1;
	if (index === 0) {
		lgCol = total === 1 ? 3 : 2;
		lgRow = 2;
	} else if (total === 2) {
		lgRow = 2;
	} else if (index === total - 1) {
		lgCol = [1, 3, 2][total % 3];
	}
	const smCol = index === 0 || (index === total - 1 && total % 2 === 0) ? 2 : 1;
	const smRow = index === 0 ? 2 : 1;
	return { lgCol, lgRow, smCol, smRow };
}

const PREV = "M15 5l-7 7 7 7";
const NEXT = "M9 5l7 7-7 7";
const CLOSE = "M6 6l12 12M18 6L6 18";

function Glyph({ d }: { d: string }) {
	return (
		<svg
			className="ap-gal-ic"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d={d} />
		</svg>
	);
}

// Largura real de uma miniatura da faixa (gallery.css): a altura (15rem, ou
// 18.5rem a partir de 62rem) vezes a proporção da fotografia, no máximo 84vw.
function stripSizes(ratio: number) {
	const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 4 / 3;
	const small = 15 * r;
	const breakpoint = (small / 0.84).toFixed(1);
	return `(min-width: 62rem) ${(18.5 * r).toFixed(1)}rem, (min-width: ${breakpoint}rem) ${small.toFixed(1)}rem, 84vw`;
}

export default function Gallery({ data }: { data?: BlockData }) {
	const { t, locale, text, list, itemText } = useBlockContent("gallery", data);
	const mosaic = text("variant") === "mosaic";
	const id = useId();
	const shots: Shot[] = list("items")
		.filter(isItem)
		.flatMap((item) => {
			const source = safeImageSrc(item.image);
			if (!source) return [];
			const entry = pictureBySrc(source.src);
			const caption = itemText(item, "caption");
			return [
				{
					src: source.src,
					caption,
					label: caption || (entry ? (entry.alt[locale] ?? entry.alt.pt) : ""),
					ratio: entry && entry.height > 0 ? entry.width / entry.height : 4 / 3,
				},
			];
		});
	const total = shots.length;
	const [openBefore = "", openAfter = ""] = t("gallery.open").split("{caption}");

	// ---------- Ampliação ----------
	const dialog = useRef<HTMLDialogElement>(null);
	const box = useRef<HTMLDivElement>(null);
	const closer = useRef<HTMLButtonElement>(null);
	const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
	const downOnBackdrop = useRef(false);
	const swipe = useRef<{ x: number; y: number } | null>(null);
	const [shown, setShown] = useState<number | null>(null);
	// A lista pode encolher na pré-visualização: o índice nunca sai dela.
	const current = shown === null || !total ? null : Math.min(shown, total - 1);
	const shot = current === null ? null : shots[current];

	function enlarge(index: number) {
		setShown(index);
		const element = dialog.current;
		if (element && !element.open) {
			try {
				element.showModal();
			} catch {
				return;
			}
		}
		closer.current?.focus();
		track("galeria_ampliada", { foto: index + 1, total });
	}

	function go(step: number) {
		if (total < 2) return;
		setShown((value) => (value === null ? value : (Math.min(value, total - 1) + step + total) % total));
	}

	// ---------- Faixa ----------
	const strip = useRef<HTMLUListElement>(null);
	const bar = useRef<HTMLSpanElement>(null);
	const drag = useRef<{ pointer: number; x: number; left: number; moved: boolean } | null>(null);
	const settling = useRef(0);
	const swallowClick = useRef(false);
	const [edges, setEdges] = useState({ start: true, end: false, fit: false });

	// Posição da faixa: botões nas pontas e linha de progresso. Mede-se depois de
	// cada scroll e mudança de tamanho, numa só leitura por imagem do ecrã.
	useEffect(() => {
		const element = strip.current;
		if (!element) return;
		let frame = 0;
		const measure = () => {
			frame = 0;
			const max = element.scrollWidth - element.clientWidth;
			const fit = max <= 2;
			const start = element.scrollLeft <= 2;
			const end = element.scrollLeft >= max - 2;
			setEdges((prev) =>
				prev.start === start && prev.end === end && prev.fit === fit ? prev : { start, end, fit }
			);
			const thumb = bar.current;
			const rail = thumb?.parentElement;
			if (thumb && rail) {
				const size = fit ? 1 : element.clientWidth / element.scrollWidth;
				thumb.style.width = `${size * 100}%`;
				thumb.style.transform = `translateX(${fit ? 0 : (element.scrollLeft / max) * rail.clientWidth * (1 - size)}px)`;
			}
		};
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(measure);
		};
		const observer = new ResizeObserver(schedule);
		observer.observe(element);
		element.addEventListener("scroll", schedule, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			element.removeEventListener("scroll", schedule);
		};
	}, [mosaic, total]);

	const snapPadding = (element: HTMLElement) => parseFloat(getComputedStyle(element).scrollPaddingLeft) || 0;
	const itemsOf = (element: HTMLElement) => Array.from(element.querySelectorAll<HTMLElement>(".ap-gal-item"));

	// Anterior/seguinte: a primeira fotografia cortada à direita passa a ser a
	// primeira à vista (ou recua o mesmo tanto).
	function page(direction: 1 | -1) {
		const element = strip.current;
		if (!element) return;
		const padding = snapPadding(element);
		const view = element.clientWidth - padding * 2;
		const items = itemsOf(element);
		let target = 0;
		if (direction > 0) {
			const next = items.find((item) => item.offsetLeft + item.offsetWidth > element.scrollLeft + padding + view + 1);
			target = next ? next.offsetLeft - padding : element.scrollWidth;
		} else {
			const back = items.find((item) => item.offsetLeft - padding >= element.scrollLeft - view - 1);
			target = back ? back.offsetLeft - padding : 0;
		}
		element.scrollTo({ left: Math.max(target, 0), behavior: reducedMotion() ? "auto" : "smooth" });
	}

	// Depois de arrastar: assenta na fotografia mais próxima, um pouco além do
	// ponto largado no sentido do arrasto. O encaixe volta quando o scroll acaba.
	function settle(element: HTMLUListElement, moved: number) {
		const token = ++settling.current;
		const done = () => {
			if (settling.current === token) delete element.dataset.drag;
		};
		const padding = snapPadding(element);
		const max = element.scrollWidth - element.clientWidth;
		const aim = element.scrollLeft - moved * 0.25;
		let target = element.scrollLeft;
		let best = Infinity;
		for (const item of itemsOf(element)) {
			const left = Math.min(Math.max(item.offsetLeft - padding, 0), max);
			if (Math.abs(left - aim) < best) {
				best = Math.abs(left - aim);
				target = left;
			}
		}
		if (reducedMotion() || Math.abs(target - element.scrollLeft) < 1) {
			element.scrollLeft = target;
			done();
			return;
		}
		element.addEventListener("scrollend", done, { once: true });
		window.setTimeout(done, 800);
		element.scrollTo({ left: target, behavior: "smooth" });
	}

	function onStripDown(event: PointerEvent<HTMLUListElement>) {
		if (event.pointerType !== "mouse" || event.button !== 0) return;
		drag.current = { pointer: event.pointerId, x: event.clientX, left: event.currentTarget.scrollLeft, moved: false };
	}

	function onStripMove(event: PointerEvent<HTMLUListElement>) {
		const state = drag.current;
		if (!state || state.pointer !== event.pointerId) return;
		const dx = event.clientX - state.x;
		if (!state.moved) {
			if (Math.abs(dx) < 6) return;
			state.moved = true;
			settling.current += 1;
			event.currentTarget.setPointerCapture(event.pointerId);
			event.currentTarget.dataset.drag = "";
		}
		event.currentTarget.scrollLeft = state.left - dx;
	}

	function onStripUp(event: PointerEvent<HTMLUListElement>) {
		const state = drag.current;
		if (!state || state.pointer !== event.pointerId) return;
		drag.current = null;
		if (!state.moved) return;
		const element = event.currentTarget;
		if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
		// O clique que o navegador manda a seguir ao arrasto não amplia a fotografia.
		swallowClick.current = true;
		window.setTimeout(() => {
			swallowClick.current = false;
		}, 0);
		settle(element, event.clientX - state.x);
	}

	const thumbFor = (item: Shot, index: number, sizes: string) => (
		<button
			ref={(element) => {
				thumbs.current[index] = element;
			}}
			type="button"
			className="ap-gal-thumb"
			aria-haspopup="dialog"
			onClick={() => enlarge(index)}
		>
			<Foto picture={item.src} decorative sizes={sizes} className="ap-gal-photo" />
			<span className="ap-gal-cap">
				<span className="visually-hidden">{openBefore}</span>
				{item.caption || (
					<span className="visually-hidden">{item.label || t("gallery.counter", { n: index + 1, total })}</span>
				)}
				<span className="visually-hidden">{openAfter}</span>
			</span>
		</button>
	);

	return (
		<section id="galeria" className="ap-sec ap-gal">
			<div className="container">
				<div className="ap-gal-head">
					{text("kicker") ? <p className="ap-kicker">{text("kicker")}</p> : null}
					<h2 data-r>{text("title")}</h2>
					{text("lead") ? <p className="ap-sub">{text("lead")}</p> : null}
				</div>

				{total && mosaic ? (
					<ul className="ap-gal-grid" aria-label={t("gallery.listLabel")} data-r>
						{shots.map((item, index) => {
							const span = mosaicSpan(index, total);
							return (
								<li
									key={`${item.src}-${index}`}
									className="ap-gal-item"
									style={
										{
											"--lg-c": span.lgCol,
											"--lg-r": span.lgRow,
											"--sm-c": span.smCol,
											"--sm-r": span.smRow,
										} as CSSProperties
									}
								>
									{thumbFor(item, index, `(min-width: 48rem) ${span.lgCol * 30}vw, ${span.smCol * 50}vw`)}
								</li>
							);
						})}
					</ul>
				) : null}

				{total && !mosaic ? (
					<>
						<ul
							ref={strip}
							id={`${id}-strip`}
							className="ap-gal-strip ap-rail ap-rail-bleed"
							aria-label={t("gallery.listLabel")}
							data-r
							onPointerDown={onStripDown}
							onPointerMove={onStripMove}
							onPointerUp={onStripUp}
							onPointerCancel={onStripUp}
							onClickCapture={(event) => {
								if (!swallowClick.current) return;
								swallowClick.current = false;
								event.preventDefault();
								event.stopPropagation();
							}}
							onDragStart={(event) => event.preventDefault()}
						>
							{shots.map((item, index) => (
								<li
									key={`${item.src}-${index}`}
									className="ap-gal-item"
									style={{ "--ar": item.ratio.toFixed(3) } as CSSProperties}
								>
									{thumbFor(item, index, stripSizes(item.ratio))}
								</li>
							))}
						</ul>
						<div className="ap-gal-foot" hidden={edges.fit}>
							<span className="ap-gal-progress" aria-hidden="true">
								<span ref={bar} />
							</span>
							<div className="ap-gal-ctrl">
								<button
									type="button"
									className="ap-gal-arrow"
									aria-label={t("gallery.prev")}
									aria-controls={`${id}-strip`}
									aria-disabled={edges.start || undefined}
									onClick={() => {
										if (!edges.start) page(-1);
									}}
								>
									<Glyph d={PREV} />
								</button>
								<button
									type="button"
									className="ap-gal-arrow"
									aria-label={t("gallery.next")}
									aria-controls={`${id}-strip`}
									aria-disabled={edges.end || undefined}
									onClick={() => {
										if (!edges.end) page(1);
									}}
								>
									<Glyph d={NEXT} />
								</button>
							</div>
						</div>
					</>
				) : null}
			</div>

			{total ? (
				<dialog
					ref={dialog}
					className="ap-gal-dlg"
					aria-label={t("gallery.dialog")}
					// O contador e a legenda descrevem o diálogo: lêem-se ao abrir (a região
					// viva só anuncia as mudanças feitas depois, com as setas).
					aria-describedby={`${id}-count`}
					onClose={(event) => {
						if (event.currentTarget.open) return;
						const back = current;
						setShown(null);
						if (back !== null) thumbs.current[back]?.focus();
					}}
					onKeyDown={(event) => {
						if (event.key === "ArrowRight") {
							event.preventDefault();
							go(1);
						} else if (event.key === "ArrowLeft") {
							event.preventDefault();
							go(-1);
						}
					}}
					// O clique fora da fotografia fecha, se o botão do rato também desceu fora.
					onPointerDown={(event) => {
						downOnBackdrop.current = event.target === event.currentTarget || event.target === box.current;
					}}
					onClick={(event) => {
						const outside = downOnBackdrop.current;
						downOnBackdrop.current = false;
						if (outside && (event.target === event.currentTarget || event.target === box.current)) {
							event.currentTarget.close();
						}
					}}
				>
					<div ref={box} className="ap-gal-box">
						<button
							ref={closer}
							type="button"
							className="ap-gal-btn ap-gal-close"
							aria-label={t("gallery.close")}
							onClick={() => dialog.current?.close()}
						>
							<Glyph d={CLOSE} />
						</button>
						{shot ? (
							<figure
								className="ap-gal-figure"
								// No toque, deslizar para o lado muda de fotografia.
								onPointerDown={(event) => {
									swipe.current = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
								}}
								onPointerUp={(event) => {
									const start = swipe.current;
									swipe.current = null;
									if (!start) return;
									const dx = event.clientX - start.x;
									const dy = event.clientY - start.y;
									if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
								}}
								onPointerCancel={() => {
									swipe.current = null;
								}}
							>
								<Foto
									key={shot.src}
									picture={shot.src}
									alt={shot.label}
									sizes="(min-width: 62rem) 80vw, 100vw"
									className="ap-gal-big"
								/>
								{shot.caption ? <figcaption className="ap-gal-caption">{shot.caption}</figcaption> : null}
							</figure>
						) : (
							<div />
						)}
						<div className="ap-gal-bar">
							{total > 1 ? (
								<button
									type="button"
									className="ap-gal-btn"
									aria-label={t("gallery.prevPhoto")}
									onClick={() => go(-1)}
								>
									<Glyph d={PREV} />
								</button>
							) : null}
							<p id={`${id}-count`} className="ap-gal-count" role="status">
								{shot && current !== null ? (
									<>
										{t("gallery.counter", { n: current + 1, total })}
										{shot.caption ? <span className="visually-hidden">: {shot.caption}</span> : null}
									</>
								) : null}
							</p>
							{total > 1 ? (
								<button
									type="button"
									className="ap-gal-btn"
									aria-label={t("gallery.nextPhoto")}
									onClick={() => go(1)}
								>
									<Glyph d={NEXT} />
								</button>
							) : null}
						</div>
					</div>
				</dialog>
			) : null}
		</section>
	);
}
