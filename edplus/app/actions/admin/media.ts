"use server";

import { unlink } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { media } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { isSafeFileName, mediaPath } from "@/lib/media";
import { ActionError, actionFailure, isUuid, quoted, type ActionResult } from "./shared";

// Elimina um ficheiro da biblioteca (registo e binário). Não verifica se o ficheiro
// ainda é usado numa página ou notícia: a interface deve pedir confirmação.
export async function deleteMedia(id: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("content.manage");
		if (!isUuid(id)) throw new ActionError("Ficheiro inválido.");

		const [deleted] = await db
			.delete(media)
			.where(eq(media.id, id))
			.returning({ fileName: media.fileName, originalName: media.originalName, size: media.size });
		if (!deleted) throw new ActionError("Ficheiro não encontrado.");

		// O registo já saiu: se o binário não puder ser apagado, fica só espaço ocupado em disco.
		if (isSafeFileName(deleted.fileName)) {
			try {
				await unlink(mediaPath(deleted.fileName));
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
					console.error("deleteMedia: não foi possível apagar o ficheiro do disco:", error);
				}
			}
		}

		await logAudit(session, {
			action: "media.delete",
			entityType: "media",
			entityId: id,
			summary: `Eliminou o ficheiro ${quoted(deleted.originalName)}.`,
			metadata: { fileName: deleted.fileName, size: deleted.size },
		});
		revalidatePath("/backoffice/ficheiros");
		return { ok: true };
	} catch (error) {
		return actionFailure("deleteMedia", error, "Não foi possível eliminar o ficheiro.");
	}
}
