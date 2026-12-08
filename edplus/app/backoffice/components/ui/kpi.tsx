import Link from "next/link";
import type { ReactNode } from "react";
import { formatDecimal, formatValue, type ValueFormat } from "./format";
import { Sparkline } from "./charts/sparkline";

export type KpiDelta = {
	// Variação face ao período anterior: em % por omissão, em pontos percentuais com unit "pp",
	// ou em valor absoluto com unit "abs".
	value: number;
	unit?: "%" | "pp" | "abs";
	// Subir é bom ("up", por omissão), descer é bom ("down") ou a direcção não tem leitura ("neutral").
	goodWhen?: "up" | "down" | "neutral";
	// Texto ao lado da variação; por omissão "vs. período anterior".
	label?: string;
};

export type KpiTone = "blue" | "orange" | "green" | "yellow" | "teal";

function DeltaChip({ delta }: { delta: KpiDelta }) {
	const { value, unit = "%", goodWhen = "up" } = delta;
	const rounded = Math.round(value * 10) / 10;
	const direction = rounded > 0 ? "up" : rounded < 0 ? "down" : "flat";
	const tone = direction === "flat" || goodWhen === "neutral" ? "neutral" : direction === goodWhen ? "good" : "bad";
	const icon = direction === "up" ? "ph-arrow-up-right" : direction === "down" ? "ph-arrow-down-right" : "ph-minus";
	const suffix = unit === "%" ? "%" : unit === "pp" ? " pp" : "";
	const amount = `${formatDecimal(Math.abs(rounded))}${suffix}`;
	const spoken = direction === "up" ? `Subiu ${amount}` : direction === "down" ? `Desceu ${amount}` : "Sem variação";

	return (
		<span className={`bo-delta is-${tone}`}>
			<i className={`ph ${icon}`} aria-hidden />
			<span aria-hidden>
				{direction === "up" ? "+" : direction === "down" ? "−" : ""}
				{amount}
			</span>
			<span className="sr-only">{spoken}</span>
		</span>
	);
}

// Indicador: rótulo, valor, variação face ao período anterior, nota e linha miniatura.
export function KpiCard({
	label,
	value,
	format = "number",
	unit,
	icon,
	tone = "blue",
	href,
	hint,
	delta,
	sparkline,
	highlight = false,
	size = "md",
	alert,
	className,
}: {
	label: string;
	// Um número é formatado com `format`; texto ou nós vão tal como chegam.
	value: number | string | ReactNode | null | undefined;
	format?: ValueFormat;
	// Unidade pequena depois do valor ("h", "dias").
	unit?: string;
	// Ícone Phosphor (classe "ph-...").
	icon?: string;
	tone?: KpiTone;
	href?: string;
	hint?: ReactNode;
	delta?: KpiDelta | null;
	// Série para a linha miniatura (do mais antigo para o mais recente).
	sparkline?: readonly number[];
	// Filete do trajecto no topo: para o indicador que conta mais no ecrã.
	highlight?: boolean;
	size?: "md" | "lg";
	// Estado de alerta: moldura, valor e ícone no tom de perigo ou de aviso. A cor não vai
	// sozinha: diga o problema por palavras no `hint` ("2 envios falhados").
	alert?: "danger" | "warning";
	className?: string;
}) {
	// Valor em texto ("8 h 48 min", "3 Dez 2026"): pode partir linha num cartão estreito,
	// em vez de sair pela margem. Os números formatados ficam sempre numa linha.
	const isText = typeof value !== "number" && value !== null && value !== undefined;
	const classes = [
		"bo-kpi",
		`admin-stat-tone-${tone}`,
		highlight ? "is-highlight" : "",
		size === "lg" ? "bo-kpi--lg" : "",
		isText ? "is-text" : "",
		alert ? `is-alert is-alert-${alert}` : "",
		className ?? "",
	]
		.filter(Boolean)
		.join(" ");
	const shown = typeof value === "number" ? formatValue(value, format) : (value ?? "—");
	const sparkTone =
		delta && delta.goodWhen !== "neutral" && delta.value !== 0
			? (delta.value > 0 ? "up" : "down") === (delta.goodWhen ?? "up")
				? "good"
				: "bad"
			: "brand";

	const content = (
		<>
			<div className="bo-kpi-head">
				<p className="bo-kpi-label">{label}</p>
				{icon ? (
					<span className="bo-kpi-icon" aria-hidden>
						<i className={`ph ${icon}`} />
					</span>
				) : null}
			</div>
			<div className="bo-kpi-body">
				<p className="bo-kpi-value">
					{shown}
					{/* Espaço verdadeiro antes da unidade: lê-se "6,5 h" (e não "6,5h") e é o ponto
					    onde a unidade passa para a linha de baixo quando o valor é texto. */}
					{unit ? <span className="bo-kpi-unit"> {unit}</span> : null}
				</p>
				{sparkline && sparkline.length > 1 ? <Sparkline values={sparkline} tone={sparkTone} /> : null}
			</div>
			{delta || hint ? (
				<div className="bo-kpi-foot">
					{delta ? <DeltaChip delta={delta} /> : null}
					{delta ? <span className="bo-kpi-hint">{delta.label ?? "vs. período anterior"}</span> : null}
					{hint ? <span className="bo-kpi-hint">{hint}</span> : null}
				</div>
			) : null}
		</>
	);

	if (href) {
		return (
			<Link href={href} className={classes}>
				{content}
			</Link>
		);
	}

	return <div className={classes}>{content}</div>;
}

// Grelha de indicadores. `columns` é o número de colunas em ecrãs largos (2 a 6);
// em ecrãs médios passa a 2 ou 3 e no telemóvel a 2.
export function KpiGrid({
	children,
	columns = 4,
	label,
	className,
}: {
	children: ReactNode;
	columns?: 2 | 3 | 4 | 5 | 6;
	// Nome do grupo para leitores de ecrã ("Indicadores comerciais").
	label?: string;
	className?: string;
}) {
	return (
		<div
			className={className ? `bo-kpi-grid ${className}` : "bo-kpi-grid"}
			data-cols={columns}
			role={label ? "group" : undefined}
			aria-label={label}
		>
			{children}
		</div>
	);
}
