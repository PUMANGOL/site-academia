// Ligações do backoffice guiadas por parâmetros de pesquisa (separadores, períodos,
// ordenação, paginação): tudo são <a> e <form method="get">, sem estado no cliente.

export type SearchParamsInput =
	| Record<string, string | string[] | undefined>
	| URLSearchParams
	| null
	| undefined;

export type ParamOverrides = Record<string, string | number | null | undefined>;

export function toSearchParams(input: SearchParamsInput): URLSearchParams {
	if (!input) return new URLSearchParams();
	if (input instanceof URLSearchParams) return new URLSearchParams(input);
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(input)) {
		if (value === undefined) continue;
		if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
		else params.set(key, value);
	}
	return params;
}

// Primeiro valor de um parâmetro, já sem espaços; "" quando não existe.
export function paramValue(input: SearchParamsInput, key: string): string {
	return (toSearchParams(input).get(key) ?? "").trim();
}

// Monta o href mantendo os parâmetros actuais e aplicando as alterações;
// null, undefined ou "" retiram o parâmetro.
export function buildHref(basePath: string, current: SearchParamsInput, overrides: ParamOverrides = {}): string {
	const params = toSearchParams(current);
	for (const [key, value] of Object.entries(overrides)) {
		if (value === null || value === undefined || value === "") params.delete(key);
		else params.set(key, String(value));
	}
	const query = params.toString();
	return query ? `${basePath}?${query}` : basePath;
}

// Pares [nome, valor] a repetir como campos escondidos num <form method="get">,
// para o envio não perder os outros filtros.
export function hiddenParams(current: SearchParamsInput, exclude: readonly string[]): [string, string][] {
	const skip = new Set(exclude);
	return [...toSearchParams(current).entries()].filter(([key]) => !skip.has(key));
}

// Página pedida em ?pagina= (1 quando falta ou é inválida).
export function parsePage(input: SearchParamsInput, param = "pagina"): number {
	const value = Number.parseInt(paramValue(input, param), 10);
	return Number.isFinite(value) && value > 0 ? value : 1;
}

export type SortDirection = "asc" | "desc";

export type SortState<K extends string = string> = { key: K; direction: SortDirection };

// Ordenação pedida em ?ordenar=&dir=, limitada às colunas permitidas.
export function parseSort<K extends string>(
	input: SearchParamsInput,
	allowed: readonly K[],
	fallback: SortState<K>,
	{ sortParam = "ordenar", dirParam = "dir" }: { sortParam?: string; dirParam?: string } = {}
): SortState<K> {
	const key = paramValue(input, sortParam);
	const direction = paramValue(input, dirParam);
	if (!allowed.includes(key as K)) return fallback;
	return { key: key as K, direction: direction === "asc" || direction === "desc" ? direction : fallback.direction };
}
