"use client";

import type { ReactNode } from "react";
import { formatValue, type ValueFormat } from "../format";

export type ChartRow = Record<string, string | number | null | undefined>;

export type LegendEntry = { label: string; color: string; line?: boolean };

// Moldura comum dos gráficos: área de desenho, legenda, estado vazio e a versão em texto
// (resumo e tabela) para quem não vê o desenho.
export function ChartFrame({
	title,
	summary,
	autoSummary,
	height,
	isEmpty,
	emptyLabel = "Sem dados para o período escolhido.",
	legend,
	table,
	children,
	className,
}: {
	// Nome do gráfico para leitores de ecrã.
	title: string;
	// Frase visível por baixo do gráfico.
	summary?: ReactNode;
	// Frase só para leitores de ecrã, quando não há `summary`.
	autoSummary?: string;
	height: number;
	isEmpty: boolean;
	emptyLabel?: string;
	legend?: readonly LegendEntry[];
	table?: { columns: readonly string[]; rows: readonly (readonly (string | number)[])[] };
	children: ReactNode;
	className?: string;
}) {
	return (
		<figure className={className ? `bo-chart ${className}` : "bo-chart"} role="group" aria-label={title}>
			<div className="bo-chart-plot" style={{ height }} aria-hidden={isEmpty ? undefined : true}>
				{isEmpty ? (
					<div className="bo-chart-empty">
						<i className="ph ph-chart-line" aria-hidden />
						<span>{emptyLabel}</span>
					</div>
				) : (
					children
				)}
			</div>
			{!isEmpty && legend && legend.length > 1 ? (
				<ul className="bo-chart-legend" aria-hidden>
					{legend.map((entry) => (
						<li key={entry.label}>
							<span
								className={entry.line ? "bo-chart-swatch is-line" : "bo-chart-swatch"}
								style={{ backgroundColor: entry.color }}
							/>
							{entry.label}
						</li>
					))}
				</ul>
			) : null}
			{summary ? (
				<figcaption className="bo-chart-summary">{summary}</figcaption>
			) : !isEmpty && autoSummary ? (
				<figcaption className="sr-only">{autoSummary}</figcaption>
			) : null}
			{/* A tabela fica dentro de um bloco .sr-only e não é ela própria .sr-only: uma tabela
			    ignora width: 1px e cresce até ao tamanho do conteúdo, o que alargava a página
			    (deslocamento lateral no telemóvel e a 1024 px). O bloco de 1 px corta-a. */}
			{!isEmpty && table ? (
				<div className="sr-only">
					<table>
						<caption>{title}</caption>
						<thead>
							<tr>
								{table.columns.map((column) => (
									<th key={column} scope="col">
										{column}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{table.rows.map((row, rowIndex) => (
								<tr key={rowIndex}>
									{row.map((cell, cellIndex) =>
										cellIndex === 0 ? (
											<th key={cellIndex} scope="row">
												{cell}
											</th>
										) : (
											<td key={cellIndex}>{cell}</td>
										)
									)}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			) : null}
		</figure>
	);
}

type TooltipEntry = { name?: string | number; value?: unknown; color?: string; dataKey?: string | number };

// Conteúdo dos tooltips do Recharts, com as classes do backoffice.
export function ChartTooltip({
	active,
	payload,
	label,
	format = "number",
	showTotal = false,
	labelFormatter,
}: {
	active?: boolean;
	payload?: readonly TooltipEntry[];
	label?: string | number;
	format?: ValueFormat;
	// Soma das séries (gráficos empilhados).
	showTotal?: boolean;
	labelFormatter?: (label: string) => string;
}) {
	if (!active || !payload?.length) return null;
	const rows = payload.filter((entry) => typeof entry.value === "number");
	if (rows.length === 0) return null;
	const total = rows.reduce((sum, entry) => sum + (entry.value as number), 0);
	const title = label === undefined || label === "" ? null : labelFormatter ? labelFormatter(String(label)) : String(label);

	return (
		<div className="bo-chart-tooltip">
			{title ? <strong className="bo-chart-tooltip-title">{title}</strong> : null}
			{rows.map((entry) => (
				<div key={String(entry.dataKey ?? entry.name)} className="bo-chart-tooltip-row">
					<span className="bo-chart-tooltip-name">
						<span className="bo-chart-swatch" style={{ backgroundColor: entry.color }} />
						{entry.name}
					</span>
					<span className="bo-chart-tooltip-value">{formatValue(entry.value as number, format)}</span>
				</div>
			))}
			{showTotal && rows.length > 1 ? (
				<div className="bo-chart-tooltip-row">
					<span className="bo-chart-tooltip-name">Total</span>
					<span className="bo-chart-tooltip-value">{formatValue(total, format)}</span>
				</div>
			) : null}
		</div>
	);
}

export function numberOf(row: ChartRow, key: string): number {
	const value = row[key];
	return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function truncate(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
