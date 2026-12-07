"use client";

import type { ReactNode } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatPercent, formatValue, share, type ValueFormat } from "../format";
import { ChartTooltip } from "./chart-frame";
import { chartColor, useChartTheme, useReducedMotion, type ChartColor } from "./theme";

export type DonutSlice = {
	label: string;
	value: number;
	color?: ChartColor;
};

// Partes de um todo (até seis fatias; o resto junta-se em "Outros").
// A legenda ao lado traz o valor e a percentagem de cada parte: não se lê só pela cor.
export function DonutChart({
	title,
	data,
	format = "number",
	centerLabel = "Total",
	maxSlices = 6,
	summary,
	emptyLabel = "Sem dados para o período escolhido.",
	className,
}: {
	// Nome do gráfico para leitores de ecrã.
	title: string;
	data: readonly DonutSlice[];
	format?: ValueFormat;
	// Texto por baixo do total, ao centro.
	centerLabel?: string;
	maxSlices?: number;
	summary?: ReactNode;
	emptyLabel?: string;
	className?: string;
}) {
	const theme = useChartTheme();
	const reducedMotion = useReducedMotion();

	// As cores atribuem-se pela ordem recebida, antes de retirar os zeros: a cor é da entidade.
	const colored = data.map((slice, index) => ({ ...slice, fill: chartColor(theme, slice.color, index) }));
	const positive = colored.filter((slice) => slice.value > 0);
	const limit = Math.max(2, Math.min(maxSlices, 6));
	const slices =
		positive.length > limit
			? [
					...positive.slice(0, limit - 1),
					{
						label: "Outros",
						value: positive.slice(limit - 1).reduce((sum, slice) => sum + slice.value, 0),
						fill: theme.series[5],
					},
				]
			: positive;
	const total = slices.reduce((sum, slice) => sum + slice.value, 0);

	if (total === 0) {
		return (
			<figure className={className ? `bo-chart ${className}` : "bo-chart"} role="group" aria-label={title}>
				<div className="bo-chart-plot" style={{ height: 176 }}>
					<div className="bo-chart-empty">
						<i className="ph ph-chart-donut" aria-hidden />
						<span>{emptyLabel}</span>
					</div>
				</div>
			</figure>
		);
	}

	return (
		<figure className={className ? `bo-chart ${className}` : "bo-chart"} role="group" aria-label={title}>
			<div className="bo-donut">
				<div className="bo-donut-plot" aria-hidden>
					<div style={{ position: "absolute", inset: 0 }}>
						<ResponsiveContainer width="100%" height="100%">
							<PieChart>
								<Tooltip
									content={<ChartTooltip format={format} />}
									isAnimationActive={false}
									wrapperStyle={{ zIndex: 2 }}
								/>
								<Pie
									data={slices}
									dataKey="value"
									nameKey="label"
									innerRadius="66%"
									outerRadius="100%"
									startAngle={90}
									endAngle={-270}
									// Separador de 2 px na cor da superfície entre fatias.
									stroke={theme.surface}
									strokeWidth={2}
									isAnimationActive={!reducedMotion}
									animationDuration={400}
								>
									{slices.map((slice) => (
										<Cell key={slice.label} fill={slice.fill} />
									))}
								</Pie>
							</PieChart>
						</ResponsiveContainer>
					</div>
					<div className="bo-donut-center">
						<strong>{formatValue(total, format)}</strong>
						<span>{centerLabel}</span>
					</div>
				</div>
				<ul className="bo-donut-legend">
					{slices.map((slice) => (
						<li key={slice.label}>
							<span className="bo-chart-swatch" style={{ backgroundColor: slice.fill }} aria-hidden />
							<span className="bo-donut-legend-label">{slice.label}</span>
							<span className="bo-donut-legend-value">{formatValue(slice.value, format)}</span>
							<span className="bo-donut-legend-share">{formatPercent(Math.round(share(slice.value, total)))}</span>
						</li>
					))}
				</ul>
			</div>
			{summary ? (
				<figcaption className="bo-chart-summary">{summary}</figcaption>
			) : (
				<figcaption className="sr-only">
					{`${centerLabel}: ${formatValue(total, format)}, em ${slices.length} ${slices.length === 1 ? "parte" : "partes"}.`}
				</figcaption>
			)}
		</figure>
	);
}
