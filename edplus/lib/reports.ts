// Relatórios em Excel pedidos no backoffice. O pedido fica em email_jobs (template
// "admin_report") e o worker gera o ficheiro e envia-o por email ao administrador.

import { isLeadKind, leadKindLabels } from "./leads";
import { ROLE_LABELS, can, type Permission } from "./permissions";
import type { UserRole } from "./roles";

export type ReportType = "enrollments" | "courses" | "users" | "companyRequests";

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

export type ReportDefinition = {
	type: ReportType;
	// Permissão de consulta exigida para pedir este relatório, além de reports.export.
	permission: Permission;
	label: string;
	description: string;
	icon: string;
	// Que data o período filtra.
	periodLabel: string;
	filters: ("period" | "course" | "status" | "role" | "kind")[];
	statusOptions?: { value: string; label: string }[];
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

export const trainingModalityLabels: Record<string, string> = {
	in_person: "Presencial",
	online: "Online",
	hybrid: "Híbrido",
	undecided: "A definir",
};

// Os sete perfis de acesso (lib/permissions.ts).
export const roleLabels: Record<string, string> = ROLE_LABELS;

// Exportar um relatório exige reports.export e, além disso, poder consultar os dados
// que ele contém. Quem não vê utilizadores não os recebe em Excel.
export const REPORT_EXPORT_PERMISSION: Permission = "reports.export";

export const reportPermissions: Record<ReportType, Permission> = {
	enrollments: "enrolments.view",
	courses: "courses.view",
	users: "users.view",
	companyRequests: "leads.view",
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
		description: "Todas as inscrições com formando, curso, estado, valor e pagamento.",
		icon: "ph-clipboard-text",
		periodLabel: "Data de inscrição",
		filters: ["period", "course", "status"],
		statusOptions: toOptions(enrollmentStatusLabels),
	},
	{
		type: "courses",
		permission: reportPermissions.courses,
		label: "Cursos e ocupação",
		description: "Por curso: vagas, inscritos, taxa de ocupação, conclusões e receita.",
		icon: "ph-chart-bar",
		periodLabel: "Inscrições feitas entre",
		filters: ["period"],
	},
	{
		type: "users",
		permission: reportPermissions.users,
		label: "Utilizadores",
		description: "Contas registadas com perfil, estado, número de inscrições e último acesso.",
		icon: "ph-users",
		periodLabel: "Data de registo",
		filters: ["period", "role"],
	},
	{
		type: "companyRequests",
		permission: reportPermissions.companyRequests,
		label: "Pedidos do site",
		description: "Propostas, conversas, brochuras, catálogo, avisos de edição e pedidos de inscrição recebidos pelo site.",
		icon: "ph-buildings",
		periodLabel: "Data do pedido",
		filters: ["period", "kind", "status"],
		statusOptions: toOptions(companyRequestStatusLabels),
	},
];

export const reportDefinitionMap = new Map(reportDefinitions.map((def) => [def.type, def]));

// Relatórios que o perfil pode pedir (lista vazia quando não pode exportar).
export function reportDefinitionsFor(role: UserRole | string | null | undefined): ReportDefinition[] {
	return reportDefinitions.filter((def) => canRequestReport(role, def.type));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

// Valida os filtros (no pedido e outra vez no worker). Lança Error com mensagem para o utilizador.
export function cleanReportFilters(type: ReportType, input: ReportFilters): ReportFilters {
	const def = reportDefinitionMap.get(type);
	if (!def) throw new Error("Tipo de relatório desconhecido.");
	const filters: ReportFilters = {};

	if (def.filters.includes("period")) {
		for (const key of ["from", "to"] as const) {
			const value = input[key]?.trim();
			if (!value) continue;
			if (!DATE.test(value)) throw new Error("Indique datas válidas.");
			filters[key] = value;
		}
		if (filters.from && filters.to && filters.to < filters.from) {
			throw new Error("A data final não pode ser anterior à inicial.");
		}
	}
	if (def.filters.includes("course") && input.courseId) {
		if (!UUID.test(input.courseId)) throw new Error("Curso inválido.");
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
	return filters;
}

// Descrição do filtro de tipo de pedido, para o email, a folha e a lista de pedidos.
export function describeKindFilter(kind: string | undefined) {
	return kind && isLeadKind(kind) ? `Tipo de pedido: ${leadKindLabels[kind]}` : null;
}

export function formatReportDay(value: string) {
	const [year, month, day] = value.split("-");
	return `${day}/${month}/${year}`;
}

export function describePeriod(filters: ReportFilters) {
	if (filters.from && filters.to) return `${formatReportDay(filters.from)} a ${formatReportDay(filters.to)}`;
	if (filters.from) return `Desde ${formatReportDay(filters.from)}`;
	if (filters.to) return `Até ${formatReportDay(filters.to)}`;
	return "Todo o período";
}
