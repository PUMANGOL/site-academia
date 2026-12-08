"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { courseCategories, courseInstructors, courses, enrollments, orderItems } from "@/db/schema";
import type { AudienceLevel, CourseModality, CourseStatus, OfferType, SkillLevel } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { SLUG_PATTERN } from "@/lib/content";
import { isAudienceLevel, isOfferType, sortLevels } from "@/lib/programme-meta";
import {
	ActionError,
	actionFailure,
	fail,
	isForeignKeyViolation,
	isRecord,
	isUniqueViolation,
	isUuid,
	quoted,
	type ActionResult,
	type Tx,
} from "./shared";

export type CourseFormInput = {
	slug: string;
	titlePt: string;
	titleEn: string;
	excerptPt: string;
	excerptEn: string;
	descriptionPt: string;
	descriptionEn: string;
	objectivesPt: string;
	objectivesEn: string;
	imageUrl: string;
	// Preço em kwanzas, com ponto ou vírgula decimal e no máximo 2 casas ("" = 0).
	price: string;
	skillLevel: SkillLevel;
	offerType: OfferType;
	audienceLevels: AudienceLevel[];
	status: CourseStatus;
	instructorIds: string[];
	modality: CourseModality;
	// Duração em horas: maior que zero, ou null (por definir).
	durationHours: number | null;
	startDate: string | null;
	endDate: string | null;
	categoryIds: string[];
	isFeatured?: boolean;
	isFree?: boolean;
	seats: number | null;
};

const STATUSES: CourseStatus[] = ["draft", "published", "archived"];
const SKILL_LEVELS: SkillLevel[] = ["beginner", "intermediate", "advanced"];
const MODALITIES: CourseModality[] = ["in_person", "online"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// numeric(12,2): até 10 algarismos inteiros e 2 decimais.
const PRICE_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

const DUPLICATE_SLUG = "Já existe um programa com este endereço.";

const statusLabels: Record<CourseStatus, string> = {
	draft: "Rascunho",
	published: "Publicado",
	archived: "Arquivado",
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function uuidList(value: unknown, message: string, field: string): string[] {
	if (value === undefined || value === null) return [];
	if (!Array.isArray(value) || !value.every(isUuid)) throw new ActionError(message, field);
	return [...new Set(value)];
}

// Valida os dados do formulário e devolve os valores prontos a gravar.
// Lança ActionError com o campo em causa.
function parseInput(input: unknown) {
	if (!isRecord(input)) throw new ActionError("Dados inválidos.");

	const slug = text(input.slug);
	if (!SLUG_PATTERN.test(slug) || slug.length > 180) {
		throw new ActionError("O endereço só pode ter letras minúsculas, números e hífens.", "slug");
	}
	const titlePt = text(input.titlePt);
	if (!titlePt) throw new ActionError("Indique o título em português.", "titlePt");

	const priceRaw = text(input.price).replace(/\s/g, "").replace(",", ".");
	if (priceRaw && !PRICE_PATTERN.test(priceRaw)) {
		throw new ActionError(
			"Indique um preço válido: zero ou mais, com duas casas decimais no máximo (ex.: 150000 ou 150000,50).",
			"price"
		);
	}

	const seats = input.seats ?? null;
	if (seats !== null && (typeof seats !== "number" || !Number.isInteger(seats) || seats < 0)) {
		throw new ActionError("Indique um número inteiro de vagas, ou deixe o campo em branco.", "seats");
	}

	const durationHours = input.durationHours ?? null;
	if (
		durationHours !== null &&
		(typeof durationHours !== "number" || !Number.isFinite(durationHours) || durationHours <= 0 || durationHours > 10000)
	) {
		throw new ActionError(
			"Indique uma duração em horas maior que zero, ou deixe o campo em branco.",
			"durationHours"
		);
	}

	const startDate = text(input.startDate) || null;
	const endDate = text(input.endDate) || null;
	if (startDate !== null && !DATE_PATTERN.test(startDate)) throw new ActionError("Indique datas válidas.", "startDate");
	if (endDate !== null && !DATE_PATTERN.test(endDate)) throw new ActionError("Indique datas válidas.", "endDate");
	if (startDate && endDate && endDate < startDate) {
		throw new ActionError("A data de fim não pode ser anterior à data de início.", "endDate");
	}

	const modality = input.modality as CourseModality;
	if (!MODALITIES.includes(modality)) throw new ActionError("Modalidade inválida.", "modality");
	const offerType = input.offerType;
	if (!isOfferType(offerType)) throw new ActionError("Tipo de oferta inválido.", "offerType");
	const audienceLevels = input.audienceLevels ?? [];
	if (!Array.isArray(audienceLevels) || !audienceLevels.every(isAudienceLevel)) {
		throw new ActionError("Nível de responsabilidade inválido.", "audienceLevels");
	}
	const status = input.status as CourseStatus;
	if (!STATUSES.includes(status)) throw new ActionError("Estado inválido.", "status");
	const skillLevel = input.skillLevel as SkillLevel;
	if (!SKILL_LEVELS.includes(skillLevel)) throw new ActionError("Nível inválido.", "skillLevel");

	const instructorIds = uuidList(input.instructorIds, "Formador inválido.", "instructorIds");
	const categoryIds = uuidList(input.categoryIds, "Categoria inválida.", "categoryIds");

	return {
		status,
		instructorIds,
		categoryIds,
		values: {
			slug,
			title: { pt: titlePt, en: text(input.titleEn) },
			excerpt: { pt: text(input.excerptPt), en: text(input.excerptEn) },
			description: { pt: text(input.descriptionPt), en: text(input.descriptionEn) },
			objectives: { pt: text(input.objectivesPt), en: text(input.objectivesEn) },
			imageUrl: text(input.imageUrl),
			price: priceRaw || "0",
			skillLevel,
			offerType,
			// Guardados sempre por ordem decidir, gerir, executar (e sem repetidos).
			audienceLevels: sortLevels(audienceLevels),
			status,
			instructorId: instructorIds[0] ?? null,
			modality,
			durationMinutes: durationHours === null ? null : Math.round(durationHours * 60),
			startDate,
			endDate,
			isFeatured: input.isFeatured === true,
			isFree: input.isFree === true,
			seats,
		},
	};
}

async function syncCategories(tx: Tx, courseId: string, categoryIds: string[]) {
	await tx.delete(courseCategories).where(eq(courseCategories.courseId, courseId));
	if (categoryIds.length) {
		await tx.insert(courseCategories).values(categoryIds.map((categoryId) => ({ courseId, categoryId })));
	}
}

async function syncInstructors(tx: Tx, courseId: string, instructorIds: string[]) {
	await tx.delete(courseInstructors).where(eq(courseInstructors.courseId, courseId));
	if (instructorIds.length) {
		await tx.insert(courseInstructors).values(
			instructorIds.map((instructorId, sortOrder) => ({
				courseId,
				instructorId,
				sortOrder,
			}))
		);
	}
}

function revalidateCatalog(id?: string) {
	revalidatePath("/");
	revalidatePath("/courses", "layout");
	revalidatePath("/catalogo");
	revalidatePath("/calendario");
	revalidatePath("/backoffice/cursos");
	revalidatePath("/backoffice/edicoes");
	if (id) revalidatePath(`/backoffice/cursos/${id}`, "layout");
}

// Erros de gravação com causa conhecida: slug repetido, ou uma categoria / um formador
// que entretanto foi eliminado.
function knownWriteFailure(error: unknown) {
	if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
	if (isForeignKeyViolation(error)) {
		return fail("Uma das categorias ou um dos formadores escolhidos já não existe. Actualize a página e tente de novo.");
	}
	return null;
}

export async function createCourse(input: CourseFormInput): Promise<ActionResult<{ id: string }>> {
	try {
		const session = await assertPermission("courses.manage");
		const { values, status, categoryIds, instructorIds } = parseInput(input);

		// Programa, categorias e formadores gravam-se juntos ou não se grava nada.
		const created = await db.transaction(async (tx) => {
			const [row] = await tx
				.insert(courses)
				.values({ ...values, publishedAt: status === "published" ? new Date() : null })
				.returning({ id: courses.id });
			await syncCategories(tx, row.id, categoryIds);
			await syncInstructors(tx, row.id, instructorIds);
			await logAudit(
				session,
				{
					action: "course.create",
					entityType: "course",
					entityId: row.id,
					summary: `Criou o programa ${quoted(values.title.pt)} (${statusLabels[status].toLowerCase()}).`,
					metadata: { slug: values.slug, status },
				},
				tx
			);
			return row;
		});
		revalidateCatalog();
		return { ok: true, id: created.id };
	} catch (error) {
		return knownWriteFailure(error) ?? actionFailure("createCourse", error, "Não foi possível criar o programa.");
	}
}

export async function updateCourse(id: string, input: CourseFormInput): Promise<ActionResult> {
	try {
		const session = await assertPermission("courses.manage");
		if (!isUuid(id)) throw new ActionError("Programa inválido.");
		const { values, status, categoryIds, instructorIds } = parseInput(input);

		await db.transaction(async (tx) => {
			const [existing] = await tx
				.select({ status: courses.status, publishedAt: courses.publishedAt })
				.from(courses)
				.where(eq(courses.id, id))
				.for("update")
				.limit(1);
			if (!existing) throw new ActionError("Programa não encontrado.");

			await tx
				.update(courses)
				.set({
					...values,
					// A data de publicação é a da primeira vez e não muda nas edições.
					publishedAt: existing.publishedAt ?? (status === "published" ? new Date() : null),
				})
				.where(eq(courses.id, id));
			await syncCategories(tx, id, categoryIds);
			await syncInstructors(tx, id, instructorIds);
			await logAudit(
				session,
				{
					action: "course.update",
					entityType: "course",
					entityId: id,
					summary:
						existing.status === status
							? `Editou o programa ${quoted(values.title.pt)}.`
							: `Editou o programa ${quoted(values.title.pt)} e passou-o de ${quoted(statusLabels[existing.status])} para ${quoted(statusLabels[status])}.`,
					metadata: { slug: values.slug, statusFrom: existing.status, statusTo: status },
				},
				tx
			);
		});
		revalidateCatalog(id);
		return { ok: true };
	} catch (error) {
		return knownWriteFailure(error) ?? actionFailure("updateCourse", error, "Não foi possível actualizar o programa.");
	}
}

// Elimina um programa. Recusa quando há encomendas (a base de dados não deixa) ou
// inscrições (apagá-las em silêncio seria perder o histórico dos formandos).
export async function deleteCourse(id: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("courses.manage");
		if (!isUuid(id)) throw new ActionError("Programa inválido.");

		await db.transaction(async (tx) => {
			const [course] = await tx
				.select({ title: courses.title, slug: courses.slug })
				.from(courses)
				.where(eq(courses.id, id))
				.for("update")
				.limit(1);
			if (!course) throw new ActionError("Programa não encontrado.");

			const [orders] = await tx.select({ total: count() }).from(orderItems).where(eq(orderItems.courseId, id));
			if (orders.total > 0) {
				throw new ActionError(
					`Não é possível eliminar ${quoted(course.title.pt)}: tem encomendas associadas. Arquive o programa em vez de o eliminar.`
				);
			}
			const [enrolled] = await tx.select({ total: count() }).from(enrollments).where(eq(enrollments.courseId, id));
			if (enrolled.total > 0) {
				throw new ActionError(
					enrolled.total === 1
						? `Não é possível eliminar ${quoted(course.title.pt)}: tem 1 inscrição. Arquive o programa em vez de o eliminar.`
						: `Não é possível eliminar ${quoted(course.title.pt)}: tem ${enrolled.total} inscrições. Arquive o programa em vez de o eliminar.`
				);
			}

			await tx.delete(courses).where(eq(courses.id, id));
			await logAudit(
				session,
				{
					action: "course.delete",
					entityType: "course",
					entityId: id,
					summary: `Eliminou o programa ${quoted(course.title.pt)}.`,
					metadata: { slug: course.slug },
				},
				tx
			);
		});
		revalidateCatalog(id);
		return { ok: true };
	} catch (error) {
		if (isForeignKeyViolation(error)) {
			return fail(
				"Não é possível eliminar este programa porque há registos associados (encomendas). Arquive-o em vez de o eliminar."
			);
		}
		return actionFailure("deleteCourse", error, "Não foi possível eliminar o programa.");
	}
}

// Publica, arquiva ou devolve a rascunho. A data de publicação fica com a da primeira
// publicação: voltar a publicar não faz o programa subir na ordenação do site.
export async function updateCourseStatus(id: string, status: CourseStatus): Promise<ActionResult> {
	try {
		const session = await assertPermission("courses.manage");
		if (!isUuid(id)) throw new ActionError("Programa inválido.");
		if (!STATUSES.includes(status)) throw new ActionError("Estado inválido.", "status");

		await db.transaction(async (tx) => {
			const [existing] = await tx
				.select({ title: courses.title, status: courses.status, publishedAt: courses.publishedAt })
				.from(courses)
				.where(eq(courses.id, id))
				.for("update")
				.limit(1);
			if (!existing) throw new ActionError("Programa não encontrado.");
			if (existing.status === status) return;

			await tx
				.update(courses)
				.set({
					status,
					publishedAt: existing.publishedAt ?? (status === "published" ? new Date() : null),
				})
				.where(eq(courses.id, id));
			await logAudit(
				session,
				{
					action: "course.status",
					entityType: "course",
					entityId: id,
					summary: `Passou o programa ${quoted(existing.title.pt)} de ${quoted(statusLabels[existing.status])} para ${quoted(statusLabels[status])}.`,
					metadata: { from: existing.status, to: status },
				},
				tx
			);
		});
		revalidateCatalog(id);
		return { ok: true };
	} catch (error) {
		return actionFailure("updateCourseStatus", error, "Não foi possível alterar o estado do programa.");
	}
}
