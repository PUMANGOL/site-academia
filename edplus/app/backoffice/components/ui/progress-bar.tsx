import type { ReactNode } from "react";
import { formatPercent } from "./format";

// Barra de progresso ou de ocupação. O valor aparece sempre em texto, não só na barra.
export function ProgressBar({
	value,
	max = 100,
	label,
	ariaLabel,
	valueLabel,
	showValue = true,
	tone = "success",
	size = "md",
	className,
}: {
	value: number;
	max?: number;
	// Rótulo visível por cima da barra (também o nome acessível, se não houver `ariaLabel`).
	label?: string;
	// Nome acessível mais completo do que o rótulo visível (ou sem rótulo visível): numa lista
	// de barras iguais, "Ocupação de Condução Defensiva" em vez de só "Ocupação".
	ariaLabel?: string;
	// Texto do valor (por omissão a percentagem): "18 de 24 vagas".
	valueLabel?: ReactNode;
	showValue?: boolean;
	tone?: "success" | "brand" | "warning" | "danger" | "neutral" | "trajecto";
	size?: "sm" | "md";
	className?: string;
}) {
	const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
	const percent = Math.round(ratio * 1000) / 10;
	const classes = [
		"bo-progress",
		tone !== "success" ? `is-${tone}` : "",
		size === "sm" ? "is-sm" : "",
		ratio === 0 ? "is-empty" : "",
		className ?? "",
	]
		.filter(Boolean)
		.join(" ");
	const text = valueLabel ?? formatPercent(percent);

	return (
		<div className={classes}>
			{label || showValue ? (
				<div className="bo-progress-head">
					<span>{label}</span>
					{showValue ? <span className="bo-progress-value">{text}</span> : null}
				</div>
			) : null}
			<div
				className="bo-progress-track"
				role="progressbar"
				aria-label={ariaLabel ?? label ?? "Progresso"}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={Math.round(percent)}
				aria-valuetext={typeof text === "string" ? text : undefined}
			>
				<div className="bo-progress-fill" style={{ width: `${percent}%` }} />
			</div>
		</div>
	);
}
