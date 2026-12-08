// Períodos do backoffice (filtro PeriodFilter: parâmetros `periodo`, `de`, `ate`),
// agrupamento por dia, semana ou mês, horas úteis e textos de duração.
// Tudo é calculado na hora de Luanda. Este módulo não importa nada do servidor:
// pode ser usado em componentes de cliente. Os fragmentos de SQL equivalentes
// (luandaBucket, inPeriod...) estão em db/queries/backoffice/shared.ts.

export const TIME_ZONE = "Africa/Luanda";

export const PERIOD_KEYS = ["7d", "30d", "90d", "12m", "ano", "tudo", "custom"] as const;
export type PeriodKey = (typeof PERIOD_KEYS)[number];
export type PeriodPresetKey = Exclude<PeriodKey, "custom">;

export const DEFAULT_PERIOD_KEY: PeriodPresetKey = "30d";

export type Granularity = "day" | "week" | "month";

// Opções do filtro, pela ordem em que aparecem.
export const PERIOD_PRESETS: readonly { key: PeriodPresetKey; label: string; short: string }[] = [
	{ key: "7d", label: "Últimos 7 dias", short: "7 d" },
	{ key: "30d", label: "Últimos 30 dias", short: "30 d" },
	{ key: "90d", label: "Últimos 90 dias", short: "90 d" },
	{ key: "12m", label: "Últimos 12 meses", short: "12 meses" },
	{ key: "ano", label: "Este ano", short: "Este ano" },
	{ key: "tudo", label: "Desde o início", short: "Tudo" },
];

export type Period = {
	key: PeriodKey;
	// Início do período (instante UTC da meia-noite de Luanda), inclusivo. null = sem limite.
	from: Date | null;
	// Fim do período, exclusivo (meia-noite de Luanda do dia seguinte ao último). null = sem limite.
	to: Date | null;
	// Período anterior com que se compara (mesma duração, logo antes). null quando não há.
	previousFrom: Date | null;
	previousTo: Date | null;
	label: string;
	previousLabel: string | null;
	granularity: Granularity;
	// Primeiro e último dia (Luanda, aaaa-mm-dd, inclusivos), para os campos de data e as exportações.
	fromDay: string | null;
	toDay: string | null;
	// Número de dias do período (null quando não tem início).
	days: number | null;
	// Os três campos seguintes repetem dados acima na forma que o componente
	// PeriodFilter (app/backoffice/components/ui) espera, para que o mesmo
	// objecto sirva o filtro e as consultas.
	// Período anterior (o mesmo que previousFrom/previousTo).
	previous: { from: Date; to: Date } | null;
	// Valores dos campos "de" e "até" do intervalo livre ("" fora do intervalo livre).
	de: string;
	ate: string;
};

export type PeriodSearchParams =
	| URLSearchParams
	| Record<string, string | string[] | undefined>
	| null
	| undefined;

export const MONTHS_PT = [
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
] as const;

export const MONTHS_SHORT_PT = [
	"Jan",
	"Fev",
	"Mar",
	"Abr",
	"Mai",
	"Jun",
	"Jul",
	"Ago",
	"Set",
	"Out",
	"Nov",
	"Dez",
] as const;

// 1 = Segunda ... 7 = Domingo (isodow do Postgres).
export const WEEKDAYS_PT = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"] as const;
export const WEEKDAYS_SHORT_PT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

// ---------- Hora de Luanda ----------

const partsFormat = new Intl.DateTimeFormat("en-GB", {
	timeZone: TIME_ZONE,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
	hourCycle: "h23",
});

// Diferença entre a hora de Luanda e UTC nesse instante, em milissegundos.
function offsetMs(date: Date) {
	const parts: Record<string, number> = {};
	for (const part of partsFormat.formatToParts(date)) {
		if (part.type !== "literal") parts[part.type] = Number(part.value);
	}
	const local = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
	return local - Math.floor(date.getTime() / 1000) * 1000;
}

// Data "deslocada": os campos UTC do resultado são a data e a hora de Luanda.
function toLocal(date: Date) {
	return new Date(date.getTime() + offsetMs(date));
}

const pad = (value: number) => String(value).padStart(2, "0");

const dayOf = (local: Date) =>
	`${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`;

function asDate(value: Date | string | number): Date {
	return value instanceof Date ? value : new Date(value);
}

// Dia de Luanda (aaaa-mm-dd) de um instante.
export function luandaDay(value: Date | string | number): string {
	return dayOf(toLocal(asDate(value)));
}

// Data e hora de Luanda de um instante. weekday: 1 = Segunda ... 7 = Domingo.
export function luandaParts(value: Date | string | number) {
	const local = toLocal(asDate(value));
	return {
		year: local.getUTCFullYear(),
		month: local.getUTCMonth() + 1,
		day: local.getUTCDate(),
		hour: local.getUTCHours(),
		minute: local.getUTCMinutes(),
		weekday: local.getUTCDay() === 0 ? 7 : local.getUTCDay(),
	};
}

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// Valida aaaa-mm-dd (dia que existe no calendário).
export function isDayString(value: unknown): value is string {
	if (typeof value !== "string") return false;
	const match = DAY_PATTERN.exec(value);
	if (!match) return false;
	const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
	return date.getUTCFullYear() >= 2000 && date.toISOString().slice(0, 10) === value;
}

// Instante UTC em que começa um dia de Luanda (ou uma hora desse dia).
export function luandaStartOfDay(day: string, hour = 0): Date {
	const guess = new Date(`${day}T${pad(hour)}:00:00Z`);
	return new Date(guess.getTime() - offsetMs(guess));
}

export function addDays(day: string, days: number): string {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

export function addMonths(day: string, months: number): string {
	const [year, month] = day.split("-").map(Number);
	const date = new Date(Date.UTC(year, month - 1 + months, 1));
	// Mantém o dia do mês quando existe (31 Jan + 1 mês = último dia de Fevereiro).
	const wanted = Number(day.slice(8, 10));
	const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
	date.setUTCDate(Math.min(wanted, last));
	return date.toISOString().slice(0, 10);
}

export function daysBetween(fromDay: string, toDay: string): number {
	return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / DAY_MS);
}

// ---------- Textos de data ----------

// "3 Dez 2026" (ou "3 Dez" sem o ano).
export function formatDay(day: string | null | undefined, options: { year?: boolean } = {}): string {
	if (!day || !DAY_PATTERN.test(day.slice(0, 10))) return "—";
	const [year, month, date] = day.slice(0, 10).split("-").map(Number);
	const base = `${date} ${MONTHS_SHORT_PT[month - 1]}`;
	return options.year === false ? base : `${base} ${year}`;
}

// "3 Dez 2026, 14:05", na hora de Luanda.
export function formatDateTime(value: Date | string | number | null | undefined): string {
	if (value === null || value === undefined || value === "") return "—";
	const date = asDate(value);
	if (Number.isNaN(date.getTime())) return "—";
	const parts = luandaParts(date);
	return `${parts.day} ${MONTHS_SHORT_PT[parts.month - 1]} ${parts.year}, ${pad(parts.hour)}:${pad(parts.minute)}`;
}

// "3 Dez 2026", na hora de Luanda.
export function formatDate(value: Date | string | number | null | undefined): string {
	if (value === null || value === undefined || value === "") return "—";
	const date = asDate(value);
	if (Number.isNaN(date.getTime())) return "—";
	return formatDay(luandaDay(date));
}

// "Dezembro 2026" a partir de "2026-12" (ou de um dia aaaa-mm-dd).
export function formatMonth(month: string): string {
	const [year, index] = month.split("-").map(Number);
	return `${MONTHS_PT[index - 1] ?? ""} ${year}`.trim();
}

// ---------- Períodos ----------

function readParam(params: PeriodSearchParams, name: string): string {
	if (!params) return "";
	if (params instanceof URLSearchParams) return params.get(name) ?? "";
	const value = params[name];
	return (Array.isArray(value) ? value[0] : value) ?? "";
}

function customGranularity(days: number | null): Granularity {
	if (days === null) return "month";
	if (days <= 31) return "day";
	if (days <= 183) return "week";
	return "month";
}

function rangeLabel(fromDay: string | null, toDay: string | null) {
	if (fromDay && toDay) {
		if (fromDay === toDay) return formatDay(fromDay);
		const sameYear = fromDay.slice(0, 4) === toDay.slice(0, 4);
		return `${formatDay(fromDay, { year: !sameYear })} – ${formatDay(toDay)}`;
	}
	if (fromDay) return `Desde ${formatDay(fromDay)}`;
	if (toDay) return `Até ${formatDay(toDay)}`;
	return "Desde o início";
}

function build(
	key: PeriodKey,
	label: string,
	fromDay: string | null,
	toDay: string | null,
	granularity: Granularity,
	previous: { fromDay: string; toDay: string; label: string } | null,
	// Limites tal como foram escritos no intervalo livre (podem faltar).
	fields: { de: string | null; ate: string | null } = { de: null, ate: null }
): Period {
	const previousFrom = previous ? luandaStartOfDay(previous.fromDay) : null;
	const previousTo = previous ? luandaStartOfDay(addDays(previous.toDay, 1)) : null;
	return {
		key,
		label,
		granularity,
		fromDay,
		toDay,
		from: fromDay ? luandaStartOfDay(fromDay) : null,
		to: toDay ? luandaStartOfDay(addDays(toDay, 1)) : null,
		previousFrom,
		previousTo,
		previousLabel: previous?.label ?? null,
		days: fromDay && toDay ? daysBetween(fromDay, toDay) + 1 : null,
		previous: previousFrom && previousTo ? { from: previousFrom, to: previousTo } : null,
		de: fields.de ?? "",
		ate: fields.ate ?? "",
	};
}

// Período imediatamente anterior, com o mesmo número de dias.
function previousByDays(fromDay: string, toDay: string) {
	const days = daysBetween(fromDay, toDay) + 1;
	const previousTo = addDays(fromDay, -1);
	const previousFrom = addDays(fromDay, -days);
	return { fromDay: previousFrom, toDay: previousTo };
}

// Constrói um período predefinido (hoje incluído).
export function presetPeriod(key: PeriodPresetKey, now: Date = new Date()): Period {
	const today = luandaDay(now);
	const preset = PERIOD_PRESETS.find((item) => item.key === key) ?? PERIOD_PRESETS[1];
	if (key === "tudo") return build("tudo", preset.label, null, null, "month", null);

	if (key === "ano") {
		const fromDay = `${today.slice(0, 4)}-01-01`;
		// Compara com o mesmo intervalo do ano anterior (de 1 de Janeiro ao mesmo dia).
		const previous = { fromDay: addMonths(fromDay, -12), toDay: addMonths(today, -12) };
		return build("ano", preset.label, fromDay, today, "month", {
			...previous,
			label: `Mesmo período de ${previous.fromDay.slice(0, 4)}`,
		});
	}

	if (key === "12m") {
		// Doze meses de calendário, com o mês corrente incluído (só até hoje). Compara com os
		// mesmos dias um ano antes: com os 12 meses completos anteriores, o período de
		// comparação seria até um mês mais longo e todas as variações sairiam por baixo.
		const fromDay = addMonths(`${today.slice(0, 7)}-01`, -11);
		const previous = { fromDay: addMonths(fromDay, -12), toDay: addMonths(today, -12) };
		return build("12m", preset.label, fromDay, today, "month", { ...previous, label: "Mesmo período do ano anterior" });
	}

	const days = key === "7d" ? 7 : key === "30d" ? 30 : 90;
	const fromDay = addDays(today, -(days - 1));
	return build(key, preset.label, fromDay, today, key === "90d" ? "week" : "day", {
		...previousByDays(fromDay, today),
		label: `${days} dias anteriores`,
	});
}

// Intervalo escolhido à mão (dias de Luanda, inclusivos). Qualquer dos limites pode faltar.
export function customPeriod(fromDay: string | null, toDay: string | null, now: Date = new Date()): Period {
	let from = fromDay && isDayString(fromDay) ? fromDay : null;
	let to = toDay && isDayString(toDay) ? toDay : null;
	if (from && to && from > to) [from, to] = [to, from];
	// Sem data final, o período vai até hoje.
	const end = to ?? (from ? luandaDay(now) : null);
	const effectiveEnd = from && end && end < from ? from : end;
	const days = from && effectiveEnd ? daysBetween(from, effectiveEnd) + 1 : null;
	const previous =
		from && effectiveEnd
			? (() => {
					const range = previousByDays(from, effectiveEnd);
					return { ...range, label: rangeLabel(range.fromDay, range.toDay) };
				})()
			: null;
	return build("custom", rangeLabel(from, to), from, effectiveEnd, customGranularity(days), previous, { de: from, ate: to });
}

// Lê `periodo`, `de` e `ate` dos parâmetros de pesquisa. Valores inválidos caem
// no período por omissão (30 dias, ou o indicado em `fallback`).
export function parsePeriod(
	searchParams: PeriodSearchParams,
	options: { now?: Date; fallback?: PeriodPresetKey } = {}
): Period {
	const now = options.now ?? new Date();
	const fallback = options.fallback ?? DEFAULT_PERIOD_KEY;
	const raw = readParam(searchParams, "periodo").trim().toLowerCase();
	const de = readParam(searchParams, "de").trim();
	const ate = readParam(searchParams, "ate").trim();
	const hasDates = isDayString(de) || isDayString(ate);

	// "all" era o valor do painel antigo.
	const key = raw === "all" ? "tudo" : raw;
	if (key === "custom" || (key === "" && hasDates)) {
		if (!hasDates) return presetPeriod(fallback, now);
		return customPeriod(isDayString(de) ? de : null, isDayString(ate) ? ate : null, now);
	}
	if ((PERIOD_KEYS as readonly string[]).includes(key)) return presetPeriod(key as PeriodPresetKey, now);
	return presetPeriod(fallback, now);
}

// Parâmetros de pesquisa que reproduzem o período (para ligações e exportações).
export function periodSearchParams(period: Period): Record<string, string> {
	if (period.key !== "custom") return { periodo: period.key };
	const params: Record<string, string> = { periodo: "custom" };
	if (period.fromDay) params.de = period.fromDay;
	if (period.toDay) params.ate = period.toDay;
	return params;
}

// ---------- Agrupamento (dia, semana, mês) ----------

// Chave do grupo a que um instante pertence, na hora de Luanda:
// dia = aaaa-mm-dd; semana = aaaa-mm-dd da segunda-feira; mês = aaaa-mm.
// As consultas devolvem as mesmas chaves (luandaBucket em db/queries/backoffice/shared.ts).
export function bucketKey(value: Date | string | number, granularity: Granularity): string {
	const day = luandaDay(value);
	return bucketKeyOfDay(day, granularity);
}

function bucketKeyOfDay(day: string, granularity: Granularity): string {
	if (granularity === "day") return day;
	if (granularity === "month") return day.slice(0, 7);
	const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
	return addDays(day, -((weekday + 6) % 7));
}

// Todas as chaves entre dois dias (inclusivos), para preencher com zero os grupos sem dados.
export function bucketKeys(fromDay: string, toDay: string, granularity: Granularity): string[] {
	if (fromDay > toDay) return [];
	const keys: string[] = [];
	if (granularity === "month") {
		let cursor = `${fromDay.slice(0, 7)}-01`;
		const last = toDay.slice(0, 7);
		while (cursor.slice(0, 7) <= last && keys.length < 1200) {
			keys.push(cursor.slice(0, 7));
			cursor = addMonths(cursor, 1);
		}
		return keys;
	}
	const step = granularity === "week" ? 7 : 1;
	let cursor = bucketKeyOfDay(fromDay, granularity);
	while (cursor <= toDay && keys.length < 5000) {
		keys.push(cursor);
		cursor = addDays(cursor, step);
	}
	return keys;
}

// Texto curto do grupo, para os eixos dos gráficos: "3 Dez", "Sem. 30 Nov", "Dez 2026".
export function bucketLabel(key: string, granularity: Granularity): string {
	if (granularity === "month") {
		const [year, month] = key.split("-").map(Number);
		return `${MONTHS_SHORT_PT[month - 1] ?? ""} ${year}`;
	}
	const label = formatDay(key, { year: false });
	return granularity === "week" ? `Sem. ${label}` : label;
}

// Chaves de um período. `firstDay` substitui o início quando o período não o tem
// ("Desde o início": usa-se a data do registo mais antigo).
export function periodBucketKeys(
	period: Pick<Period, "fromDay" | "toDay" | "granularity">,
	options: { firstDay?: string | null; now?: Date } = {}
): string[] {
	const toDay = period.toDay ?? luandaDay(options.now ?? new Date());
	const fromDay = period.fromDay ?? options.firstDay ?? null;
	if (!fromDay) return [];
	return bucketKeys(fromDay, toDay, period.granularity);
}

// ---------- Horas úteis ----------

// Horário de atendimento: Segunda a Sexta, das 08:00 às 17:00 (hora de Luanda).
export const BUSINESS_DAY_START_HOUR = 8;
export const BUSINESS_DAY_END_HOUR = 17;
export const BUSINESS_HOURS_PER_DAY = BUSINESS_DAY_END_HOUR - BUSINESS_DAY_START_HOUR;

// Objectivo de primeira resposta: dois dias úteis (o site promete "48 horas úteis").
// Em horas de atendimento são 2 × 9 h = 18 h (um pedido de Segunda às 10:00
// tem de estar respondido até Quarta às 10:00; o fim-de-semana não conta).
// No backoffice diz-se "2 dias úteis": os indicadores mostram horas úteis ao lado e
// "48 h" lia-se como 48 horas de atendimento, não como dois dias.
export const FIRST_RESPONSE_SLA_LABEL = "2 dias úteis";
export const FIRST_RESPONSE_SLA_WORKING_DAYS = 2;
export const FIRST_RESPONSE_SLA_BUSINESS_HOURS = FIRST_RESPONSE_SLA_WORKING_DAYS * BUSINESS_HOURS_PER_DAY;

// Horas de atendimento (Segunda a Sexta, 08:00–17:00 de Luanda) entre dois instantes.
// Devolve 0 quando `b` não é posterior a `a`. Feriados não são considerados.
export function businessHoursBetween(a: Date | string | number, b: Date | string | number): number {
	const start = asDate(a);
	const end = asDate(b);
	if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return 0;

	// Angola não muda a hora: a diferença para UTC é a mesma nos dois instantes.
	const offset = offsetMs(start);
	const from = start.getTime() + offset;
	const to = end.getTime() + offset;

	let total = 0;
	let day = Math.floor(from / DAY_MS) * DAY_MS;
	// Semanas completas de uma vez (5 dias úteis cada), para intervalos longos.
	const lastDay = Math.floor(to / DAY_MS) * DAY_MS;
	const wholeWeeks = Math.max(0, Math.floor((lastDay - day) / (7 * DAY_MS)) - 1);
	if (wholeWeeks > 0) {
		// O primeiro dia é tratado à parte; as semanas completas começam no dia seguinte.
		total += overlap(day, from, to);
		day += DAY_MS;
		total += wholeWeeks * 5 * BUSINESS_HOURS_PER_DAY * HOUR_MS;
		day += wholeWeeks * 7 * DAY_MS;
	}
	for (; day <= lastDay; day += DAY_MS) total += overlap(day, from, to);
	return total / HOUR_MS;
}

// Milissegundos do intervalo [from, to] dentro do horário de atendimento do dia.
function overlap(day: number, from: number, to: number) {
	const weekday = new Date(day).getUTCDay();
	if (weekday === 0 || weekday === 6) return 0;
	const open = day + BUSINESS_DAY_START_HOUR * HOUR_MS;
	const close = day + BUSINESS_DAY_END_HOUR * HOUR_MS;
	return Math.max(0, Math.min(to, close) - Math.max(from, open));
}

// Verdadeiro quando a resposta chegou dentro do objectivo (2 dias úteis = 18 horas de atendimento).
export function withinFirstResponseSla(createdAt: Date | string | number, respondedAt: Date | string | number) {
	return businessHoursBetween(createdAt, respondedAt) <= FIRST_RESPONSE_SLA_BUSINESS_HOURS;
}

// ---------- Textos de duração ----------

const plural = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

// Duração em horas -> "35 min", "2 h 30 min", "3 dias 4 h". null -> "—".
export function formatDuration(hours: number | null | undefined): string {
	if (hours === null || hours === undefined || !Number.isFinite(hours) || hours < 0) return "—";
	const minutes = Math.round(hours * 60);
	if (minutes < 1) return "menos de 1 min";
	if (minutes < 60) return `${minutes} min`;
	if (minutes < 24 * 60) {
		const rest = minutes % 60;
		return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
	}
	const totalHours = Math.round(hours);
	const days = Math.floor(totalHours / 24);
	const rest = totalHours % 24;
	return rest ? `${plural(days, "dia", "dias")} ${rest} h` : plural(days, "dia", "dias");
}

// Horas de atendimento -> "45 min úteis", "5 h úteis", "2 dias úteis 3 h" (dia útil = 9 h).
export function formatBusinessDuration(hours: number | null | undefined): string {
	if (hours === null || hours === undefined || !Number.isFinite(hours) || hours < 0) return "—";
	const minutes = Math.round(hours * 60);
	if (minutes < 1) return "menos de 1 min";
	if (minutes < 60) return `${minutes} min úteis`;
	const dayMinutes = BUSINESS_HOURS_PER_DAY * 60;
	if (minutes < dayMinutes) {
		const rest = minutes % 60;
		return rest ? `${Math.floor(minutes / 60)} h ${rest} min úteis` : `${minutes / 60} h úteis`;
	}
	const totalHours = Math.round(hours);
	const days = Math.floor(totalHours / BUSINESS_HOURS_PER_DAY);
	const rest = totalHours % BUSINESS_HOURS_PER_DAY;
	const label = plural(days, "dia útil", "dias úteis");
	return rest ? `${label} ${rest} h` : label;
}

// Há quanto tempo: "agora mesmo", "há 5 min", "há 3 h", "há 2 dias", "há 4 meses".
export function formatAge(since: Date | string | number | null | undefined, now: Date = new Date()): string {
	if (since === null || since === undefined || since === "") return "—";
	const date = asDate(since);
	if (Number.isNaN(date.getTime())) return "—";
	const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
	if (minutes < 1) return "agora mesmo";
	if (minutes < 60) return `há ${minutes} min`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `há ${hours} h`;
	const days = Math.floor(hours / 24);
	if (days < 60) return `há ${plural(days, "dia", "dias")}`;
	const months = Math.floor(days / 30.44);
	if (months < 24) return `há ${plural(months, "mês", "meses")}`;
	return `há ${plural(Math.floor(days / 365.25), "ano", "anos")}`;
}

// Horas entre dois instantes (relógio, sem descontar noites nem fins-de-semana).
export function hoursBetween(a: Date | string | number, b: Date | string | number): number {
	return Math.max(0, asDate(b).getTime() - asDate(a).getTime()) / HOUR_MS;
}
