CREATE TYPE "public"."offer_type" AS ENUM('executive', 'technical');--> statement-breakpoint
CREATE TYPE "public"."lead_kind" AS ENUM('proposal', 'conversation', 'brochure', 'catalogue', 'interest', 'enrolment');--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "offer_type" "offer_type" DEFAULT 'technical' NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "audience_levels" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "kind" "lead_kind" DEFAULT 'proposal' NOT NULL;--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "programme" varchar(300);--> statement-breakpoint
ALTER TABLE "company_requests" ADD COLUMN "origin" varchar(200);--> statement-breakpoint
-- Ponto de partida para os programas já existentes, a rever no backoffice (Cursos):
-- Liderança e Gestão são oferta executiva; as restantes áreas, formação técnica.
UPDATE "courses" c SET "offer_type" = 'executive'
WHERE EXISTS (
	SELECT 1 FROM "course_categories" cc
	JOIN "categories" cat ON cat."id" = cc."category_id"
	WHERE cc."course_id" = c."id" AND cat."slug" IN ('lideranca', 'gestao')
);--> statement-breakpoint
-- Níveis de responsabilidade deduzidos do tipo de oferta e do nível do curso.
UPDATE "courses" SET "audience_levels" = CASE
	WHEN "offer_type" = 'executive' AND "skill_level" = 'advanced' THEN '["decide","manage"]'::jsonb
	WHEN "offer_type" = 'executive' AND "skill_level" = 'intermediate' THEN '["manage"]'::jsonb
	WHEN "offer_type" = 'executive' THEN '["manage","execute"]'::jsonb
	WHEN "skill_level" = 'beginner' THEN '["execute"]'::jsonb
	ELSE '["manage","execute"]'::jsonb
END;
