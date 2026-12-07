"use client";

import { useMemo, useSyncExternalStore } from "react";

// Cores dos gráficos lidas dos tokens --bo-chart-* do backoffice.
// No servidor (e na hidratação) valem as próprias variáveis CSS, que já seguem o tema;
// no browser os valores são lidos de novo sempre que o tema muda.

export type ChartColor = 1 | 2 | 3 | 4 | 5 | 6 | "lost" | "muted";

export type ChartSeries = {
	// Chave do valor em cada linha de dados.
	key: string;
	label: string;
	// Posição na paleta (1 a 6), "lost" (vermelho: perdido/falhado) ou "muted" (cinzento).
	// Por omissão segue a ordem das séries. A cor acompanha a entidade, não a posição.
	color?: ChartColor;
};

export type ChartTheme = {
	series: readonly string[];
	lost: string;
	grid: string;
	axis: string;
	track: string;
	surface: string;
	text: string;
};

const TOKENS = {
	series: ["--bo-chart-1", "--bo-chart-2", "--bo-chart-3", "--bo-chart-4", "--bo-chart-5", "--bo-chart-6"],
	lost: "--bo-chart-lost",
	grid: "--bo-chart-grid",
	axis: "--bo-chart-axis",
	track: "--bo-chart-track",
	surface: "--bo-surface",
	text: "--bo-text",
} as const;

const CSS_VAR_THEME: ChartTheme = {
	series: TOKENS.series.map((token) => `var(${token})`),
	lost: `var(${TOKENS.lost})`,
	grid: `var(${TOKENS.grid})`,
	axis: `var(${TOKENS.axis})`,
	track: `var(${TOKENS.track})`,
	surface: `var(${TOKENS.surface})`,
	text: `var(${TOKENS.text})`,
};

function subscribeToTheme(callback: () => void) {
	const observer = new MutationObserver(callback);
	observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
	return () => observer.disconnect();
}

function readTheme(): ChartTheme {
	const shell = document.querySelector(".admin-shell");
	if (!shell) return CSS_VAR_THEME;
	const styles = getComputedStyle(shell);
	const read = (token: string) => styles.getPropertyValue(token).trim() || `var(${token})`;
	return {
		series: TOKENS.series.map(read),
		lost: read(TOKENS.lost),
		grid: read(TOKENS.grid),
		axis: read(TOKENS.axis),
		track: read(TOKENS.track),
		surface: read(TOKENS.surface),
		text: read(TOKENS.text),
	};
}

export function useChartTheme(): ChartTheme {
	// "" no servidor e durante a hidratação; depois o tema activo ("light" | "dark").
	const mode = useSyncExternalStore(
		subscribeToTheme,
		() => document.documentElement.dataset.theme ?? "light",
		() => ""
	);
	return useMemo(() => (mode === "" ? CSS_VAR_THEME : readTheme()), [mode]);
}

export function chartColor(theme: ChartTheme, color: ChartColor | undefined, index: number): string {
	if (color === "lost") return theme.lost;
	if (color === "muted") return theme.series[5];
	// Para lá da sexta série não se inventam cores: fica o cinzento.
	const slot = color ?? Math.min(index + 1, 6);
	return theme.series[slot - 1] ?? theme.series[5];
}

function subscribeToMotion(callback: () => void) {
	const query = window.matchMedia("(prefers-reduced-motion: reduce)");
	query.addEventListener("change", callback);
	return () => query.removeEventListener("change", callback);
}

export function useReducedMotion(): boolean {
	return useSyncExternalStore(
		subscribeToMotion,
		() => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
		() => true
	);
}
