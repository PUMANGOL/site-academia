// Permissões do backoffice e matriz por perfil. Este módulo não importa nada do
// servidor: pode ser usado em componentes de cliente (menu, botões) e no servidor
// (lib/admin-auth.ts). O servidor é sempre quem decide; o cliente só esconde o que
// o perfil não pode usar.

import { DEFAULT_USER_ROLE, USER_ROLES, isUserRole, type UserRole } from "./roles";

export const PERMISSIONS = [
	"dashboard.view",
	"leads.view",
	"leads.manage",
	"courses.view",
	"courses.manage",
	"courses.own",
	"instructors.view",
	"instructors.manage",
	"enrolments.view",
	"enrolments.manage",
	"enrolments.own",
	"content.view",
	"content.manage",
	"reports.view",
	"reports.export",
	"users.view",
	"users.manage",
	"emails.view",
	"emails.manage",
	"audit.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: unknown): value is Permission {
	return typeof value === "string" && (PERMISSIONS as readonly string[]).includes(value);
}

// Matriz de acesso: o que cada perfil pode fazer.
// "own" = só os programas que o formador lecciona (e os respectivos inscritos).
export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
	admin: [
		"dashboard.view",
		"leads.view",
		"leads.manage",
		"courses.view",
		"courses.manage",
		"instructors.view",
		"instructors.manage",
		"enrolments.view",
		"enrolments.manage",
		"content.view",
		"content.manage",
		"reports.view",
		"reports.export",
		"users.view",
		"users.manage",
		"emails.view",
		"emails.manage",
		"audit.view",
	],
	commercial: [
		"dashboard.view",
		"leads.view",
		"leads.manage",
		"courses.view",
		"instructors.view",
		"enrolments.view",
		"reports.view",
		"reports.export",
	],
	training: [
		"dashboard.view",
		"leads.view",
		"courses.view",
		"courses.manage",
		"instructors.view",
		"instructors.manage",
		"enrolments.view",
		"enrolments.manage",
		"reports.view",
		"reports.export",
	],
	editor: ["dashboard.view", "courses.view", "content.view", "content.manage"],
	viewer: [
		"dashboard.view",
		"leads.view",
		"courses.view",
		"instructors.view",
		"enrolments.view",
		"content.view",
		"reports.view",
		"reports.export",
	],
	instructor: ["dashboard.view", "courses.own", "enrolments.own"],
	student: [],
};

// Nome de cada perfil, como aparece no backoffice.
export const ROLE_LABELS: Record<UserRole, string> = {
	admin: "Administrador",
	commercial: "Gestor comercial",
	training: "Gestor de formação",
	editor: "Editor de conteúdos",
	viewer: "Direcção (consulta)",
	instructor: "Formador",
	student: "Estudante",
};

// Uma frase por perfil, para a página "Perfis e permissões" e para a escolha do
// perfil ao criar um utilizador.
export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
	admin: "Acesso total ao backoffice, incluindo utilizadores, perfis, fila de e-mails e registo de actividade.",
	commercial:
		"Trata os pedidos recebidos pelo site (estado, responsável, notas, resultado e exportação) e consulta programas, formadores e inscrições.",
	training: "Gere programas, categorias, formadores, edições e inscrições, e consulta os pedidos.",
	editor: "Gere páginas, notícias e ficheiros, e consulta os programas.",
	viewer: "Consulta todos os painéis, listagens e relatórios e pode exportar, sem alterar nada.",
	instructor: "Vê apenas os programas que lecciona e os respectivos inscritos.",
	student: "Não tem acesso ao backoffice; usa apenas a área do aluno no site.",
};

// Perfis que entram no backoffice (têm pelo menos uma permissão).
export const BACKOFFICE_ROLES: readonly UserRole[] = USER_ROLES.filter(
	(role) => ROLE_PERMISSIONS[role].length > 0
);

// Texto de cada permissão, para a matriz de perfis.
export const permissionLabels: Record<Permission, string> = {
	"dashboard.view": "Ver o painel",
	"leads.view": "Ver os pedidos",
	"leads.manage": "Tratar pedidos (estado, responsável, notas e resultado)",
	"courses.view": "Ver programas e edições",
	"courses.manage": "Criar e editar programas e categorias",
	"courses.own": "Ver os programas que lecciona",
	"instructors.view": "Ver os formadores",
	"instructors.manage": "Criar e editar formadores",
	"enrolments.view": "Ver as inscrições",
	"enrolments.manage": "Alterar inscrições",
	"enrolments.own": "Ver os inscritos dos programas que lecciona",
	"content.view": "Ver páginas, notícias e ficheiros",
	"content.manage": "Editar e publicar páginas, notícias e ficheiros",
	"reports.view": "Ver os relatórios",
	"reports.export": "Exportar relatórios e listagens",
	"users.view": "Ver utilizadores e perfis",
	"users.manage": "Criar utilizadores, alterar perfis e bloquear contas",
	"emails.view": "Ver a fila de e-mails",
	"emails.manage": "Reenviar e-mails falhados",
	"audit.view": "Ver o registo de actividade",
};

export type PermissionGroup = {
	key: "overview" | "commercial" | "training" | "content" | "analysis" | "system";
	label: string;
	permissions: readonly Permission[];
};

// Agrupamento para apresentação (os mesmos grupos do menu lateral).
export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
	{ key: "overview", label: "Visão geral", permissions: ["dashboard.view"] },
	{ key: "commercial", label: "Comercial", permissions: ["leads.view", "leads.manage"] },
	{
		key: "training",
		label: "Formação",
		permissions: [
			"courses.view",
			"courses.manage",
			"courses.own",
			"instructors.view",
			"instructors.manage",
			"enrolments.view",
			"enrolments.manage",
			"enrolments.own",
		],
	},
	{ key: "content", label: "Conteúdos", permissions: ["content.view", "content.manage"] },
	{ key: "analysis", label: "Análise", permissions: ["reports.view", "reports.export"] },
	{
		key: "system",
		label: "Sistema",
		permissions: ["users.view", "users.manage", "emails.view", "emails.manage", "audit.view"],
	},
];

// Aceita o valor em bruto de user.role (a sessão do cliente traz texto):
// um valor desconhecido ou em falta não tem permissões.
type RoleInput = UserRole | string | null | undefined;

// Perfil válido a partir de um valor em bruto; o que não for reconhecido conta
// como o perfil por omissão (estudante, sem acesso).
export function toUserRole(role: RoleInput): UserRole {
	return isUserRole(role) ? role : DEFAULT_USER_ROLE;
}

export function permissionsOf(role: RoleInput): readonly Permission[] {
	return isUserRole(role) ? ROLE_PERMISSIONS[role] : [];
}

export function can(role: RoleInput, permission: Permission): boolean {
	return permissionsOf(role).includes(permission);
}

// Verdadeiro quando o perfil tem pelo menos uma das permissões indicadas.
export function canAny(role: RoleInput, permissions: readonly Permission[]): boolean {
	const granted = permissionsOf(role);
	return permissions.some((permission) => granted.includes(permission));
}

export function hasBackofficeAccess(role: RoleInput): boolean {
	return permissionsOf(role).length > 0;
}

// Perfis que têm uma permissão (por exemplo, quem pode ser responsável por um
// pedido: rolesWith("leads.manage")).
export function rolesWith(permission: Permission): UserRole[] {
	return USER_ROLES.filter((role) => ROLE_PERMISSIONS[role].includes(permission));
}
