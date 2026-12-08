// Peças comuns aos separadores dos relatórios: variações dos indicadores, textos e
// ligações para as listagens. Só funções puras (servem ao servidor e ao cliente).

import { buildHref, formatNumber, type KpiDelta } from "@/app/backoffice/components/ui";
import type { Metric } from "@/db/queries/backoffice";
import { BUSINESS_HOURS_PER_DAY, periodSearchParams, type Granularity, type Period } from "@/lib/backoffice-period";

export const REPORTS_PATH = "/backoffice/relatorios";

// Separadores do ecrã. O valor vai em ?separador= (o de omissão sai do endereço).
export const REPORT_TABS = ["comercial", "formacao", "conteudos", "utilizadores"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];

export function isReportTab(value: string): value is ReportTab {
	return (REPORT_TABS as readonly string[]).includes(value);
}

// ---------- Ligações para as listagens ----------
//
// Os filtros vão com os nomes e valores que cada módulo lê (pedidos: estado, tipo,
// resultado, responsavel, origem; inscrições: estado, curso; notícias: estado).
// O período segue sempre, para a lista mostrar os mesmos números que o relatório.

const withPeriod = (path: string, period: Period, extra: Record<string, string | null> = {}) =>
	buildHref(path, periodSearchParams(period), extra);

const USERS_PATH = "/backoffice/utilizadores";
// Atalhos de período que o filtro "Data de registo" da lista de utilizadores aceita.
const SIGNUP_PERIOD_KEYS = ["7d", "30d", "90d", "12m", "ano"] as const;

export const links = {
	leads: (period: Period, extra?: Record<string, string | null>) => withPeriod("/backoffice/pedidos", period, extra),
	lead: (id: string) => `/backoffice/pedidos/${id}`,
	course: (id: string) => `/backoffice/cursos/${id}`,
	courses: "/backoffice/cursos",
	editions: "/backoffice/edicoes",
	enrolments: (period: Period, extra?: Record<string, string | null>) =>
		withPeriod("/backoffice/inscricoes", period, extra),
	posts: "/backoffice/noticias",
	postsInPeriod: (period: Period) => withPeriod("/backoffice/noticias", period, { estado: "published", publicacao: "periodo" }),
	postsDraft: "/backoffice/noticias?estado=draft",
	pages: "/backoffice/paginas",
	page: (slug: string) => `/backoffice/paginas/${slug}`,
	media: "/backoffice/ficheiros",
	users: "/backoffice/utilizadores",
	// Contas criadas no período, as mais recentes primeiro, para a lista bater com o
	// indicador. A lista de utilizadores filtra a data de registo pelos atalhos de período
	// (?registo=7d … ano); "Desde o início" é a lista toda; um intervalo à medida não tem
	// filtro na lista e o indicador fica sem ligação.
	usersSignedUp: (period: Period): string | undefined =>
		period.key === "tudo"
			? buildHref(USERS_PATH, { ordenar: "created" })
			: (SIGNUP_PERIOD_KEYS as readonly string[]).includes(period.key)
				? buildHref(USERS_PATH, { registo: period.key, ordenar: "created" })
				: undefined,
	// Bloqueio em vigor: o filtro "Estado: Bloqueado" da lista de utilizadores.
	usersBlocked: buildHref(USERS_PATH, { estado: "bloqueado" }),
	roles: "/backoffice/perfis",
	emails: "/backoffice/emails?estado=failed",
} as const;

// ---------- Indicadores ----------

function lowerFirst(text: string): string {
	return text.charAt(0).toLowerCase() + text.slice(1);
}

// "vs. 30 dias anteriores", "vs. mesmo período de 2025".
export function comparisonLabel(period: Period): string | undefined {
	return period.previousLabel ? `vs. ${lowerFirst(period.previousLabel)}` : undefined;
}

// Variação de um indicador face ao período anterior, pronta para o KpiCard.
// `unit: "pp"` para indicadores que já são percentagens (a diferença lê-se em pontos).
// Sem período de comparação ("Desde o início") ou sem valor, não há variação.
export function deltaOf(
	value: Pick<Metric, "value" | "previous" | "change" | "changePct">,
	period: Period,
	options: { unit?: "%" | "pp"; goodWhen?: KpiDelta["goodWhen"]; absoluteFallback?: boolean } = {}
): KpiDelta | null {
	if (!period.previous || value.value === null || value.previous === null) return null;
	const { unit = "%", goodWhen = "up", absoluteFallback = true } = options;
	const label = comparisonLabel(period);
	if (unit === "pp") return value.change === null ? null : { value: value.change, unit: "pp", goodWhen, label };
	if (value.changePct !== null) return { value: value.changePct, goodWhen, label };
	// O período anterior teve zero: a percentagem não existe, mostra-se a diferença em valor.
	if (!absoluteFallback || value.change === null) return null;
	return { value: value.change, unit: "abs", goodWhen, label };
}

// Duração em horas úteis, curta, para caber no valor de um indicador ("4 h 6 min", "2 dias 3 h").
// O rótulo do indicador diz que são horas úteis (dias úteis de 9 horas).
export function formatBusinessShort(hours: number | null): string | null {
	if (hours === null || !Number.isFinite(hours) || hours < 0) return null;
	const minutes = Math.round(hours * 60);
	if (minutes < 60) return `${minutes} min`;
	const dayMinutes = BUSINESS_HOURS_PER_DAY * 60;
	if (minutes < dayMinutes) {
		const rest = minutes % 60;
		return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
	}
	const totalHours = Math.round(hours);
	const days = Math.floor(totalHours / BUSINESS_HOURS_PER_DAY);
	const rest = totalHours % BUSINESS_HOURS_PER_DAY;
	const label = `${formatNumber(days)} ${days === 1 ? "dia" : "dias"}`;
	return rest ? `${label} ${rest} h` : label;
}

// "1 pedido" / "38 pedidos".
export function count(value: number, one: string, many: string): string {
	return `${formatNumber(value)} ${value === 1 ? one : many}`;
}

const GRANULARITY_TEXT: Record<Granularity, string> = { day: "por dia", week: "por semana", month: "por mês" };
const GRANULARITY_AXIS: Record<Granularity, string> = { day: "Dia", week: "Semana", month: "Mês" };

// "últimos 30 dias, por dia" — completa a frase de leitura dos gráficos de evolução.
export function trendWhen(period: Period, granularity: Granularity): string {
	return `${lowerFirst(period.label)}, ${GRANULARITY_TEXT[granularity]}`;
}

export function axisLabel(granularity: Granularity): string {
	return GRANULARITY_AXIS[granularity];
}

// "nos últimos 30 dias" / "desde o início" / "entre 1 Set – 15 Nov 2026".
export function inPeriodText(period: Period): string {
	if (period.key === "tudo") return "desde o início";
	if (period.key === "custom") return `entre ${period.label}`;
	if (period.key === "ano") return "este ano";
	return `nos ${lowerFirst(period.label)}`;
}

// Tamanho de ficheiros: "1,2 MB".
export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${formatNumber(bytes)} B`;
	const units = ["KB", "MB", "GB"];
	let value = bytes / 1024;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	const rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
	return `${rounded.toLocaleString("pt-PT")} ${units[unit]}`;
}
