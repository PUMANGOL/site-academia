CREATE TYPE "public"."lead_outcome" AS ENUM('won', 'lost', 'unqualified');--> statement-breakpoint
CREATE TABLE "request_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"actor_id" text,
	"actor_name" varchar(180),
	"type" varchar(40) NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text,
	"actor_name" varchar(180) NOT NULL,
	"actor_role" varchar(40) NOT NULL,
	"action" varchar(80) NOT NULL,
	"entity_type" varchar(40) NOT NULL,
	"entity_id" varchar(80),
	"summary" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "assigned_to" text;--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "first_response_at" timestamp;--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "closed_at" timestamp;--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "outcome" "lead_outcome";--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "outcome_reason" text;--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "course_id" uuid;--> statement-breakpoint
ALTER TABLE "request_events" ADD CONSTRAINT "request_events_request_id_company_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."company_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_events" ADD CONSTRAINT "request_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "request_events_request_created_idx" ON "request_events" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_created_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_log_entity_idx" ON "audit_log" USING btree ("entity_type","entity_id");--> statement-breakpoint
ALTER TABLE "company_requests" ADD CONSTRAINT "company_requests_assigned_to_user_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_requests" ADD CONSTRAINT "company_requests_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "company_requests_status_created_idx" ON "company_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "company_requests_assigned_idx" ON "company_requests" USING btree ("assigned_to");--> statement-breakpoint
-- Os perfis passam a ser validados na aplicação (lib/roles.ts). A restrição do
-- script manual db/roles.sql, se tiver sido aplicada, deixaria de fora os novos perfis.
ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "user_role_check";--> statement-breakpoint
-- Pedidos já tratados antes desta migração: a data da última alteração é a melhor
-- aproximação à data de fecho e à da primeira resposta.
UPDATE "company_requests" SET "closed_at" = "updated_at" WHERE "status" = 'closed';--> statement-breakpoint
UPDATE "company_requests" SET "first_response_at" = "updated_at" WHERE "status" <> 'new';--> statement-breakpoint
-- Liga os pedidos existentes ao programa quando `programme` é o título (pt ou en)
-- de um curso; havendo títulos repetidos, prefere o curso publicado mais antigo.
UPDATE "company_requests" r SET "course_id" = (
	SELECT c."id" FROM "courses" c
	WHERE btrim(c."title"->>'pt') = btrim(r."programme") OR btrim(c."title"->>'en') = btrim(r."programme")
	ORDER BY (c."status" = 'published') DESC, c."created_at", c."id"
	LIMIT 1
)
WHERE r."programme" IS NOT NULL;
