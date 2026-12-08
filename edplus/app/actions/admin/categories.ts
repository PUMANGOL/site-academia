"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { categories, courseCategories } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { SLUG_PATTERN } from "@/lib/content";
import { isAreaSlug } from "@/lib/programme-meta";
import {
	ActionError,
	actionFailure,
	fail,
	isRecord,
	isUniqueViolation,
	isUuid,
	mergeLocalized,
	optionalText,
	quoted,
	type ActionResult,
} from "./shared";

export type CategoryFormInput = {
	slug: string;
	namePt: string;
	nameEn: string;
	descriptionPt?: string;
	descriptionEn?: string;
	iconUrl?: string;
	imageUrl?: string;
	sortOrder?: number;
	isActive?: boolean;
};

// Na edição, um campo que não vem (undefined) mantém o valor guardado. Um texto
// vazio ("") limpa o campo: o formulário só deve enviar os campos que mostra preenchidos.
export type CategoryUpdateInput = Partial<CategoryFormInput>;

const DUPLICATE_SLUG = "Já existe uma categoria com este identificador.";

type CleanCategory = {
	slug?: string;
	namePt?: string;
	nameEn?: string;
	descriptionPt?: string;
	descriptionEn?: string;
	iconUrl?: string;
	imageUrl?: string;
	sortOrder?: number;
	isActive?: boolean;
};

// Valida e limpa os campos enviados; os que não vieram ficam undefined.
function cleanInput(input: unknown): CleanCategory {
	if (!isRecord(input)) throw new ActionError("Dados inválidos.");

	const clean: CleanCategory = {
		slug: optionalText(input.slug, 120),
		namePt: optionalText(input.namePt, 160),
		nameEn: optionalText(input.nameEn, 160),
		descriptionPt: optionalText(input.descriptionPt, 2000),
		descriptionEn: optionalText(input.descriptionEn, 2000),
		iconUrl: optionalText(input.iconUrl, 500),
		imageUrl: optionalText(input.imageUrl, 500),
	};

	if (clean.slug !== undefined && !SLUG_PATTERN.test(clean.slug)) {
		throw new ActionError("O identificador só pode ter letras minúsculas, números e hífens.", "slug");
	}
	if (clean.namePt !== undefined && !clean.namePt) {
		throw new ActionError("Indique o nome em português.", "namePt");
	}
	if (input.sortOrder !== undefined && input.sortOrder !== null) {
		const sortOrder = Number(input.sortOrder);
		if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) {
			throw new ActionError("Indique uma ordem válida (número inteiro).", "sortOrder");
		}
		clean.sortOrder = sortOrder;
	}
	if (input.isActive !== undefined && input.isActive !== null) {
		clean.isActive = input.isActive === true;
	}
	return clean;
}

// As categorias aparecem nos filtros e nas fichas do catálogo público.
function revalidateCategories() {
	revalidatePath("/backoffice/categorias");
	revalidatePath("/backoffice/cursos");
	revalidatePath("/courses", "layout");
	revalidatePath("/catalogo");
	revalidatePath("/");
}

export async function createCategory(input: CategoryFormInput): Promise<ActionResult<{ id: string }>> {
	try {
		const session = await assertPermission("courses.manage");
		const clean = cleanInput(input);
		if (clean.slug === undefined) throw new ActionError("Indique o identificador.", "slug");
		if (clean.namePt === undefined) throw new ActionError("Indique o nome em português.", "namePt");

		const name = { pt: clean.namePt, en: clean.nameEn || clean.namePt };
		const [created] = await db.transaction(async (tx) => {
			const rows = await tx
				.insert(categories)
				.values({
					slug: clean.slug!,
					name,
					description: { pt: clean.descriptionPt ?? "", en: clean.descriptionEn ?? "" },
					iconUrl: clean.iconUrl || null,
					imageUrl: clean.imageUrl || null,
					sortOrder: clean.sortOrder ?? 0,
					isActive: clean.isActive ?? true,
				})
				.returning({ id: categories.id });
			await logAudit(
				session,
				{
					action: "category.create",
					entityType: "category",
					entityId: rows[0].id,
					summary: `Criou a categoria ${quoted(name.pt)}.`,
					metadata: { slug: clean.slug },
				},
				tx
			);
			return rows;
		});
		revalidateCategories();
		return { ok: true, id: created.id };
	} catch (error) {
		if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
		return actionFailure("createCategory", error, "Não foi possível criar a categoria.");
	}
}

export async function updateCategory(id: string, input: CategoryUpdateInput): Promise<ActionResult> {
	try {
		const session = await assertPermission("courses.manage");
		if (!isUuid(id)) throw new ActionError("Categoria inválida.");
		const clean = cleanInput(input);

		await db.transaction(async (tx) => {
			const [current] = await tx.select().from(categories).where(eq(categories.id, id)).for("update").limit(1);
			if (!current) throw new ActionError("Categoria não encontrada.");

			// As cinco áreas do catálogo são reconhecidas pelo slug (filtro por área e capas
			// gráficas do site): mudar-lho deixava os programas dessa área sem área.
			if (clean.slug !== undefined && clean.slug !== current.slug && isAreaSlug(current.slug)) {
				throw new ActionError(
					"Esta categoria é uma das áreas do catálogo do site: o identificador não pode ser alterado.",
					"slug"
				);
			}

			// Só entram no UPDATE os campos que foram enviados.
			const values: Partial<typeof categories.$inferInsert> = {};
			if (clean.slug !== undefined) values.slug = clean.slug;
			if (clean.namePt !== undefined || clean.nameEn !== undefined) {
				values.name = mergeLocalized(current.name, clean.namePt, clean.nameEn);
			}
			if (clean.descriptionPt !== undefined || clean.descriptionEn !== undefined) {
				values.description = mergeLocalized(current.description, clean.descriptionPt, clean.descriptionEn);
			}
			if (clean.iconUrl !== undefined) values.iconUrl = clean.iconUrl || null;
			if (clean.imageUrl !== undefined) values.imageUrl = clean.imageUrl || null;
			if (clean.sortOrder !== undefined) values.sortOrder = clean.sortOrder;
			if (clean.isActive !== undefined) values.isActive = clean.isActive;

			const fields = Object.keys(values);
			if (!fields.length) return;

			await tx.update(categories).set(values).where(eq(categories.id, id));
			await logAudit(
				session,
				{
					action: "category.update",
					entityType: "category",
					entityId: id,
					summary: `Editou a categoria ${quoted((values.name ?? current.name).pt)}.`,
					metadata: { fields },
				},
				tx
			);
		});
		revalidateCategories();
		return { ok: true };
	} catch (error) {
		if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
		return actionFailure("updateCategory", error, "Não foi possível actualizar a categoria.");
	}
}

export async function toggleCategoryActive(id: string, isActive: boolean): Promise<ActionResult> {
	try {
		const session = await assertPermission("courses.manage");
		if (!isUuid(id)) throw new ActionError("Categoria inválida.");
		const active = isActive === true;

		const [updated] = await db
			.update(categories)
			.set({ isActive: active })
			.where(eq(categories.id, id))
			.returning({ name: categories.name });
		if (!updated) throw new ActionError("Categoria não encontrada.");

		await logAudit(session, {
			action: "category.status",
			entityType: "category",
			entityId: id,
			summary: `${active ? "Activou" : "Desactivou"} a categoria ${quoted(updated.name.pt)}.`,
			metadata: { isActive: active },
		});
		revalidateCategories();
		return { ok: true };
	} catch (error) {
		return actionFailure("toggleCategoryActive", error, "Não foi possível alterar o estado.");
	}
}

// Elimina uma categoria só quando isso não mexe em mais nada: sem programas ligados
// (a base de dados apagaria as ligações em silêncio) e fora das cinco áreas do catálogo.
export async function deleteCategory(id: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("courses.manage");
		if (!isUuid(id)) throw new ActionError("Categoria inválida.");

		await db.transaction(async (tx) => {
			const [current] = await tx
				.select({ name: categories.name, slug: categories.slug })
				.from(categories)
				.where(eq(categories.id, id))
				.for("update")
				.limit(1);
			if (!current) throw new ActionError("Categoria não encontrada.");

			if (isAreaSlug(current.slug)) {
				throw new ActionError(
					`Não é possível eliminar ${quoted(current.name.pt)}: é uma das áreas do catálogo do site. Desactive-a em vez de a eliminar.`
				);
			}
			const [linked] = await tx
				.select({ total: count() })
				.from(courseCategories)
				.where(eq(courseCategories.categoryId, id));
			if (linked.total > 0) {
				throw new ActionError(
					linked.total === 1
						? `Não é possível eliminar ${quoted(current.name.pt)}: tem 1 programa. Mude a área desse programa ou desactive a categoria.`
						: `Não é possível eliminar ${quoted(current.name.pt)}: tem ${linked.total} programas. Mude a área desses programas ou desactive a categoria.`
				);
			}

			await tx.delete(categories).where(eq(categories.id, id));
			await logAudit(
				session,
				{
					action: "category.delete",
					entityType: "category",
					entityId: id,
					summary: `Eliminou a categoria ${quoted(current.name.pt)}.`,
					metadata: { slug: current.slug },
				},
				tx
			);
		});
		revalidateCategories();
		return { ok: true };
	} catch (error) {
		return actionFailure("deleteCategory", error, "Não foi possível eliminar a categoria.");
	}
}
