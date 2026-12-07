import { relations } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { user } from "./auth";

// Registo de actividade do backoffice: quem fez o quê, e quando.
// Escreve-se com logAudit() (lib/audit.ts); nunca se altera nem se apaga.
export const auditLog = pgTable(
	"audit_log",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
		// Nome e perfil no momento da acção: mantêm-se se a conta mudar ou for apagada.
		actorName: varchar("actor_name", { length: 180 }).notNull(),
		actorRole: varchar("actor_role", { length: 40 }).notNull(),
		// Por exemplo "course.update", "user.role", "lead.status" (lista em lib/audit.ts).
		action: varchar("action", { length: 80 }).notNull(),
		entityType: varchar("entity_type", { length: 40 }).notNull(),
		entityId: varchar("entity_id", { length: 80 }),
		// Uma frase em português que descreve a acção.
		summary: text("summary").notNull(),
		metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [
		index("audit_log_created_idx").on(table.createdAt),
		index("audit_log_entity_idx").on(table.entityType, table.entityId),
	]
);

export const auditLogRelations = relations(auditLog, ({ one }) => ({
	actor: one(user, {
		fields: [auditLog.actorId],
		references: [user.id],
	}),
}));
