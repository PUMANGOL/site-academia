"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { courses, enrollments, user } from "@/db/schema";
import type { EnrollmentStatus } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { enrollmentStatusLabels } from "@/lib/reports";
import { ActionError, actionFailure, isUuid, quoted, type ActionResult } from "./shared";

const STATUSES: EnrollmentStatus[] = ["not_started", "in_progress", "completed"];

// Altera o estado de uma inscrição e mantém o progresso e a data de conclusão coerentes:
// - "Concluído": progresso 100 % e completed_at com a data da primeira conclusão;
// - "Em curso": progresso indicado (0 a 99) ou o que estava; completed_at limpo;
// - "Não iniciado": progresso 0; completed_at limpo.
// Exige enrolments.manage: um formador (enrolments.own) só consulta os seus inscritos.
export async function setEnrolmentStatus(
	id: string,
	status: EnrollmentStatus,
	progress?: number
): Promise<ActionResult<{ status: EnrollmentStatus; progress: number; completedAt: string | null }>> {
	try {
		const session = await assertPermission("enrolments.manage");
		if (!isUuid(id)) throw new ActionError("Inscrição inválida.");
		if (!STATUSES.includes(status)) throw new ActionError("Estado inválido.", "status");
		if (progress !== undefined && progress !== null) {
			if (typeof progress !== "number" || !Number.isInteger(progress) || progress < 0 || progress > 100) {
				throw new ActionError("Indique o progresso com um número inteiro entre 0 e 100.", "progress");
			}
		}
		const given = progress ?? undefined;

		const result = await db.transaction(async (tx) => {
			const [row] = await tx.select().from(enrollments).where(eq(enrollments.id, id)).for("update").limit(1);
			if (!row) throw new ActionError("Inscrição não encontrada.");

			let nextProgress: number;
			let completedAt: Date | null;
			if (status === "completed") {
				if (given !== undefined && given !== 100) {
					throw new ActionError("Uma inscrição concluída tem 100 % de progresso.", "progress");
				}
				nextProgress = 100;
				completedAt = row.completedAt ?? new Date();
			} else if (status === "in_progress") {
				if (given === 100) {
					throw new ActionError("Com 100 % de progresso, marque a inscrição como concluída.", "progress");
				}
				nextProgress = given ?? Math.min(row.progress, 99);
				completedAt = null;
			} else {
				if (given !== undefined && given !== 0) {
					throw new ActionError("Uma inscrição não iniciada tem 0 % de progresso.", "progress");
				}
				nextProgress = 0;
				completedAt = null;
			}

			const next = { status, progress: nextProgress, completedAt: completedAt?.toISOString() ?? null };
			if (row.status === status && row.progress === nextProgress) {
				return { ...next, completedAt: row.completedAt?.toISOString() ?? null, courseId: row.courseId };
			}

			await tx
				.update(enrollments)
				.set({ status, progress: nextProgress, completedAt })
				.where(eq(enrollments.id, id));

			const [learner] = await tx.select({ name: user.name }).from(user).where(eq(user.id, row.userId)).limit(1);
			const [course] = await tx
				.select({ title: courses.title })
				.from(courses)
				.where(eq(courses.id, row.courseId))
				.limit(1);
			const whose = `inscrição de ${learner?.name ?? "um formando"} em ${quoted(course?.title.pt ?? "um programa")}`;
			await logAudit(
				session,
				{
					action: "enrolment.status",
					entityType: "enrolment",
					entityId: id,
					summary:
						row.status === status
							? `Actualizou o progresso da ${whose} para ${nextProgress} %.`
							: `Alterou a ${whose} de ${quoted(enrollmentStatusLabels[row.status])} para ${quoted(enrollmentStatusLabels[status])}.`,
					metadata: {
						from: row.status,
						to: status,
						progressFrom: row.progress,
						progressTo: nextProgress,
						courseId: row.courseId,
						userId: row.userId,
					},
				},
				tx
			);
			return { ...next, courseId: row.courseId };
		});

		revalidatePath("/backoffice/inscricoes");
		revalidatePath("/backoffice/cursos", "layout");
		revalidatePath("/aluno", "layout");
		return { ok: true, status: result.status, progress: result.progress, completedAt: result.completedAt };
	} catch (error) {
		return actionFailure("setEnrolmentStatus", error, "Não foi possível alterar a inscrição.");
	}
}
