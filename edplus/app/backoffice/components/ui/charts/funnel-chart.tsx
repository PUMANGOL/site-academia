import Link from "next/link";
import type { ReactNode } from "react";
import { formatPercent, formatValue, share, type ValueFormat } from "../format";

export type FunnelStep = {
	label: string;
	value: number;
	// Nota por baixo da barra, em vez da taxa calculada.
	hint?: ReactNode;
};

// Funil em barras simples (CSS): cada passo com o valor e a taxa face ao passo anterior.
export function FunnelChart({
	title,
	steps,
	format = "number",
	highlightLast = true,
	emptyLabel = "Sem dados para o período escolhido.",
	className,
}: {
	// Nome do funil para leitores de ecrã.
	title: string;
	// Do topo para o fundo: Recebidos, Em tratamento, Fechados, Ganhos.
	steps: readonly FunnelStep[];
	format?: ValueFormat;
	// O último passo a verde (o resultado que interessa).
	highlightLast?: boolean;
	emptyLabel?: string;
	className?: string;
}) {
	const first = steps[0]?.value ?? 0;
	const peak = Math.max(0, ...steps.map((step) => step.value));

	if (steps.length === 0 || peak === 0) {
		return (
			<div className="bo-chart-empty" role="group" aria-label={title}>
				<i className="ph ph-funnel" aria-hidden />
				<span>{emptyLabel}</span>
			</div>
		);
	}

	return (
		<ol className={className ? `bo-funnel ${className}` : "bo-funnel"} aria-label={title}>
			{steps.map((step, index) => {
				const previous = index > 0 ? steps[index - 1].value : null;
				const isLast = index === steps.length - 1;
				return (
					<li key={step.label} className={`bo-funnel-step${isLast && highlightLast ? " is-final" : ""}`}>
						<div className="bo-funnel-head">
							<span className="bo-funnel-label">{step.label}</span>
							<span className="bo-funnel-value">{formatValue(step.value, format)}</span>
						</div>
						<div className="bo-funnel-track" aria-hidden>
							<div className="bo-funnel-bar" style={{ width: `${share(step.value, peak)}%` }} />
						</div>
						{step.hint ? (
							<p className="bo-funnel-rate">{step.hint}</p>
						) : previous !== null ? (
							<p className="bo-funnel-rate">
								{previous > 0 ? `${formatPercent(Math.round(share(step.value, previous)))} do passo anterior` : "Sem passo anterior"}
								{index > 1 && first > 0 ? ` · ${formatPercent(Math.round(share(step.value, first)))} do total` : ""}
							</p>
						) : null}
					</li>
				);
			})}
		</ol>
	);
}

export type BarListItem = {
	label: string;
	value: number;
	// Ligação no rótulo (a ficha do programa, a página de origem).
	href?: string;
	hint?: ReactNode;
};

// Ranking em barras simples (CSS), para nomes compridos: o rótulo fica por cima da barra
// e nunca é cortado. Alternativa ao BarsChart horizontal.
export function BarList({
	title,
	items,
	format = "number",
	limit,
	emptyLabel = "Sem dados para o período escolhido.",
	className,
}: {
	title: string;
	// Já ordenados (normalmente do maior para o menor).
	items: readonly BarListItem[];
	format?: ValueFormat;
	// Mostra só os primeiros `limit`.
	limit?: number;
	emptyLabel?: string;
	className?: string;
}) {
	const shown = limit ? items.slice(0, limit) : items;
	const peak = Math.max(0, ...shown.map((item) => item.value));

	if (shown.length === 0 || peak === 0) {
		return (
			<div className="bo-chart-empty" role="group" aria-label={title}>
				<i className="ph ph-chart-bar-horizontal" aria-hidden />
				<span>{emptyLabel}</span>
			</div>
		);
	}

	return (
		<ol className={className ? `bo-barlist ${className}` : "bo-barlist"} aria-label={title}>
			{shown.map((item) => (
				<li key={item.label}>
					<div className="bo-funnel-head">
						{item.href ? (
							<Link className="bo-funnel-label" href={item.href}>
								{item.label}
							</Link>
						) : (
							<span className="bo-funnel-label">{item.label}</span>
						)}
						<span className="bo-barlist-value">{formatValue(item.value, format)}</span>
					</div>
					<div className="bo-barlist-track" aria-hidden>
						<div className="bo-barlist-bar" style={{ width: `${share(item.value, peak)}%` }} />
					</div>
					{item.hint ? <p className="bo-funnel-rate">{item.hint}</p> : null}
				</li>
			))}
		</ol>
	);
}
