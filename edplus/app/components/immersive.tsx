"use client";

import { useEffect } from "react";

// Profundidade com o ponteiro: dentro de um elemento data-stage, as camadas
// data-depth deslocam-se alguns píxeis conforme a posição do rato (o CSS está em
// imersao/base.css e lê --px e --py, de -1 a 1). Só com rato e sem movimento
// reduzido; em ecrãs de toque não faz nada.
export default function Immersive() {
	useEffect(() => {
		const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
		const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
		if (!fine.matches || calm.matches) return;

		let frame = 0;
		let stage: HTMLElement | null = null;
		let x = 0;
		let y = 0;

		const apply = () => {
			frame = 0;
			if (!stage) return;
			stage.style.setProperty("--px", x.toFixed(3));
			stage.style.setProperty("--py", y.toFixed(3));
		};

		const reset = (element: HTMLElement | null) => {
			if (!element) return;
			element.style.setProperty("--px", "0");
			element.style.setProperty("--py", "0");
		};

		const onMove = (event: PointerEvent) => {
			if (event.pointerType && event.pointerType !== "mouse") return;
			const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-stage]") : null;
			if (target !== stage) {
				reset(stage);
				stage = target;
			}
			if (!stage) return;
			const box = stage.getBoundingClientRect();
			if (!box.width || !box.height) return;
			x = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1));
			y = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1));
			if (!frame) frame = window.requestAnimationFrame(apply);
		};

		const onLeave = () => {
			reset(stage);
			stage = null;
		};

		document.addEventListener("pointermove", onMove, { passive: true });
		document.documentElement.addEventListener("pointerleave", onLeave);
		return () => {
			window.cancelAnimationFrame(frame);
			document.removeEventListener("pointermove", onMove);
			document.documentElement.removeEventListener("pointerleave", onLeave);
			reset(stage);
		};
	}, []);

	return null;
}
