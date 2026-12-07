// Peças comuns às consultas do backoffice: datas na hora de Luanda, períodos,
// paginação, pesquisa e métricas com comparação. Só para o servidor.

import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
	TIME_ZONE,
	bucketLabel,
	luandaDay as luandaDayOf,
	periodBucketKeys,
	type Granularity,
	type Period,
} from "@/lib/backoffice-period";

// ---------- Execução ----------

// Executa SQL e devolve as linhas como objectos simples.
export async function rows<T>(query: SQL): Promise<T[]> {
	return [...((await db.execute(query)) as unknown as T[])];
}

export async function firstRow<T>(query: SQL): Promise<T | null> {
	const [row] = await rows<T>(query);
	return row ?? null;
}

// ---------- Datas ----------

// O fuso é uma constante do código (nunca vem de fora): segue como literal para
// que a mesma expressão no SELECT e no GROUP BY seja reconhecida como igual.
const ZONE = sql.raw(`'${TIME_ZONE}'`);

// As datas estão guardadas em UTC, sem fuso. Converte para a hora de Luanda.
export const luandaTs = (column: SQL) => sql`((${column} at time zone 'UTC') at time zone ${ZONE})`;

// Dia de Luanda (date) de uma coluna de data e hora.
export const luandaDay = (column: SQL) => sql`(${luandaTs(column)})::date`;

// Dia de hoje em Luanda, como literal de data (a partir do relógio da aplicação).
export const todaySql = (now: Date = new Date()) => sql`${luandaDayOf(now)}::date`;

// Chave do grupo (dia, semana ou mês) na hora de Luanda. As chaves são as mesmas
// de bucketKey() em lib/backoffice-period.ts: aaaa-mm-dd (dia), aaaa-mm-dd da
// segunda-feira (semana), aaaa-mm (mês).
export function luandaBucket(column: SQL, granularity: Granularity): SQL {
	if (granularity === "month") return sql`to_char(${luandaTs(column)}, 'YYYY-MM')`;
	if (granularity === "week") return sql`to_char(date_trunc('week', ${luandaTs(column)}), 'YYYY-MM-DD')`;
	return sql`to_char(${luandaTs(column)}, 'YYYY-MM-DD')`;
}

// Dia da semana (1 = Segunda ... 7 = Domingo) e hora (0-23) em Luanda.
export const luandaWeekday = (column: SQL) => sql`extract(isodow from ${luandaTs(column)})::int`;
export const luandaHour = (column: SQL) => sql`extract(hour from ${luandaTs(column)})::int`;

// Data e hora em texto ISO (UTC, com "Z"), pronta para seguir para o cliente.
export const isoTs = (column: SQL) => sql`to_char(${column}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// Instante como parâmetro de SQL (timestamp sem fuso, em UTC).
export const tsParam = (date: Date) => sql`${date.toISOString()}::timestamp`;

// Condição "coluna dentro do intervalo [from, to[". Sem limites devolve `true`.
export function inRange(column: SQL, from: Date | null, to: Date | null): SQL {
	const parts: SQL[] = [];
	if (from) parts.push(sql`${column} >= ${tsParam(from)}`);
	if (to) parts.push(sql`${column} < ${tsParam(to)}`);
	return parts.length ? sql`(${sql.join(parts, sql` and `)})` : sql`true`;
}

export const inPeriod = (column: SQL, period: Pick<Period, "from" | "to"> | null | undefined) =>
	inRange(column, period?.from ?? null, period?.to ?? null);

// Período anterior (para a comparação). Sem período anterior devolve `false`.
export function inPreviousPeriod(
	column: SQL,
	period: Pick<Period, "previousFrom" | "previousTo"> | null | undefined
): SQL {
	if (!period?.previousFrom || !period.previousTo) return sql`false`;
	return inRange(column, period.previousFrom, period.previousTo);
}

export const hasPrevious = (period: Pick<Period, "previousFrom" | "previousTo"> | null | undefined) =>
	Boolean(period?.previousFrom && period.previousTo);

// ---------- Condições ----------

export function whereAll(parts: (SQL | null | undefined | false)[]): SQL {
	const present = parts.filter((part): part is SQL => Boolean(part));
	return present.length ? sql`where ${sql.join(present, sql` and `)}` : sql``;
}

export function andAll(parts: (SQL | null | undefined | false)[]): SQL {
	const present = parts.filter((part): part is SQL => Boolean(part));
	return present.length ? sql`(${sql.join(present, sql` and `)})` : sql`true`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
	return typeof value === "string" && UUID.test(value);
}

// Lista de uuid como array de SQL. Ids inválidos são ignorados.
export function uuidList(ids: readonly string[]): SQL {
	const valid = ids.filter(isUuid);
	if (!valid.length) return sql`'{}'::uuid[]`;
	return sql`array[${sql.join(
		valid.map((id) => sql`${id}`),
		sql`, `
	)}]::uuid[]`;
}

export function textList(values: readonly string[]): SQL {
	if (!values.length) return sql`'{}'::text[]`;
	return sql`array[${sql.join(
		values.map((value) => sql`${value}`),
		sql`, `
	)}]::text[]`;
}

// Pesquisa sem distinguir maiúsculas nem acentos ("gestao" encontra "Gestão").
// As maiúsculas acentuadas entram na tabela porque lower() só trata letras sem
// acento quando a base de dados usa o locale "C" ("Ângela" ficaria por encontrar).
const ACCENTS_LOWER = "áàâãäåéèêëíìîïóòôõöúùûüçñ";
const ACCENTS_PLAIN = "aaaaaaeeeeiiiiooooouuuucn";
const ACCENTS_FROM = sql.raw(`'${ACCENTS_LOWER}${ACCENTS_LOWER.toUpperCase()}'`);
const ACCENTS_TO = sql.raw(`'${ACCENTS_PLAIN}${ACCENTS_PLAIN}'`);

export const foldSql = (expression: SQL) =>
	sql`translate(lower(coalesce(${expression}, '')), ${ACCENTS_FROM}, ${ACCENTS_TO})`;

// Chave de ordenação alfabética sem distinguir maiúsculas nem acentos ("Ângela"
// fica junto de "Ana", qualquer que seja a collation da base de dados). Mantém
// os nulos, que o orderBy() deixa no fim.
export const sortTextSql = (expression: SQL) => sql`translate(lower(${expression}), ${ACCENTS_FROM}, ${ACCENTS_TO})`;

export function foldText(value: string): string {
	return value
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.trim();
}

// Condição de pesquisa: todas as palavras têm de aparecer em pelo menos um dos campos.
// Devolve null quando não há texto para pesquisar.
export function searchCondition(search: string | null | undefined, fields: SQL[]): SQL | null {
	const words = foldText(search ?? "")
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 6);
	if (!words.length || !fields.length) return null;
	const haystack = foldSql(sql`concat_ws(' ', ${sql.join(fields, sql`, `)})`);
	const parts = words.map((word) => {
		const pattern = `%${word.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
		return sql`${haystack} like ${pattern}`;
	});
	return sql`(${sql.join(parts, sql` and `)})`;
}

// ---------- Paginação e ordenação ----------

export type PageArgs = { page?: number; pageSize?: number };

export type Paged<T> = {
	rows: T[];
	total: number;
	page: number;
	pageSize: number;
	pageCount: number;
};

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 200;

export function pageWindow(args: PageArgs | undefined, defaultSize = DEFAULT_PAGE_SIZE) {
	const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(Number(args?.pageSize) || defaultSize)));
	const page = Math.max(1, Math.trunc(Number(args?.page) || 1));
	return { page, pageSize, offset: (page - 1) * pageSize };
}

export function paged<T>(items: T[], total: number, window: { page: number; pageSize: number }): Paged<T> {
	return {
		rows: items,
		total,
		page: window.page,
		pageSize: window.pageSize,
		pageCount: Math.max(1, Math.ceil(total / window.pageSize)),
	};
}

export type SortDirection = "asc" | "desc";
export type Sort<Key extends string> = { by?: Key; direction?: SortDirection };

// ORDER BY a partir de uma lista fechada de expressões (nunca de texto vindo de fora).
export function orderBy<Key extends string>(
	sort: Sort<Key> | undefined,
	columns: Record<Key, SQL>,
	fallback: { by: Key; direction: SortDirection },
	tieBreaker?: SQL
): SQL {
	const by = sort?.by && Object.hasOwn(columns, sort.by) ? sort.by : fallback.by;
	const direction = sort?.direction === "asc" || sort?.direction === "desc" ? sort.direction : fallback.direction;
	const dir = direction === "asc" ? sql`asc nulls last` : sql`desc nulls last`;
	return tieBreaker
		? sql`order by ${columns[by]} ${dir}, ${tieBreaker}`
		: sql`order by ${columns[by]} ${dir}`;
}

// ---------- Métricas ----------

// Valor de um indicador com o do período anterior. `changePct` é a variação em
// percentagem (null quando não há período anterior ou este foi zero).
export type Metric = {
	value: number | null;
	previous: number | null;
	change: number | null;
	changePct: number | null;
};

export function metric(value: number | null, previous: number | null = null): Metric {
	const change = value !== null && previous !== null ? round(value - previous, 2) : null;
	const changePct =
		value !== null && previous !== null && previous !== 0 ? round(((value - previous) / previous) * 100, 1) : null;
	return { value, previous, change, changePct };
}

export function round(value: number, digits = 1): number {
	const factor = 10 ** digits;
	return Math.round(value * factor) / factor;
}

// Quociente em percentagem (0-100, uma casa decimal). null quando o divisor é zero.
export function percent(part: number, whole: number): number | null {
	return whole > 0 ? round((part / whole) * 100, 1) : null;
}

export function average(values: number[]): number | null {
	if (!values.length) return null;
	return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function median(values: number[]): number | null {
	if (!values.length) return null;
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export const toNumber = (value: unknown): number => Number(value ?? 0) || 0;
export const toNullableNumber = (value: unknown): number | null =>
	value === null || value === undefined ? null : Number(value);

// ---------- Séries temporais ----------

export type SeriesPoint<Fields extends string = "value"> = { key: string; label: string } & Record<Fields, number>;

// Preenche com zero os grupos sem dados, pela ordem do calendário.
// `firstDay` é usado quando o período não tem início ("Desde o início").
export function fillSeries<Fields extends string>(
	period: Pick<Period, "fromDay" | "toDay" | "granularity">,
	data: ({ key: string } & Partial<Record<Fields, number>>)[],
	fields: readonly Fields[],
	options: { firstDay?: string | null; now?: Date; granularity?: Granularity } = {}
): SeriesPoint<Fields>[] {
	const granularity = options.granularity ?? period.granularity;
	const keys = periodBucketKeys({ ...period, granularity }, options);
	const byKey = new Map(data.map((row) => [row.key, row]));
	return keys.map((key) => {
		const row = byKey.get(key);
		const point = { key, label: bucketLabel(key, granularity) } as SeriesPoint<Fields>;
		for (const field of fields) {
			(point as Record<string, unknown>)[field] = toNumber(row?.[field]);
		}
		return point;
	});
}
