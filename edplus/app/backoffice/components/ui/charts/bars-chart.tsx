"use client";

import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatValue, type ValueFormat } from "../format";
import { ChartFrame, ChartTooltip, numberOf, truncate, type ChartRow } from "./chart-frame";
import { chartColor, useChartTheme, useReducedMotion, type ChartSeries } from "./theme";

// Igual ao CSS dos eixos (12 px), para as medições do Recharts baterem certo com o desenho.
const TICK_STYLE = { style: { fontSize: "12px" } } as const;

// Comparação entre categorias: colunas (vertical) ou barras deitadas (horizontal),
// com uma ou várias séries, lado a lado ou empilhadas.
export function BarsChart({
	title,
	data,
	xKey = "label",
	series,
	orientation = "vertical",
	stacked = false,
	height,
	format = "number",
	xLabel = "Categoria",
	valueLabels,
	summary,
	emptyLabel,
	className,
}: {
	// Nome do gráfico para leitores de ecrã.
	title: string;
	// Uma linha por categoria: { label: "HSSE", value: 12 }.
	data: readonly ChartRow[];
	xKey?: string;
	series: readonly ChartSeries[];
	// "vertical": colunas (tempo, poucas categorias). "horizontal": barras (rankings, nomes compridos).
	orientation?: "vertical" | "horizontal";
	stacked?: boolean;
	// Por omissão 260 px nas colunas; nas barras cresce com o número de linhas.
	height?: number;
	format?: ValueFormat;
	xLabel?: string;
	// Valor escrito na ponta de cada barra; por omissão só com uma série e poucas categorias.
	valueLabels?: boolean;
	summary?: ReactNode;
	emptyLabel?: string;
	className?: string;
}) {
	const theme = useChartTheme();
	const reducedMotion = useReducedMotion();
	const horizontal = orientation === "horizontal";
	const colored = series.map((item, index) => ({ ...item, fill: chartColor(theme, item.color, index) }));
	const isEmpty = data.length === 0 || data.every((row) => series.every((item) => numberOf(row, item.key) === 0));
	const single = series.length === 1;
	const showLabels = valueLabels ?? (single && data.length <= 12);
	const plotHeight = height ?? (horizontal ? Math.max(120, data.length * 36 + 12) : 260);

	const peak = Math.max(
		0,
		...data.map((row) =>
			stacked
				? series.reduce((sum, item) => sum + numberOf(row, item.key), 0)
				: Math.max(...series.map((item) => numberOf(row, item.key)))
		)
	);
	const valueWidth = formatValue(peak, format).length * 7 + 12;
	// Rótulos das barras deitadas: até 152 px; os mais compridos partem em duas linhas.
	const categoryWidth = Math.min(
		152,
		Math.max(48, ...data.map((row) => truncate(String(row[xKey] ?? ""), 36).length * 6.6 + 12))
	);
	const lastIndex = colored.length - 1;

	const top = single
		? data.reduce((best, row) => (numberOf(row, series[0].key) > numberOf(best, series[0].key) ? row : best), data[0])
		: undefined;
	const autoSummary =
		single && top
			? `${series[0].label}: ${data.length} ${data.length === 1 ? "categoria" : "categorias"}; a maior é ${top[xKey]} com ${formatValue(numberOf(top, series[0].key), format)}.`
			: `${series.map((item) => item.label).join(", ")} por ${xLabel.toLowerCase()}.`;

	return (
		<ChartFrame
			title={title}
			summary={summary}
			autoSummary={autoSummary}
			height={plotHeight}
			isEmpty={isEmpty}
			emptyLabel={emptyLabel}
			className={className}
			legend={colored.map((item) => ({ label: item.label, color: item.fill }))}
			table={{
				columns: [xLabel, ...series.map((item) => item.label)],
				rows: data.map((row) => [
					String(row[xKey] ?? ""),
					...series.map((item) => formatValue(numberOf(row, item.key), format)),
				]),
			}}
		>
			<ResponsiveContainer width="100%" height="100%">
				<BarChart
					data={data as ChartRow[]}
					layout={horizontal ? "vertical" : "horizontal"}
					margin={
						horizontal
							? { top: 0, right: showLabels ? valueWidth : 12, bottom: 0, left: 0 }
							: { top: showLabels ? 20 : 8, right: 8, bottom: 0, left: 0 }
					}
					barCategoryGap={horizontal ? 8 : "24%"}
					barGap={2}
				>
					<CartesianGrid horizontal={!horizontal} vertical={horizontal} stroke={theme.grid} />
					{/* Sem fragmentos: o Recharts 2 só reconhece os eixos que são filhos directos do gráfico. */}
					{horizontal ? (
						<XAxis type="number" hide allowDecimals={format !== "number"} />
					) : (
						<XAxis
							dataKey={xKey}
							tickLine={false}
							axisLine={{ stroke: theme.grid }}
							tickMargin={8}
							minTickGap={8}
							interval="preserveStartEnd"
							tick={TICK_STYLE}
							tickFormatter={(value: string) => truncate(String(value), 14)}
						/>
					)}
					{horizontal ? (
						<YAxis
							type="category"
							dataKey={xKey}
							tickLine={false}
							axisLine={false}
							width={categoryWidth}
							interval={0}
							// O Recharts mede o texto fora do gráfico: sem o tamanho aqui, parte linhas a mais.
							tick={TICK_STYLE}
							tickFormatter={(value: string) => truncate(String(value), 36)}
						/>
					) : (
						<YAxis
							allowDecimals={format !== "number"}
							tickLine={false}
							axisLine={false}
							width={Math.max(28, formatCompact(peak).length * 7 + 10)}
							tickFormatter={(value: number) => formatCompact(value)}
						/>
					)}
					<Tooltip
						content={<ChartTooltip format={format} showTotal={stacked} />}
						cursor={{ fill: theme.axis, fillOpacity: 0.08 }}
						isAnimationActive={false}
					/>
					{colored.map((item, index) => {
						// Ponta arredondada só no fim da barra (na pilha, só no último segmento).
						const rounded = !stacked || index === lastIndex;
						const radius: [number, number, number, number] = rounded
							? horizontal
								? [0, 4, 4, 0]
								: [4, 4, 0, 0]
							: [0, 0, 0, 0];
						return (
							<Bar
								key={item.key}
								dataKey={item.key}
								name={item.label}
								stackId={stacked ? "stack" : undefined}
								fill={item.fill}
								// Separador de 2 px na cor da superfície entre segmentos empilhados.
								stroke={stacked ? theme.surface : undefined}
								strokeWidth={stacked ? 2 : 0}
								radius={radius}
								maxBarSize={horizontal ? 22 : 40}
								isAnimationActive={!reducedMotion}
								animationDuration={400}
							>
								{showLabels && single ? (
									<LabelList
										dataKey={item.key}
										position={horizontal ? "right" : "top"}
										offset={6}
										fill={theme.text}
										fontSize={12}
										fontWeight={600}
										formatter={(value: number) => (value ? formatValue(value, format) : "")}
									/>
								) : null}
							</Bar>
						);
					})}
				</BarChart>
			</ResponsiveContainer>
		</ChartFrame>
	);
}
