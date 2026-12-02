"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Movimento do site: os conteúdos marcados com data-r sobem 16 px e assentam,
// uma só vez, quando entram no ecrã. Nada se move para quem pede menos
// movimento, e sem JavaScript tudo fica visível.
export default function Reveal() {
	const pathname = usePathname();

	// Barra de progresso do topo: onde o CSS ainda não segue o scroll
	// (animation-timeline), acompanha-o aqui.
	useEffect(() => {
		if (typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()")) return;
		let frame = 0;
		const update = () => {
			frame = 0;
			const bar = document.querySelector<HTMLElement>(".ap-progress");
			if (!bar) return;
			const max = document.documentElement.scrollHeight - window.innerHeight;
			bar.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`;
		};
		const onScroll = () => {
			if (!frame) frame = window.requestAnimationFrame(update);
		};
		update();
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll);
		return () => {
			window.cancelAnimationFrame(frame);
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
		};
	}, [pathname]);

	useEffect(() => {
		if (typeof IntersectionObserver === "undefined") return;
		if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;

		const root = document.documentElement;
		const seen = new WeakSet<Element>();
		const io = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) continue;
					entry.target.classList.add("is-vis");
					io.unobserve(entry.target);
				}
			},
			{ rootMargin: "0px 0px -6% 0px", threshold: 0.06 }
		);

		const scan = () => {
			const first = !root.classList.contains("ap-anim");
			for (const element of document.querySelectorAll("[data-r]:not(.is-vis)")) {
				if (seen.has(element)) continue;
				seen.add(element);
				// O que já está à vista quando a página abre não volta a esconder-se.
				if (first && element.getBoundingClientRect().top < window.innerHeight) {
					element.classList.add("is-vis");
				} else {
					io.observe(element);
				}
			}
			root.classList.add("ap-anim");
		};

		scan();
		// Conteúdo que entra depois (separadores, filtros do catálogo).
		const mo = new MutationObserver(scan);
		mo.observe(document.body, { childList: true, subtree: true });
		return () => {
			mo.disconnect();
			io.disconnect();
		};
	}, [pathname]);

	return null;
}
