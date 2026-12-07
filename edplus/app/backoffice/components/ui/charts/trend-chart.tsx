"use client";

import type { ReactNode } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatValue, type ValueFormat } from "../format";
import { ChartFrame, ChartTooltip, numberOf, type ChartRow } from "./chart-frame";
import { chartColor, useChartTheme, useReducedMotion, type ChartSeries } from "./theme";

// Evolução no tempo: uma ou várias séries, em linha ou área (empilhável).
export function TrendChart({
	title,
	data,
	xKey = "label",
	series,
	variant = "line",
	stacked = false,
	height = 260,
	format = "number",
	xLabel = "Período",
	summary,
	emptyLabel,
	className,
}: {
	// Nome do gráfico para leitores de ecrã ("Pedidos por semana").
	title: string;
	// Uma linha por ponto do eixo: { label: "3 Nov", proposal: 4, enrolment: 2 }.
	data: readonly ChartRow[];
	xKey?: string;
	series: readonly ChartSeries[];
	variant?: "line" | "area";
	// Empilha as áreas (partes de um todo ao longo do tempo).
	stacked?: boolean;
	height?: number;
	format?: ValueFormat;
	// Título da primeira coluna na tabela alternativa.
	xLabel?: string;
	// Frase visível por baixo do gráfico; sem ela há um resumo só para leitores de ecrã.
	summary?: ReactNode;
	emptyLabel?: string;
	className?: string;
}) {
	const theme = useChartTheme();
	const reducedMotion = useReducedMotion();
	const colored = series.map((item, index) => ({ ...item, stroke: chartColor(theme, item.color, index) }));
	const isEmpty = data.length === 0 || data.every((row) => series.every((item) => numberOf(row, item.key) === 0));
	const asArea = variant === "area" || stacked;

	const peak = Math.max(
		0,
		...data.map((row) =>
			stacked
				? series.reduce((sum, item) => sum + numberOf(row, item.key), 0)
				: Math.max(...series.map((item) => numberOf(row, item.key)))
		)
	);
	const axisWidth = Math.max(28, formatCompact(peak).length * 7 + 10);
	const fewPoints = data.length <= 2;

	const autoSummary = colored
		.map((item) => {
			const total = data.reduce((sum, row) => sum + numberOf(row, item.key), 0);
			const top = data.reduce((best, row) => (numberOf(row, item.key) > numberOf(best, item.key) ? row : best), data[0]);
			return top
				? `${item.label}: total ${formatValue(total, format)}, máximo ${formatValue(numberOf(top, item.key), format)} em ${top[xKey]}.`
				: "";
		})
		.join(" ");

	return (
		<ChartFrame
			title={title}
			summary={summary}
			autoSummary={autoSummary}
			height={height}
			isEmpty={isEmpty}
			emptyLabel={emptyLabel}
			className={className}
			legend={colored.map((item) => ({ label: item.label, color: item.stroke, line: !asArea }))}
			table={{
				columns: [xLabel, ...series.map((item) => item.label)],
				rows: data.map((row) => [
					String(row[xKey] ?? ""),
					...series.map((item) => formatValue(numberOf(row, item.key), format)),
				]),
			}}
		>
			<ResponsiveContainer width="100%" height="100%">
				<ComposedChart data={data as ChartRow[]} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
					<CartesianGrid vertical={false} stroke={theme.grid} />
					<XAxis
						dataKey={xKey}
						tickLine={false}
						axisLine={{ stroke: theme.grid }}
						tickMargin={8}
						minTickGap={20}
						interval="preserveStartEnd"
						// O Recharts mede os rótulos fora do gráfico: o tamanho tem de ir aqui também.
						tick={{ style: { fontSize: "12px" } }}
					/>
					<YAxis
						allowDecimals={format !== "number"}
						tickLine={false}
						axisLine={false}
						width={axisWidth}
						tickFormatter={(value: number) => formatCompact(value)}
					/>
					<Tooltip
						content={<ChartTooltip format={format} showTotal={stacked} />}
						cursor={{ stroke: theme.axis, strokeOpacity: 0.4 }}
						isAnimationActive={false}
					/>
					{colored.map((item) =>
						asArea ? (
							<Area
								key={item.key}
								type="monotone"
								dataKey={item.key}
								name={item.label}
								stackId={stacked ? "stack" : undefined}
								stroke={item.stroke}
								strokeWidth={2}
								fill={item.stroke}
								fillOpacity={stacked ? 0.55 : 0.12}
								dot={fewPoints ? { r: 4, fill: item.stroke, stroke: theme.surface, strokeWidth: 2 } : false}
								activeDot={{ r: 5, fill: item.stroke, stroke: theme.surface, strokeWidth: 2 }}
								isAnimationActive={!reducedMotion}
								animationDuration={400}
							/>
						) : (
							<Line
								key={item.key}
								type="monotone"
								dataKey={item.key}
								name={item.label}
								stroke={item.stroke}
								strokeWidth={2}
								strokeLinecap="round"
								strokeLinejoin="round"
								dot={fewPoints ? { r: 4, fill: item.stroke, stroke: theme.surface, strokeWidth: 2 } : false}
								activeDot={{ r: 5, fill: item.stroke, stroke: theme.surface, strokeWidth: 2 }}
								isAnimationActive={!reducedMotion}
								animationDuration={400}
							/>
						)
					)}
				</ComposedChart>
			</ResponsiveContainer>
		</ChartFrame>
	);
}
