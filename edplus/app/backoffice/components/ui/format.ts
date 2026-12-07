// Formatação de valores do backoffice (pt, grafia usada em Angola).
// Os gráficos são componentes de cliente: recebem o nome do formato, não uma função.

export type ValueFormat = "number" | "decimal" | "percent" | "hours" | "days" | "kz";

const integer = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 0, useGrouping: "always" });
const decimal = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1, useGrouping: "always" });
const compact = new Intl.NumberFormat("pt-PT", { notation: "compact", maximumFractionDigits: 1 });

export function formatNumber(value: number): string {
	return integer.format(value);
}

export function formatDecimal(value: number): string {
	return decimal.format(value);
}

// Para os eixos: 0, 500, 1,2 mil, 3 M.
export function formatCompact(value: number): string {
	return Math.abs(value) < 10000 ? integer.format(value) : compact.format(value);
}

// `value` já em percentagem (42.5 -> "42,5%").
export function formatPercent(value: number): string {
	return `${decimal.format(value)}%`;
}

// Duração a partir de horas: "45 min", "6,5 h", "3,2 dias".
export function formatHours(hours: number): string {
	if (hours < 1) return `${integer.format(Math.round(hours * 60))} min`;
	if (hours < 48) return `${decimal.format(hours)} h`;
	return `${decimal.format(hours / 24)} dias`;
}

export function formatValue(value: number | null | undefined, format: ValueFormat = "number"): string {
	if (value === null || value === undefined || Number.isNaN(value)) return "—";
	switch (format) {
		case "decimal":
			return decimal.format(value);
		case "percent":
			return formatPercent(value);
		case "hours":
			return formatHours(value);
		case "days":
			return `${decimal.format(value)} ${value === 1 ? "dia" : "dias"}`;
		case "kz":
			return `${integer.format(value)} Kz`;
		default:
			return integer.format(value);
	}
}

// Variação em percentagem entre dois períodos; null quando não há base de comparação.
export function percentChange(current: number, previous: number | null | undefined): number | null {
	if (previous === null || previous === undefined || previous === 0) return null;
	return ((current - previous) / Math.abs(previous)) * 100;
}

// Parte de um todo em percentagem (0 quando o todo é 0).
export function share(part: number, total: number): number {
	return total > 0 ? (part / total) * 100 : 0;
}

// Iniciais para o avatar: primeira e última palavra do nome.
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) return "?";
	const first = words[0][0] ?? "";
	const last = words.length > 1 ? (words[words.length - 1][0] ?? "") : "";
	return (first + last).toUpperCase();
}
