// Parâmetros de pesquisa da área de pedidos. A listagem e a página de cada pedido lêem
// o endereço com a mesma função: assim a página do pedido sabe voltar à lista com os
// filtros que lá estavam e navegar para o pedido anterior e para o seguinte.
// Sem dependências de servidor: pode ser importado por componentes de cliente.

import type { CompanyRequestStatus } from "@/db/schema/requests";
import type { LeadKind, LeadOutcome } from "@/db/schema/types";
import type { LeadFilters, LeadSortKey } from "@/db/queries/backoffice/leads";
import {
	buildHref,
	paramValue,
	parsePage,
	parseSort,
	type SearchParamsInput,
	type SortState,
} from "@/app/backoffice/components/ui/url";
import { DEFAULT_PERIOD_KEY, parsePeriod, periodSearchParams, type Period } from "@/lib/backoffice-period";
import { LEAD_KINDS, LEAD_OUTCOMES } from "@/lib/leads";

export const LEADS_PATH = "/backoffice/pedidos";

export const leadHref = (id: string) => `${LEADS_PATH}/${id}`;

export type LeadView = "lista" | "quadro";

// Valor de ?estado= para "novos ou em tratamento" (não existe na base de dados).
export const OPEN_STATUS = "open";
export type LeadStatusFilter = CompanyRequestStatus | typeof OPEN_STATUS;

const STATUS_VALUES: readonly LeadStatusFilter[] = ["new", "in_progress", "closed", OPEN_STATUS];
const OUTCOME_VALUES: readonly (LeadOutcome | "none")[] = [...LEAD_OUTCOMES, "none"];

export const LEAD_SORT_KEYS: readonly LeadSortKey[] = [
	"created",
	"updated",
	"contact",
	"company",
	"kind",
	"status",
	"assignee",
	"programme",
	"firstResponse",
];

export const DEFAULT_LEAD_SORT: SortState<LeadSortKey> = { key: "created", direction: "desc" };

// Nomes dos filtros no endereço (os mesmos dos campos do formulário de filtros).
export const FILTER_PARAMS = ["q", "tipo", "estado", "responsavel", "resultado", "origem", "curso"] as const;
export type FilterParam = (typeof FILTER_PARAMS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LeadListState = {
	view: LeadView;
	period: Period;
	// O período é o que a página mostra quando não se escolhe nenhum.
	periodIsDefault: boolean;
	// Filtros já validados, tal como estão no endereço ("" = sem filtro).
	values: Record<FilterParam, string>;
	// Os mesmos filtros, com o período, na forma que a camada de consultas recebe.
	filters: LeadFilters;
	sort: SortState<LeadSortKey>;
	sortIsDefault: boolean;
	page: number;
	// Só os parâmetros reconhecidos e válidos: é o que segue para as ligações.
	query: Record<string, string>;
};

// Lê e valida o endereço. Valores desconhecidos são deixados cair (a consulta também
// os ignoraria, mas assim não aparecem como filtros activos nem seguem nas ligações).
export function parseLeadList(input: SearchParamsInput): LeadListState {
	const period = parsePeriod(input);
	const periodIsDefault = period.key === DEFAULT_PERIOD_KEY;
	const sort = parseSort<LeadSortKey>(input, LEAD_SORT_KEYS, DEFAULT_LEAD_SORT);
	const sortIsDefault = sort.key === DEFAULT_LEAD_SORT.key && sort.direction === DEFAULT_LEAD_SORT.direction;
	const page = parsePage(input);
	const view: LeadView = paramValue(input, "vista") === "quadro" ? "quadro" : "lista";

	const raw = (name: FilterParam) => paramValue(input, name);
	const tipo = LEAD_KINDS.includes(raw("tipo") as LeadKind) ? raw("tipo") : "";
	const estado = STATUS_VALUES.includes(raw("estado") as LeadStatusFilter) ? raw("estado") : "";
	const resultado = OUTCOME_VALUES.includes(raw("resultado") as LeadOutcome | "none") ? raw("resultado") : "";
	const responsavel = raw("responsavel").slice(0, 80);
	const origem = raw("origem") === "none" || raw("origem").startsWith("/") ? raw("origem").slice(0, 300) : "";
	const curso = UUID.test(raw("curso")) ? raw("curso") : "";
	const q = raw("q").slice(0, 120);
	const values: Record<FilterParam, string> = { q, tipo, estado, responsavel, resultado, origem, curso };

	const filters: LeadFilters = {
		search: q || null,
		kind: (tipo || null) as LeadKind | null,
		status: estado && estado !== OPEN_STATUS ? (estado as CompanyRequestStatus) : null,
		open: estado === OPEN_STATUS,
		assignee: responsavel || null,
		outcome: (resultado || null) as LeadOutcome | "none" | null,
		origin: origem || null,
		courseId: curso || null,
		period,
	};

	const query: Record<string, string> = {};
	if (view === "quadro") query.vista = "quadro";
	if (!periodIsDefault) Object.assign(query, periodSearchParams(period));
	for (const name of FILTER_PARAMS) {
		if (values[name]) query[name] = values[name];
	}
	if (!sortIsDefault) {
		query.ordenar = sort.key;
		query.dir = sort.direction;
	}
	if (page > 1) query.pagina = String(page);

	return { view, period, periodIsDefault, values, filters, sort, sortIsDefault, page, query };
}

// Ligação para a página de um pedido que leva consigo os filtros da lista.
export function leadHrefWith(id: string, query: Record<string, string>): string {
	return buildHref(leadHref(id), query);
}

// Ligação para a lista "Os meus pedidos": tudo o que está em aberto e atribuído a quem
// está em sessão, seja qual for a data em que chegou.
export function myLeadsHref(userId: string, view: LeadView = "lista"): string {
	return buildHref(LEADS_PATH, {
		vista: view === "quadro" ? "quadro" : undefined,
		periodo: "tudo",
		estado: OPEN_STATUS,
		responsavel: userId,
	});
}
