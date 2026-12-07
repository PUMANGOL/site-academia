import { relations } from "drizzle-orm";
import { pgEnum, pgTable, integer, jsonb, text, timestamp, uuid, varchar, boolean, index } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { courses } from "./catalog";
import type { LeadKind, LeadOutcome, RequestEventType } from "./types";

export const companyRequestStatusEnum = pgEnum("company_request_status", [
	"new",
	"in_progress",
	"closed",
]);

export type CompanyRequestStatus = (typeof companyRequestStatusEnum.enumValues)[number];

export const trainingModalityEnum = pgEnum("training_modality", [
	"in_person",
	"online",
	"hybrid",
	"undecided",
]);

export type TrainingModality = (typeof trainingModalityEnum.enumValues)[number];

// Acção de captação: cada uma tem os seus campos e a sua classificação comercial.
export const leadKindEnum = pgEnum("lead_kind", [
	"proposal",
	"conversation",
	"brochure",
	"catalogue",
	"interest",
	"enrolment",
]);

// Resultado comercial de um pedido: ganho, perdido ou sem qualificação.
export const leadOutcomeEnum = pgEnum("lead_outcome", ["won", "lost", "unqualified"]);

// Pedidos recebidos pelo site: propostas, conversas, brochuras, catálogo,
// listas de interesse e pedidos de inscrição.
export const companyRequests = pgTable(
	"company_requests",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		kind: leadKindEnum("kind").$type<LeadKind>().notNull().default("proposal"),
		// Programa ou tema a que o pedido diz respeito, e página de onde partiu.
		programme: varchar("programme", { length: 300 }),
		origin: varchar("origin", { length: 200 }),
		companyName: varchar("company_name", { length: 180 }).notNull(),
		contactName: varchar("contact_name", { length: 180 }).notNull(),
		jobTitle: varchar("job_title", { length: 120 }),
		email: varchar("email", { length: 320 }).notNull(),
		phone: varchar("phone", { length: 40 }),
		sector: varchar("sector", { length: 120 }),
		participants: integer("participants"),
		trainingAreas: text("training_areas").notNull(),
		modality: trainingModalityEnum("modality").notNull().default("undecided"),
		message: text("message"),
		// Aceitação da política de privacidade no momento do envio.
		privacyConsent: boolean("privacy_consent").notNull().default(false),
		status: companyRequestStatusEnum("status").notNull().default("new"),
		internalNotes: text("internal_notes"),
		// Último utilizador do backoffice que alterou o pedido.
		handledBy: text("handled_by").references(() => user.id, { onDelete: "set null" }),
		// Responsável pelo pedido (diferente de quem o alterou por último).
		assignedTo: text("assigned_to").references(() => user.id, { onDelete: "set null" }),
		// Primeira vez que a equipa saiu de "novo", atribuiu o pedido ou registou um resultado.
		firstResponseAt: timestamp("first_response_at"),
		// Preenchido quando o estado passa a "fechado"; limpo quando o pedido é reaberto.
		closedAt: timestamp("closed_at"),
		outcome: leadOutcomeEnum("outcome").$type<LeadOutcome>(),
		outcomeReason: text("outcome_reason"),
		// Programa a que o pedido diz respeito, quando `programme` é o título de um
		// curso publicado (preenchido no envio do pedido).
		courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [
		index("company_requests_created_idx").on(table.createdAt),
		index("company_requests_status_created_idx").on(table.status, table.createdAt),
		index("company_requests_assigned_idx").on(table.assignedTo),
	]
);

// Dados de cada registo da cronologia, conforme o tipo:
// status   -> { from, to }
// assigned -> { from, to, fromName, toName } (ids de utilizador ou null)
// note     -> { text }
// outcome  -> { outcome, reason }
export type RequestEventData = Record<string, unknown>;

// Cronologia de um pedido: mudanças de estado, atribuições, notas e resultado.
export const requestEvents = pgTable(
	"request_events",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		requestId: uuid("request_id")
			.notNull()
			.references(() => companyRequests.id, { onDelete: "cascade" }),
		actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
		// Nome no momento do registo: mantém-se legível se a conta for apagada.
		actorName: varchar("actor_name", { length: 180 }),
		type: varchar("type", { length: 40 }).$type<RequestEventType>().notNull(),
		data: jsonb("data").$type<RequestEventData>().notNull().default({}),
		createdAt: timestamp("created_at").defaultNow().notNull(),
	},
	(table) => [index("request_events_request_created_idx").on(table.requestId, table.createdAt)]
);

export const companyRequestsRelations = relations(companyRequests, ({ one, many }) => ({
	handler: one(user, {
		fields: [companyRequests.handledBy],
		references: [user.id],
		relationName: "companyRequestHandler",
	}),
	assignee: one(user, {
		fields: [companyRequests.assignedTo],
		references: [user.id],
		relationName: "companyRequestAssignee",
	}),
	course: one(courses, {
		fields: [companyRequests.courseId],
		references: [courses.id],
	}),
	events: many(requestEvents),
}));

export const requestEventsRelations = relations(requestEvents, ({ one }) => ({
	request: one(companyRequests, {
		fields: [requestEvents.requestId],
		references: [companyRequests.id],
	}),
	actor: one(user, {
		fields: [requestEvents.actorId],
		references: [user.id],
	}),
}));
