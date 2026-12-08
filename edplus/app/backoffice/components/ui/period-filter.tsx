import Link from "next/link";
import { useId } from "react";
import { PERIOD_PRESETS, periodLabels, type PeriodKey, type ResolvedPeriod } from "./period";
import { buildHref, hiddenParams, type SearchParamsInput } from "./url";

// Filtro de período: atalhos (ligações) e intervalo livre (formulário GET).
// Escreve ?periodo=, ?de= e ?ate=; a página lê-os com resolvePeriod().
export function PeriodFilter({
	period,
	basePath,
	searchParams,
	presets = PERIOD_PRESETS,
	custom = true,
	showSummary = true,
	reset = ["pagina"],
	className,
}: {
	// Resultado de resolvePeriod(searchParams).
	period: ResolvedPeriod;
	basePath: string;
	searchParams?: SearchParamsInput;
	presets?: readonly Exclude<PeriodKey, "custom">[];
	// Mostra os campos "de… a…".
	custom?: boolean;
	// Linha com as datas do período escolhido.
	showSummary?: boolean;
	reset?: readonly string[];
	className?: string;
}) {
	const id = useId();
	const cleared = Object.fromEntries(reset.map((key) => [key, null]));
	const kept = hiddenParams(searchParams, ["periodo", "de", "ate", ...reset]);

	return (
		<div className={className ? `bo-period ${className}` : "bo-period"}>
			<nav className="bo-segmented" aria-label="Período">
				{presets.map((key) => (
					<Link
						key={key}
						href={buildHref(basePath, searchParams, { ...cleared, periodo: key, de: null, ate: null })}
						className={period.key === key ? "is-active" : undefined}
						aria-current={period.key === key ? "true" : undefined}
						scroll={false}
					>
						{periodLabels[key]}
					</Link>
				))}
			</nav>

			{custom ? (
				// A chave recria as datas quando o período muda por um atalho (navegação no cliente):
				// os campos não são controlados e ficavam com as datas do intervalo anterior.
				<form
					key={`${period.key}|${period.de}|${period.ate}`}
					method="get"
					action={basePath}
					className="bo-period-custom"
					aria-label="Intervalo de datas"
				>
					{kept.map(([name, value], index) => (
						<input key={`${name}-${index}`} type="hidden" name={name} value={value} />
					))}
					<input type="hidden" name="periodo" value="custom" />
					<label className="sr-only" htmlFor={`${id}-de`}>
						De
					</label>
					<input
						id={`${id}-de`}
						type="date"
						name="de"
						defaultValue={period.de}
						max={period.ate || undefined}
						className="admin-input"
					/>
					<span aria-hidden>a</span>
					<label className="sr-only" htmlFor={`${id}-ate`}>
						Até
					</label>
					<input
						id={`${id}-ate`}
						type="date"
						name="ate"
						defaultValue={period.ate}
						min={period.de || undefined}
						className="admin-input"
					/>
					<button type="submit" className="admin-btn admin-btn-outline">
						Aplicar
					</button>
				</form>
			) : null}

			{showSummary ? (
				<p className="bo-period-summary">
					<span className="sr-only">Período escolhido: </span>
					{period.label}
					{period.previous ? " · variações face ao período anterior com a mesma duração" : ""}
				</p>
			) : null}
		</div>
	);
}
