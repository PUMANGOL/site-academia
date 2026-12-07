"use server";

import { desc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { pageVersions, pages, user } from "@/db/schema";
import type { PageBlock } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { editablePages, isEditablePage, sanitizeBlocks, type EditablePageSlug } from "@/lib/page-blocks";
import { ActionError, actionFailure, isUuid, quoted } from "./shared";

// Permissões: guardar, publicar e descartar exigem content.manage; consultar o histórico
// de versões exige content.view. A verificação vem sempre antes da validação dos dados.

const MAX_VERSIONS = 30;

type Result = { ok: true; publishedAt?: string } | { ok: false; error: string };

function assertEditable(slug: unknown): asserts slug is EditablePageSlug {
	if (typeof slug !== "string" || !isEditablePage(slug)) throw new ActionError("Página desconhecida.");
}

// Blocos validados; as mensagens do sanitizeBlocks são escritas para o utilizador.
function clean(blocks: unknown): PageBlock[] {
	try {
		return sanitizeBlocks(blocks);
	} catch (error) {
		throw new ActionError(error instanceof Error ? error.message : "Blocos inválidos.");
	}
}

export async function savePageDraft(slug: string, blocks: unknown): Promise<Result> {
	try {
		const session = await assertPermission("content.manage");
		assertEditable(slug);
		const cleaned = clean(blocks);
		await db
			.insert(pages)
			.values({
				slug,
				title: editablePages[slug].title,
				draftBlocks: cleaned,
				updatedBy: session.user.id,
			})
			.onConflictDoUpdate({
				target: pages.slug,
				set: { draftBlocks: cleaned, updatedBy: session.user.id },
			});
		revalidatePath("/backoffice/paginas");
		return { ok: true };
	} catch (error) {
		return actionFailure("savePageDraft", error, "Não foi possível guardar o rascunho.");
	}
}

export async function publishPage(slug: string, blocks: unknown): Promise<Result> {
	try {
		const session = await assertPermission("content.manage");
		assertEditable(slug);
		const cleaned = clean(blocks);
		const definition = editablePages[slug];
		const publishedAt = new Date();
		const values = {
			draftBlocks: cleaned,
			publishedBlocks: cleaned,
			publishedAt,
			updatedBy: session.user.id,
		};
		await db.transaction(async (tx) => {
			const [page] = await tx
				.insert(pages)
				.values({ slug, title: definition.title, ...values })
				.onConflictDoUpdate({ target: pages.slug, set: values })
				.returning({ id: pages.id });

			await tx
				.insert(pageVersions)
				.values({ pageId: page.id, blocks: cleaned, createdBy: session.user.id });

			// Guarda só as últimas MAX_VERSIONS publicações.
			const old = await tx
				.select({ id: pageVersions.id })
				.from(pageVersions)
				.where(eq(pageVersions.pageId, page.id))
				.orderBy(desc(pageVersions.createdAt))
				.offset(MAX_VERSIONS);
			if (old.length) {
				await tx.delete(pageVersions).where(inArray(pageVersions.id, old.map((row) => row.id)));
			}

			await logAudit(
				session,
				{
					action: "page.publish",
					entityType: "page",
					entityId: slug,
					summary: `Publicou a página ${quoted(definition.title)}.`,
					metadata: { path: definition.path, blocks: cleaned.length },
				},
				tx
			);
		});
		revalidatePath("/backoffice/paginas");
		revalidatePath(definition.path);
		return { ok: true, publishedAt: publishedAt.toISOString() };
	} catch (error) {
		return actionFailure("publishPage", error, "Não foi possível publicar a página.");
	}
}

export type PageVersionSummary = {
	id: string;
	createdAt: string;
	author: string | null;
	blockCount: number;
};

export async function listPageVersions(
	slug: string
): Promise<{ ok: true; versions: PageVersionSummary[] } | { ok: false; error: string }> {
	try {
		await assertPermission("content.view");
		assertEditable(slug);
		const rows = await db
			.select({
				id: pageVersions.id,
				createdAt: pageVersions.createdAt,
				author: user.name,
				blockCount: sql<number>`jsonb_array_length(${pageVersions.blocks})`,
			})
			.from(pageVersions)
			.innerJoin(pages, eq(pages.id, pageVersions.pageId))
			.leftJoin(user, eq(user.id, pageVersions.createdBy))
			.where(eq(pages.slug, slug))
			.orderBy(desc(pageVersions.createdAt))
			.limit(MAX_VERSIONS);
		return {
			ok: true,
			versions: rows.map((row) => ({
				...row,
				blockCount: Number(row.blockCount),
				createdAt: row.createdAt.toISOString(),
			})),
		};
	} catch (error) {
		return actionFailure("listPageVersions", error, "Não foi possível carregar o histórico.");
	}
}

export async function getPageVersionBlocks(
	versionId: string
): Promise<{ ok: true; blocks: PageBlock[] } | { ok: false; error: string }> {
	try {
		await assertPermission("content.view");
		if (!isUuid(versionId)) throw new ActionError("Versão inválida.");
		const [row] = await db
			.select({ blocks: pageVersions.blocks })
			.from(pageVersions)
			.where(eq(pageVersions.id, versionId))
			.limit(1);
		if (!row) throw new ActionError("Versão não encontrada.");
		return { ok: true, blocks: row.blocks };
	} catch (error) {
		return actionFailure("getPageVersionBlocks", error, "Não foi possível carregar a versão.");
	}
}

// Volta o rascunho à versão publicada (ou ao layout padrão, se nunca foi publicada).
export async function discardPageDraft(
	slug: string
): Promise<{ ok: true; blocks: PageBlock[] } | { ok: false; error: string }> {
	try {
		const session = await assertPermission("content.manage");
		assertEditable(slug);
		const definition = editablePages[slug];
		const [page] = await db
			.select({ publishedBlocks: pages.publishedBlocks })
			.from(pages)
			.where(eq(pages.slug, slug))
			.limit(1);
		const blocks = page?.publishedBlocks ?? definition.defaultBlocks;
		if (page) {
			await db
				.update(pages)
				.set({ draftBlocks: blocks, updatedBy: session.user.id })
				.where(eq(pages.slug, slug));
			await logAudit(session, {
				action: "page.discard",
				entityType: "page",
				entityId: slug,
				summary: `Descartou o rascunho da página ${quoted(definition.title)}.`,
			});
		}
		revalidatePath("/backoffice/paginas");
		return { ok: true, blocks };
	} catch (error) {
		return actionFailure("discardPageDraft", error, "Não foi possível descartar as alterações.");
	}
}
