// Peças comuns às secções do painel: variações dos indicadores, textos e ligações.
// Sem acesso ao servidor: são só funções puras.

import { buildHref, formatNumber, type KpiDelta } from "@/app/backoffice/components/ui";
import type { Metric } from "@/db/queries/backoffice";
import type { UserRole } from "@/lib/roles";
import {
	MONTHS_PT,
	WEEKDAYS_PT,
	formatDay,
	luandaParts,
	periodSearchParams,
	type Granularity,
	type Period,
} from "@/lib/backoffice-period";

// ---------- Ligações para as listagens dos módulos ----------
//
// Os filtros vão no endereço de cada listagem, com os nomes e valores que cada módulo lê
// (pedidos: estado, responsavel, origem; programas: estado=publicado; edições: separador;
// notícias: estado, rever). Os pedidos "por tratar" e "sem responsável" são o estado de
// agora, por isso a ligação pede o período inteiro: só assim a lista mostra o mesmo
// número que o painel.

const LEADS = "/backoffice/pedidos";

export const links = {
	leads: LEADS,
	lead: (id: string) => `${LEADS}/${id}`,
	leadsInPeriod: (period: Period) => buildHref(LEADS, periodSearchParams(period)),
	// Por tratar: os novos, do mais antigo para o mais recente.
	leadsNew: `${LEADS}?periodo=tudo&estado=new&ordenar=created&dir=asc`,
	// Sem responsável: os que estão em aberto (novos ou em tratamento) e ninguém acompanha.
	leadsUnassigned: `${LEADS}?periodo=tudo&estado=open&responsavel=none`,
	leadsFromOrigin: (origin: string | null, period: Period) =>
		buildHref(LEADS, { ...periodSearchParams(period), origem: origin ?? "none" }),
	courses: "/backoffice/cursos",
	coursesPublished: "/backoffice/cursos?estado=publicado",
	course: (id: string) => `/backoffice/cursos/${id}`,
	courseEnrolees: (id: string) => `/backoffice/cursos/${id}/inscritos`,
	editions: "/backoffice/edicoes",
	// Publicados sem data ou com a data já passada.
	editionsUnscheduled: "/backoffice/edicoes?separador=sem-data",
	enrolments: "/backoffice/inscricoes",
	enrolmentsInPeriod: (period: Period) => buildHref("/backoffice/inscricoes", periodSearchParams(period)),
	pages: "/backoffice/paginas",
	page: (slug: string) => `/backoffice/paginas/${slug}`,
	posts: "/backoffice/noticias",
	postsPublished: "/backoffice/noticias?estado=published",
	// Publicadas com data de publicação dentro do período do painel.
	postsPublishedInPeriod: (period: Period) =>
		buildHref("/backoffice/noticias", { ...periodSearchParams(period), estado: "published", publicacao: "periodo" }),
	postsDraft: "/backoffice/noticias?estado=draft",
	// Rascunhos sem alterações há mais de 30 dias.
	postsStale: "/backoffice/noticias?rever=parados",
	post: (id: string) => `/backoffice/noticias/${id}`,
	// A notícia publicada, no site.
	publicPost: (slug: string) => `/noticias/${slug}`,
	users: "/backoffice/utilizadores",
	// Contas criadas no período, as mais recentes primeiro. A listagem filtra a data de registo
	// pelos atalhos de período (7 dias … este ano); "tudo" e intervalos à medida não têm filtro.
	usersSignedUp: (period: Period) =>
		["7d", "30d", "90d", "12m", "ano"].includes(period.key)
			? buildHref("/backoffice/utilizadores", { registo: period.key, ordenar: "created" })
			: undefined,
	// As contas de um perfil; os estudantes têm separador próprio na listagem.
	usersWithRole: (role: UserRole) =>
		role === "student" ? "/backoffice/utilizadores?acesso=estudantes" : `/backoffice/utilizadores?perfil=${role}`,
	roles: "/backoffice/perfis",
	emails: "/backoffice/emails",
	// Falhados e pendentes são o estado de agora da fila: o histórico abre sem limite de
	// datas (senão só mostrava os dos últimos 30 dias) e já na lista.
	emailsFailed: "/backoffice/emails?periodo=tudo&estado=failed#historico",
	emailsPending: "/backoffice/emails?periodo=tudo&estado=pending#historico",
	activity: "/backoffice/actividade",
	reports: "/backoffice/relatorios",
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
	metric: Metric,
	period: Period,
	options: { unit?: "%" | "pp"; goodWhen?: KpiDelta["goodWhen"]; absoluteFallback?: boolean } = {}
): KpiDelta | null {
	if (!period.previous || metric.value === null || metric.previous === null) return null;
	const { unit = "%", goodWhen = "up", absoluteFallback = true } = options;
	const label = comparisonLabel(period);
	if (unit === "pp") return metric.change === null ? null : { value: metric.change, unit: "pp", goodWhen, label };
	if (metric.changePct !== null) return { value: metric.changePct, goodWhen, label };
	// O período anterior teve zero: a percentagem não existe, mostra-se a diferença em valor.
	if (!absoluteFallback || metric.change === null) return null;
	return { value: metric.change, unit: "abs", goodWhen, label };
}

// "1 pedido" / "38 pedidos".
export function count(value: number, one: string, many: string): string {
	return `${formatNumber(value)} ${value === 1 ? one : many}`;
}

const GRANULARITY_TEXT: Record<Granularity, string> = { day: "por dia", week: "por semana", month: "por mês" };
const GRANULARITY_AXIS: Record<Granularity, string> = { day: "Dia", week: "Semana", month: "Mês" };

// "Últimos 30 dias, por dia" — a legenda dos gráficos de evolução.
export function trendDescription(period: Period, granularity: Granularity): string {
	return `${period.label}, ${GRANULARITY_TEXT[granularity]}`;
}

export function axisLabel(granularity: Granularity): string {
	return GRANULARITY_AXIS[granularity];
}

// ---------- Saudação ----------

export function greeting(now: Date): string {
	const { hour } = luandaParts(now);
	if (hour < 12) return "Bom dia";
	return hour < 19 ? "Boa tarde" : "Boa noite";
}

// "quinta-feira, 3 de Dezembro de 2026" (dia de hoje em Luanda).
export function todayInLuanda(now: Date): string {
	const parts = luandaParts(now);
	const weekday = WEEKDAYS_PT[parts.weekday - 1].toLowerCase();
	const name = parts.weekday <= 5 ? `${weekday}-feira` : weekday;
	return `${name}, ${parts.day} de ${MONTHS_PT[parts.month - 1]} de ${parts.year}`;
}

export function firstName(name: string): string {
	return name.trim().split(/\s+/)[0] ?? "";
}

// ---------- Edições ----------

type EditionLike = {
	editionState: "upcoming" | "running" | "past" | "none";
	startDate: string | null;
	endDate: string | null;
	daysUntilStart: number | null;
};

// Quando é a edição, numa frase curta: "15 Dez 2026 · começa em 12 dias".
export function editionWhen(row: EditionLike): string {
	if (row.editionState === "none" || !row.startDate) return "Sem data marcada";
	// A etiqueta "A decorrer" vai ao lado: aqui só falta dizer até quando.
	if (row.editionState === "running") {
		return row.endDate ? `Termina a ${formatDay(row.endDate)}` : `Começou a ${formatDay(row.startDate)}`;
	}
	if (row.editionState === "past") return `Terminou a ${formatDay(row.endDate ?? row.startDate)}`;
	const days = row.daysUntilStart ?? 0;
	const starts = days <= 0 ? "começa hoje" : days === 1 ? "começa amanhã" : `começa em ${formatNumber(days)} dias`;
	return `${formatDay(row.startDate)} · ${starts}`;
}

// Cor da barra de ocupação: quase cheia chama a atenção, vazia fica neutra.
export function occupancyTone(occupancy: number | null): "success" | "warning" | "neutral" {
	if (occupancy === null || occupancy <= 0) return "neutral";
	return occupancy >= 90 ? "warning" : "success";
}
