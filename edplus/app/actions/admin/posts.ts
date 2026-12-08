"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { posts } from "@/db/schema";
import type { ContentStatus, RichTextDoc } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { isValidRichText, SLUG_PATTERN } from "@/lib/content";
import {
	ActionError,
	actionFailure,
	fail,
	isRecord,
	isUniqueViolation,
	isUuid,
	quoted,
	type ActionResult,
} from "./shared";

export type PostFormInput = {
	slug: string;
	titlePt: string;
	titleEn: string;
	excerptPt: string;
	excerptEn: string;
	categoryPt: string;
	categoryEn: string;
	bodyPt: RichTextDoc | null;
	bodyEn: RichTextDoc | null;
	coverImageUrl: string;
	status: ContentStatus;
	isFeatured?: boolean;
};

const STATUSES: ContentStatus[] = ["draft", "published", "archived"];

const statusLabels: Record<ContentStatus, string> = {
	draft: "Rascunho",
	published: "Publicada",
	archived: "Arquivada",
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

// Valida os dados do formulário e devolve os valores prontos a gravar.
function parseInput(input: unknown) {
	if (!isRecord(input)) throw new ActionError("Dados inválidos.");

	const slug = text(input.slug);
	if (!SLUG_PATTERN.test(slug) || slug.length > 180) {
		throw new ActionError("O endereço só pode ter letras minúsculas, números e hífens.", "slug");
	}
	const titlePt = text(input.titlePt);
	if (!titlePt) throw new ActionError("Indique o título em português.", "titlePt");
	const status = input.status as ContentStatus;
	if (!STATUSES.includes(status)) throw new ActionError("Estado inválido.", "status");
	const bodyPt = (input.bodyPt ?? null) as RichTextDoc | null;
	const bodyEn = (input.bodyEn ?? null) as RichTextDoc | null;
	if (!isValidRichText(bodyPt) || !isValidRichText(bodyEn)) {
		throw new ActionError("O conteúdo do artigo é inválido ou demasiado grande.", "body");
	}

	return {
		slug,
		title: { pt: titlePt, en: text(input.titleEn) },
		excerpt: { pt: text(input.excerptPt), en: text(input.excerptEn) },
		category: { pt: text(input.categoryPt), en: text(input.categoryEn) },
		body: { pt: bodyPt, en: bodyEn },
		coverImageUrl: text(input.coverImageUrl) || null,
		status,
		isFeatured: input.isFeatured === true,
	};
}

// A data de publicação é a da primeira vez que a notícia é publicada e não muda nas edições.
function publishedAtFor(status: ContentStatus, existing?: Date | null) {
	return existing ?? (status === "published" ? new Date() : null);
}

function revalidatePosts() {
	revalidatePath("/backoffice/noticias");
	revalidatePath("/noticias", "layout");
	revalidatePath("/");
}

const DUPLICATE_SLUG = "Já existe uma notícia com este endereço.";

export async function createPost(input: PostFormInput): Promise<ActionResult<{ id: string }>> {
	try {
		const session = await assertPermission("content.manage");
		const values = parseInput(input);

		const created = await db.transaction(async (tx) => {
			const [row] = await tx
				.insert(posts)
				.values({ ...values, publishedAt: publishedAtFor(values.status), authorId: session.user.id })
				.returning({ id: posts.id });
			await logAudit(
				session,
				{
					action: "post.create",
					entityType: "post",
					entityId: row.id,
					summary: `Criou a notícia ${quoted(values.title.pt)} (${statusLabels[values.status].toLowerCase()}).`,
					metadata: { slug: values.slug, status: values.status },
				},
				tx
			);
			return row;
		});
		revalidatePosts();
		return { ok: true, id: created.id };
	} catch (error) {
		if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
		return actionFailure("createPost", error, "Não foi possível criar a notícia.");
	}
}

export async function updatePost(id: string, input: PostFormInput): Promise<ActionResult> {
	try {
		const session = await assertPermission("content.manage");
		if (!isUuid(id)) throw new ActionError("Notícia inválida.");
		const values = parseInput(input);

		await db.transaction(async (tx) => {
			const [existing] = await tx
				.select({ status: posts.status, publishedAt: posts.publishedAt })
				.from(posts)
				.where(eq(posts.id, id))
				.for("update")
				.limit(1);
			if (!existing) throw new ActionError("Notícia não encontrada.");

			await tx
				.update(posts)
				.set({ ...values, publishedAt: publishedAtFor(values.status, existing.publishedAt) })
				.where(eq(posts.id, id));
			await logAudit(
				session,
				{
					action: "post.update",
					entityType: "post",
					entityId: id,
					summary:
						existing.status === values.status
							? `Editou a notícia ${quoted(values.title.pt)}.`
							: `Editou a notícia ${quoted(values.title.pt)} e passou-a de ${quoted(statusLabels[existing.status])} para ${quoted(statusLabels[values.status])}.`,
					metadata: { slug: values.slug, statusFrom: existing.status, statusTo: values.status },
				},
				tx
			);
		});
		revalidatePosts();
		return { ok: true };
	} catch (error) {
		if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
		return actionFailure("updatePost", error, "Não foi possível actualizar a notícia.");
	}
}

export async function updatePostStatus(id: string, status: ContentStatus): Promise<ActionResult> {
	try {
		const session = await assertPermission("content.manage");
		if (!isUuid(id)) throw new ActionError("Notícia inválida.");
		if (!STATUSES.includes(status)) throw new ActionError("Estado inválido.", "status");

		await db.transaction(async (tx) => {
			const [existing] = await tx
				.select({ title: posts.title, status: posts.status, publishedAt: posts.publishedAt })
				.from(posts)
				.where(eq(posts.id, id))
				.for("update")
				.limit(1);
			if (!existing) throw new ActionError("Notícia não encontrada.");
			if (existing.status === status) return;

			await tx
				.update(posts)
				.set({ status, publishedAt: publishedAtFor(status, existing.publishedAt) })
				.where(eq(posts.id, id));
			await logAudit(
				session,
				{
					action: "post.status",
					entityType: "post",
					entityId: id,
					summary: `Passou a notícia ${quoted(existing.title.pt)} de ${quoted(statusLabels[existing.status])} para ${quoted(statusLabels[status])}.`,
					metadata: { from: existing.status, to: status },
				},
				tx
			);
		});
		revalidatePosts();
		return { ok: true };
	} catch (error) {
		return actionFailure("updatePostStatus", error, "Não foi possível alterar o estado.");
	}
}

export async function deletePost(id: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("content.manage");
		if (!isUuid(id)) throw new ActionError("Notícia inválida.");

		const [deleted] = await db
			.delete(posts)
			.where(eq(posts.id, id))
			.returning({ title: posts.title, slug: posts.slug });
		if (!deleted) throw new ActionError("Notícia não encontrada.");

		await logAudit(session, {
			action: "post.delete",
			entityType: "post",
			entityId: id,
			summary: `Eliminou a notícia ${quoted(deleted.title.pt)}.`,
			metadata: { slug: deleted.slug },
		});
		revalidatePosts();
		return { ok: true };
	} catch (error) {
		return actionFailure("deletePost", error, "Não foi possível eliminar a notícia.");
	}
}
