"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { emailTemplateLabel } from "@/db/queries/backoffice/emails";
import { emailJobs } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { dispatchEmails } from "@/lib/mail/queue";
import { REPORT_ACCESS_REVOKED_MESSAGE, reportRequesterHasAccess } from "@/lib/mail/report-access";
import { ActionError, actionFailure, isUuid, quoted, type ActionResult } from "./shared";

// Volta a pôr na fila um e-mail que falhou todas as tentativas: o estado passa a
// "pendente", as tentativas voltam a zero e a mensagem é publicada de novo no RabbitMQ.
// Se o RabbitMQ não estiver disponível, o worker publica-a mais tarde (published_at
// fica vazio, como num e-mail acabado de criar).
export async function retryEmailJob(id: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("emails.manage");
		if (!isUuid(id)) throw new ActionError("E-mail inválido.");

		// Relatório em Excel: só volta à fila se quem o pediu ainda tiver acesso aos dados.
		const [current] = await db
			.select({ template: emailJobs.template, to: emailJobs.to, payload: emailJobs.payload })
			.from(emailJobs)
			.where(eq(emailJobs.id, id))
			.limit(1);
		if (current?.template === "admin_report" && !(await reportRequesterHasAccess(current.payload, current.to))) {
			throw new ActionError(REPORT_ACCESS_REVOKED_MESSAGE);
		}

		// A condição no estado garante que dois cliques não repetem o envio duas vezes.
		const [job] = await db
			.update(emailJobs)
			.set({ status: "pending", attempts: 0, publishedAt: null })
			.where(and(eq(emailJobs.id, id), eq(emailJobs.status, "failed")))
			.returning({
				id: emailJobs.id,
				priority: emailJobs.priority,
				template: emailJobs.template,
				to: emailJobs.to,
			});
		if (!job) {
			const [existing] = await db.select({ id: emailJobs.id }).from(emailJobs).where(eq(emailJobs.id, id)).limit(1);
			throw new ActionError(
				existing ? "Só é possível repetir o envio de e-mails que falharam." : "E-mail não encontrado."
			);
		}

		await logAudit(session, {
			action: "email.retry",
			entityType: "email",
			entityId: job.id,
			// O nome do modelo em português (a chave interna fica nos metadados).
			summary: `Repetiu o envio do e-mail ${quoted(emailTemplateLabel(job.template))} para ${job.to}.`,
			metadata: { template: job.template, to: job.to },
		});

		// Nunca lança: em caso de falha o worker volta a publicar.
		await dispatchEmails([{ id: job.id, priority: job.priority }]);

		revalidatePath("/backoffice/emails");
		return { ok: true };
	} catch (error) {
		return actionFailure("retryEmailJob", error, "Não foi possível repetir o envio do e-mail.");
	}
}
