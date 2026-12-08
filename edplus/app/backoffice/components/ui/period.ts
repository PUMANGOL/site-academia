import { paramValue, type SearchParamsInput } from "./url";

// Períodos dos painéis e relatórios, lidos de ?periodo=&de=&ate=.
// As datas da base de dados são UTC; os dias contam-se em Africa/Luanda
// (UTC+1 todo o ano, sem hora de Verão).

export const PERIOD_KEYS = ["7d", "30d", "90d", "12m", "ano", "tudo", "custom"] as const;
export type PeriodKey = (typeof PERIOD_KEYS)[number];

// Atalhos mostrados no filtro (o intervalo livre tem campos próprios).
export const PERIOD_PRESETS: readonly Exclude<PeriodKey, "custom">[] = ["7d", "30d", "90d", "12m", "ano", "tudo"];

export const periodLabels: Record<PeriodKey, string> = {
	"7d": "7 dias",
	"30d": "30 dias",
	"90d": "90 dias",
	"12m": "12 meses",
	ano: "Este ano",
	tudo: "Tudo",
	custom: "Intervalo",
};

export type PeriodGranularity = "day" | "week" | "month";

export type ResolvedPeriod = {
	key: PeriodKey;
	// Instantes UTC: `from` inclusivo, `to` exclusivo; null = sem limite.
	from: Date | null;
	to: Date | null;
	// Período imediatamente anterior com a mesma duração, para as variações.
	previous: { from: Date; to: Date } | null;
	// Valores dos campos de data (AAAA-MM-DD), preenchidos no intervalo livre.
	de: string;
	ate: string;
	// Texto para mostrar: "3 de Novembro a 2 de Dezembro de 2026".
	label: string;
	// Agrupamento sugerido para as séries temporais.
	granularity: PeriodGranularity;
};

const LUANDA_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = [
	"Janeiro",
	"Fevereiro",
	"Março",
	"Abril",
	"Maio",
	"Junho",
	"Julho",
	"Agosto",
	"Setembro",
	"Outubro",
	"Novembro",
	"Dezembro",
];

type Ymd = { year: number; month: number; day: number };

// Dia de calendário em Luanda de um instante.
export function luandaDay(instant: Date): Ymd {
	const shifted = new Date(instant.getTime() + LUANDA_OFFSET_MS);
	return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth(), day: shifted.getUTCDate() };
}

// Instante UTC em que começa um dia de Luanda (aceita dias e meses fora do intervalo).
export function luandaDayStart({ year, month, day }: Ymd): Date {
	return new Date(Date.UTC(year, month, day) - LUANDA_OFFSET_MS);
}

function parseYmd(value: string): Ymd | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]) - 1;
	const day = Number(match[3]);
	const check = new Date(Date.UTC(year, month, day));
	if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month || check.getUTCDate() !== day) return null;
	return { year, month, day };
}

function toInput({ year, month, day }: Ymd): string {
	return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// "2 de Dezembro de 2026" (meses com maiúscula, como no resto do site).
export function formatLuandaDate(instant: Date, { withYear = true }: { withYear?: boolean } = {}): string {
	const { year, month, day } = luandaDay(instant);
	return `${day} de ${MONTHS[month]}${withYear ? ` de ${year}` : ""}`;
}

function rangeLabel(from: Date | null, to: Date | null): string {
	if (!from && !to) return "Desde o início";
	// `to` é exclusivo: o último dia incluído é a véspera.
	const last = to ? new Date(to.getTime() - DAY_MS) : null;
	if (from && last) {
		const sameYear = luandaDay(from).year === luandaDay(last).year;
		if (from.getTime() === last.getTime()) return formatLuandaDate(from);
		return `${formatLuandaDate(from, { withYear: !sameYear })} a ${formatLuandaDate(last)}`;
	}
	if (from) return `Desde ${formatLuandaDate(from)}`;
	return `Até ${formatLuandaDate(last as Date)}`;
}

function granularityFor(from: Date | null, to: Date | null): PeriodGranularity {
	if (!from || !to) return "month";
	const days = Math.round((to.getTime() - from.getTime()) / DAY_MS);
	if (days <= 31) return "day";
	if (days <= 124) return "week";
	return "month";
}

function build(key: PeriodKey, from: Date | null, to: Date | null, previous: ResolvedPeriod["previous"], de = "", ate = "") {
	return { key, from, to, previous, de, ate, label: rangeLabel(from, to), granularity: granularityFor(from, to) };
}

export function isPeriodKey(value: unknown): value is PeriodKey {
	return typeof value === "string" && (PERIOD_KEYS as readonly string[]).includes(value);
}

// Resolve o período pedido. Um intervalo livre inválido cai no período por omissão.
export function resolvePeriod(
	searchParams: SearchParamsInput,
	{ defaultKey = "30d", now = new Date() }: { defaultKey?: Exclude<PeriodKey, "custom">; now?: Date } = {}
): ResolvedPeriod {
	const requested = paramValue(searchParams, "periodo");
	const today = luandaDay(now);
	const tomorrow = luandaDayStart({ ...today, day: today.day + 1 });
	let key: PeriodKey = isPeriodKey(requested) ? requested : defaultKey;

	if (key === "custom") {
		let start = parseYmd(paramValue(searchParams, "de"));
		let end = parseYmd(paramValue(searchParams, "ate"));
		if (start && end && luandaDayStart(start) > luandaDayStart(end)) [start, end] = [end, start];
		if (start || end) {
			const from = start ? luandaDayStart(start) : null;
			const to = end ? luandaDayStart({ ...end, day: end.day + 1 }) : null;
			const span = from && to ? to.getTime() - from.getTime() : 0;
			const previous = from && to ? { from: new Date(from.getTime() - span), to: from } : null;
			return build("custom", from, to, previous, start ? toInput(start) : "", end ? toInput(end) : "");
		}
		key = defaultKey;
	}

	if (key === "tudo") return build("tudo", null, null, null);

	if (key === "12m") {
		const from = luandaDayStart({ year: today.year, month: today.month - 11, day: 1 });
		// Compara com os mesmos dias um ano antes (como em lib/backoffice-period): com os 12 meses
		// completos anteriores, a comparação seria até um mês mais longa.
		const previousFrom = luandaDayStart({ year: today.year - 1, month: today.month - 11, day: 1 });
		const previousTo = luandaDayStart({ year: today.year - 1, month: today.month, day: today.day + 1 });
		return build("12m", from, tomorrow, { from: previousFrom, to: previousTo });
	}

	if (key === "ano") {
		const from = luandaDayStart({ year: today.year, month: 0, day: 1 });
		const previousFrom = luandaDayStart({ year: today.year - 1, month: 0, day: 1 });
		const previousTo = luandaDayStart({ year: today.year - 1, month: today.month, day: today.day + 1 });
		return build("ano", from, tomorrow, { from: previousFrom, to: previousTo });
	}

	const days = key === "7d" ? 7 : key === "90d" ? 90 : 30;
	const from = luandaDayStart({ ...today, day: today.day - (days - 1) });
	const previousFrom = new Date(from.getTime() - days * DAY_MS);
	return build(key, from, tomorrow, { from: previousFrom, to: from });
}
