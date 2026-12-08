// Relatórios em Excel pedidos no backoffice. O pedido fica em email_jobs (template
// "admin_report") e o worker gera o ficheiro e envia-o por email a quem o pediu.

import { formatDay } from "./backoffice-period";
import { isLeadKind, isLeadOutcome, leadKindLabels, leadOutcomeLabels } from "./leads";
import { ROLE_LABELS, can, type Permission } from "./permissions";
import type { UserRole } from "./roles";

export type ReportType = "enrollments" | "courses" | "users" | "companyRequests" | "posts";

export type ReportFilters = {
	// yyyy-mm-dd, inclusivo. Vazio = sem limite.
	from?: string;
	to?: string;
	courseId?: string;
	status?: string;
	role?: string;
	// Tipo de pedido do site (acção de captação).
	kind?: string;
	// Pedidos: resultado (won | lost | unqualified | none) e responsável (id do utilizador | none).
	outcome?: string;
	assignee?: string;
};

// Filtros que cada relatório aceita (os campos de ReportFilters que lhes correspondem:
// period -> from/to, course -> courseId, os outros com o mesmo nome).
export type ReportFilterKey = "period" | "course" | "status" | "role" | "kind" | "outcome" | "assignee";

export type ReportDefinition = {
	type: ReportType;
	// Permissão de consulta exigida para pedir este relatório, além de reports.export.
	permission: Permission;
	label: string;
	description: string;
	icon: string;
	// Que data o período filtra.
	periodLabel: string;
	filters: ReportFilterKey[];
	statusOptions?: { value: string; label: string }[];
	// O que o ficheiro traz, para quem o pede: uma linha por quê, e os grupos de colunas.
	rowLabel: string;
	contents: string[];
};

export const enrollmentStatusLabels: Record<string, string> = {
	not_started: "Não iniciado",
	in_progress: "Em curso",
	completed: "Concluído",
};

export const companyRequestStatusLabels: Record<string, string> = {
	new: "Novo",
	in_progress: "Em tratamento",
	closed: "Fechado",
};

// Estado das notícias (posts.status).
export const postStatusLabels: Record<string, string> = {
	published: "Publicada",
	draft: "Rascunho",
	archived: "Arquivada",
};

export const trainingModalityLabels: Record<string, string> = {
	in_person: "Presencial",
	online: "Online",
	hybrid: "Híbrido",
	undecided: "A definir",
};

// Os sete perfis de acesso (lib/permissions.ts).
export const roleLabels: Record<string, string> = ROLE_LABELS;

// Pedidos: estado "em aberto" = novo ou em tratamento (o mesmo valor da lista de pedidos).
export const OPEN_REQUEST_STATUS = "open";

// Pedidos: o filtro de resultado aceita os três resultados e "none" (sem resultado registado).
export const NO_OUTCOME = "none";
export const reportOutcomeOptions: { value: string; label: string }[] = [
	...Object.entries(leadOutcomeLabels).map(([value, label]) => ({ value, label })),
	{ value: NO_OUTCOME, label: "Sem resultado registado" },
];

// Pedidos: o filtro de responsável aceita o id de uma conta ou "none" (sem responsável).
export const NO_ASSIGNEE = "none";

// Exportar um relatório exige reports.export e, além disso, poder consultar os dados
// que ele contém. Quem não vê utilizadores não os recebe em Excel.
export const REPORT_EXPORT_PERMISSION: Permission = "reports.export";

export const reportPermissions: Record<ReportType, Permission> = {
	enrollments: "enrolments.view",
	courses: "courses.view",
	users: "users.view",
	companyRequests: "leads.view",
	posts: "content.view",
};

export function isReportType(value: unknown): value is ReportType {
	return typeof value === "string" && Object.hasOwn(reportPermissions, value);
}

// O perfil pode pedir este relatório?
export function canRequestReport(role: UserRole | string | null | undefined, type: ReportType): boolean {
	return can(role, REPORT_EXPORT_PERMISSION) && can(role, reportPermissions[type]);
}

const toOptions = (labels: Record<string, string>) =>
	Object.entries(labels).map(([value, label]) => ({ value, label }));

export const reportDefinitions: ReportDefinition[] = [
	{
		type: "enrollments",
		permission: reportPermissions.enrollments,
		label: "Inscrições",
		description: "Todas as inscrições com formando, programa, estado, valor e pagamento.",
		icon: "ph-clipboard-text",
		periodLabel: "Data de inscrição",
		filters: ["period", "course", "status"],
		statusOptions: toOptions(enrollmentStatusLabels),
		rowLabel: "Uma linha por inscrição",
		contents: [
			"Formando e e-mail",
			"Programa, categorias e modalidade",
			"Datas da edição",
			"Estado, progresso e data de conclusão",
			"Valor, pagamento e referência",
		],
	},
	{
		type: "courses",
		permission: reportPermissions.courses,
		label: "Programas e ocupação",
		description: "Por programa: vagas, inscritos, taxa de ocupação, conclusões e receita.",
		icon: "ph-chart-bar",
		periodLabel: "Inscrições feitas entre",
		filters: ["period"],
		rowLabel: "Uma linha por programa, de todos os estados",
		contents: [
			"Estado, categorias e formadores",
			"Modalidade e datas da edição",
			"Preço e vagas",
			"Inscritos no período e no total, ocupação e conclusões",
			"Receita recebida no período",
		],
	},
	{
		type: "users",
		permission: reportPermissions.users,
		label: "Utilizadores",
		description: "Contas registadas com perfil, estado, número de inscrições e último acesso.",
		icon: "ph-users",
		periodLabel: "Data de registo",
		filters: ["period", "role"],
		rowLabel: "Uma linha por conta",
		contents: [
			"Nome, e-mail e nome de utilizador",
			"Perfil e bloqueio",
			"Data de registo e último acesso",
			"Inscrições e programas concluídos",
		],
	},
	{
		type: "companyRequests",
		permission: reportPermissions.companyRequests,
		label: "Pedidos do site",
		description: "Propostas, conversas, brochuras, catálogo, avisos de edição e pedidos de inscrição recebidos pelo site.",
		icon: "ph-buildings",
		periodLabel: "Data do pedido",
		filters: ["period", "kind", "status", "outcome", "assignee"],
		statusOptions: [
			{ value: OPEN_REQUEST_STATUS, label: "Em aberto (novo ou em tratamento)" },
			...toOptions(companyRequestStatusLabels),
		],
		rowLabel: "Uma linha por pedido",
		contents: [
			"Data, tipo e classificação do pedido",
			"Programa ou tema e página de origem",
			"Empresa, contacto, cargo, e-mail e telefone",
			"Sector, participantes, modalidade e necessidade",
			"Estado, responsável, primeira resposta e fecho",
			"Resultado, motivo e notas internas",
		],
	},
	{
		type: "posts",
		permission: reportPermissions.posts,
		label: "Notícias",
		description: "Notícias do site com estado, categoria, autor, datas e o que lhes falta (capa, versão inglesa).",
		icon: "ph-newspaper",
		periodLabel: "Data de publicação (nos rascunhos, de criação)",
		filters: ["period", "status"],
		statusOptions: toOptions(postStatusLabels),
		rowLabel: "Uma linha por notícia",
		contents: [
			"Título em português e em inglês",
			"Categoria, estado e destaque",
			"Autor",
			"Datas de criação, publicação e última alteração",
			"Imagem de capa e endereço no site",
		],
	},
];

export const reportDefinitionMap = new Map(reportDefinitions.map((def) => [def.type, def]));

// Relatórios que o perfil pode pedir (lista vazia quando não pode exportar).
export function reportDefinitionsFor(role: UserRole | string | null | undefined): ReportDefinition[] {
	return reportDefinitions.filter((def) => canRequestReport(role, def.type));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;
// Ids do better-auth: texto sem espaços (letras, algarismos, "-" e "_").
const USER_ID = /^[A-Za-z0-9_-]{1,80}$/;

// O dia existe no calendário (2026-02-30 não passa).
function isRealDay(value: string) {
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Valida os filtros (no pedido e outra vez no worker). Lança Error com mensagem para o utilizador.
export function cleanReportFilters(type: ReportType, input: ReportFilters): ReportFilters {
	const def = reportDefinitionMap.get(type);
	if (!def) throw new Error("Tipo de relatório desconhecido.");
	const filters: ReportFilters = {};

	if (def.filters.includes("period")) {
		for (const key of ["from", "to"] as const) {
			const value = input[key]?.trim();
			if (!value) continue;
			if (!DATE.test(value) || !isRealDay(value)) throw new Error("Indique datas válidas.");
			filters[key] = value;
		}
		if (filters.from && filters.to && filters.to < filters.from) {
			throw new Error("A data final não pode ser anterior à inicial.");
		}
	}
	if (def.filters.includes("course") && input.courseId) {
		if (!UUID.test(input.courseId)) throw new Error("Programa inválido.");
		filters.courseId = input.courseId;
	}
	if (def.filters.includes("status") && input.status) {
		if (!def.statusOptions?.some((option) => option.value === input.status)) {
			throw new Error("Estado inválido.");
		}
		filters.status = input.status;
	}
	if (def.filters.includes("role") && input.role) {
		if (!Object.hasOwn(roleLabels, input.role)) throw new Error("Perfil inválido.");
		filters.role = input.role;
	}
	if (def.filters.includes("kind") && input.kind) {
		if (!isLeadKind(input.kind)) throw new Error("Tipo de pedido inválido.");
		filters.kind = input.kind;
	}
	if (def.filters.includes("outcome") && input.outcome) {
		if (input.outcome !== NO_OUTCOME && !isLeadOutcome(input.outcome)) throw new Error("Resultado inválido.");
		filters.outcome = input.outcome;
	}
	if (def.filters.includes("assignee") && input.assignee) {
		if (input.assignee !== NO_ASSIGNEE && !USER_ID.test(input.assignee)) throw new Error("Responsável inválido.");
		filters.assignee = input.assignee;
	}
	return filters;
}

// Descrição do filtro de tipo de pedido, para o email, a folha e a lista de pedidos.
export function describeKindFilter(kind: string | undefined) {
	return kind && isLeadKind(kind) ? `Tipo de pedido: ${leadKindLabels[kind]}` : null;
}

// Descrição do filtro de resultado ("Resultado: Ganho", "Resultado: Sem resultado registado").
export function describeOutcomeFilter(outcome: string | undefined) {
	if (!outcome) return null;
	const label = reportOutcomeOptions.find((option) => option.value === outcome)?.label;
	return label ? `Resultado: ${label}` : null;
}

// Descrição do filtro de estado com os nomes de cada relatório.
export function describeStatusFilter(type: ReportType, status: string | undefined) {
	if (!status) return null;
	const label = reportDefinitionMap.get(type)?.statusOptions?.find((option) => option.value === status)?.label;
	return label ? `Estado: ${label}` : null;
}

// "1 Jan 2026": o mesmo formato de datas do backoffice (resumo do Excel, actividade, pedidos).
export function formatReportDay(value: string) {
	return formatDay(value);
}

export function describePeriod(filters: ReportFilters) {
	if (filters.from && filters.to) return `${formatReportDay(filters.from)} a ${formatReportDay(filters.to)}`;
	if (filters.from) return `Desde ${formatReportDay(filters.from)}`;
	if (filters.to) return `Até ${formatReportDay(filters.to)}`;
	return "Todo o período";
}
