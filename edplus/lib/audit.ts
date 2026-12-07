// Registo de actividade do backoffice (tabela audit_log). Só para o servidor:
// server actions, route handlers e worker. As etiquetas seguem para os componentes
// de cliente como propriedades.

import { db } from "@/db";
import { auditLog } from "@/db/schema";

// Tipos de entidade sobre os quais se regista actividade (audit_log.entity_type).
export const AUDIT_ENTITY_TYPES = [
	"lead",
	"course",
	"category",
	"instructor",
	"enrolment",
	"post",
	"page",
	"media",
	"report",
	"user",
	"email",
] as const;

export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const auditEntityLabels: Record<AuditEntityType, string> = {
	lead: "Pedido",
	course: "Programa",
	category: "Categoria",
	instructor: "Formador",
	enrolment: "Inscrição",
	post: "Notícia",
	page: "Página",
	media: "Ficheiro",
	report: "Relatório",
	user: "Utilizador",
	email: "E-mail",
};

// Acções registadas (audit_log.action), no formato "<entidade>.<acção>".
export const AUDIT_ACTIONS = [
	"lead.status",
	"lead.assign",
	"lead.note",
	"lead.outcome",
	"lead.bulk",
	"lead.export",
	"course.create",
	"course.update",
	"course.status",
	"course.delete",
	"category.create",
	"category.update",
	"category.status",
	"category.delete",
	"instructor.create",
	"instructor.update",
	"instructor.link",
	"instructor.unlink",
	"instructor.delete",
	"enrolment.status",
	"enrolment.delete",
	"enrolment.export",
	"post.create",
	"post.update",
	"post.status",
	"post.delete",
	"page.publish",
	"page.discard",
	"page.restore",
	"media.upload",
	"media.delete",
	"report.request",
	"user.create",
	"user.update",
	"user.role",
	"user.ban",
	"user.unban",
	"user.password",
	"email.retry",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export function isAuditAction(value: unknown): value is AuditAction {
	return typeof value === "string" && (AUDIT_ACTIONS as readonly string[]).includes(value);
}

export function isAuditEntityType(value: unknown): value is AuditEntityType {
	return typeof value === "string" && (AUDIT_ENTITY_TYPES as readonly string[]).includes(value);
}

// Nome de cada acção, para os filtros e a listagem da página "Actividade".
export const auditActionLabels: Record<AuditAction, string> = {
	"lead.status": "Estado do pedido alterado",
	"lead.assign": "Pedido atribuído",
	"lead.note": "Nota adicionada ao pedido",
	"lead.outcome": "Resultado do pedido registado",
	"lead.bulk": "Pedidos alterados em conjunto",
	"lead.export": "Pedidos exportados",
	"course.create": "Programa criado",
	"course.update": "Programa editado",
	"course.status": "Estado do programa alterado",
	"course.delete": "Programa eliminado",
	"category.create": "Categoria criada",
	"category.update": "Categoria editada",
	"category.status": "Categoria activada ou desactivada",
	"category.delete": "Categoria eliminada",
	"instructor.create": "Formador criado",
	"instructor.update": "Formador editado",
	"instructor.link": "Conta ligada ao formador",
	"instructor.unlink": "Conta desligada do formador",
	"instructor.delete": "Formador eliminado",
	"enrolment.status": "Estado da inscrição alterado",
	"enrolment.delete": "Inscrição eliminada",
	"enrolment.export": "Inscrições exportadas",
	"post.create": "Notícia criada",
	"post.update": "Notícia editada",
	"post.status": "Estado da notícia alterado",
	"post.delete": "Notícia eliminada",
	"page.publish": "Página publicada",
	"page.discard": "Rascunho da página descartado",
	"page.restore": "Versão da página reposta",
	"media.upload": "Ficheiro carregado",
	"media.delete": "Ficheiro eliminado",
	"report.request": "Relatório pedido",
	"user.create": "Utilizador criado",
	"user.update": "Utilizador editado",
	"user.role": "Perfil do utilizador alterado",
	"user.ban": "Conta bloqueada",
	"user.unban": "Conta desbloqueada",
	"user.password": "Palavra-passe redefinida",
	"email.retry": "Envio de e-mail repetido",
};

// Quem fez a acção: a sessão do backoffice (ou qualquer objecto com o mesmo
// formato). null = acção do sistema (worker, tarefas agendadas).
export type AuditActor = {
	user: { id: string; name?: string | null; email?: string | null; role?: string | null };
} | null;

export type AuditEntry = {
	action: AuditAction;
	entityType: AuditEntityType;
	entityId?: string | null;
	// Uma frase em português, por exemplo: «Publicou o programa "Gestão de Risco".»
	summary: string;
	// Dados de apoio (valores antes e depois, filtros...). Nunca palavras-passe.
	metadata?: Record<string, unknown>;
};

// Transacção do Drizzle (o argumento de db.transaction) ou a própria ligação.
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = Transaction | typeof db;

const SYSTEM_ACTOR_NAME = "Sistema";
const SYSTEM_ACTOR_ROLE = "system";

// Regista uma acção no registo de actividade. Nunca lança: uma falha na escrita
// fica no log do servidor e a acção principal segue.
// Com `tx`, o registo fica na mesma transacção da acção (desfaz-se com ela); a
// escrita usa um savepoint, para que uma falha aqui não invalide a transacção.
export async function logAudit(actor: AuditActor, entry: AuditEntry, tx?: Executor): Promise<void> {
	try {
		const values = {
			actorId: actor?.user.id ?? null,
			actorName: (actor ? actor.user.name || actor.user.email || "Utilizador" : SYSTEM_ACTOR_NAME).slice(0, 180),
			actorRole: (actor ? actor.user.role || "unknown" : SYSTEM_ACTOR_ROLE).slice(0, 40),
			action: entry.action.slice(0, 80),
			entityType: entry.entityType.slice(0, 40),
			entityId: entry.entityId ? String(entry.entityId).slice(0, 80) : null,
			summary: entry.summary,
			metadata: entry.metadata ?? {},
		};
		if (tx) {
			await tx.transaction(async (savepoint) => {
				await savepoint.insert(auditLog).values(values);
			});
		} else {
			await db.insert(auditLog).values(values);
		}
	} catch (error) {
		console.error(`logAudit(${entry.action}):`, error);
	}
}
