"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { instructorProfiles, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { ROLE_LABELS, toUserRole } from "@/lib/permissions";
import { isUserRole, type UserRole } from "@/lib/roles";
import { ActionError, actionFailure, isRecord, isUuid, quoted, type ActionResult } from "./shared";

const USE_PROMOTE =
	"Para dar o perfil Formador a esta conta use «Promover a formador», que cria também o perfil público do formador.";

function revalidateUsers() {
	revalidatePath("/backoffice/utilizadores");
	revalidatePath("/backoffice/perfis");
}

function assertUserId(userId: unknown): asserts userId is string {
	if (typeof userId !== "string" || !userId || userId.length > 80) {
		throw new ActionError("Utilizador inválido.");
	}
}

// Código de erro devolvido pelo better-auth (APIError), quando existe.
function authErrorCode(error: unknown) {
	const body = (error as { body?: { code?: unknown } } | undefined)?.body;
	return typeof body?.code === "string" ? body.code : null;
}

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

export type CreateUserInput = {
	name: string;
	email: string;
	role: UserRole;
	// Palavra-passe temporária: o utilizador deve alterá-la em "Perfil" depois de entrar.
	password: string;
};

// Cria uma conta já com o perfil de acesso, através do plugin de administração do
// better-auth (que guarda a palavra-passe cifrada). Não inicia sessão com a conta nova.
export async function createUser(input: CreateUserInput): Promise<ActionResult<{ id: string }>> {
	try {
		const session = await assertPermission("users.manage");
		if (!isRecord(input)) throw new ActionError("Dados inválidos.");

		const name = typeof input.name === "string" ? input.name.trim() : "";
		const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
		const password = typeof input.password === "string" ? input.password : "";
		const role = input.role;

		if (name.length < 2 || name.length > 120) throw new ActionError("Indique o nome (2 a 120 caracteres).", "name");
		if (email.length > 320 || !z.email().safeParse(email).success) {
			throw new ActionError("Indique um e-mail válido.", "email");
		}
		if (!isUserRole(role)) throw new ActionError("Perfil inválido.", "role");
		if (role === "instructor") {
			throw new ActionError(
				"Crie a conta com outro perfil (por exemplo, Estudante) e use depois «Promover a formador», que cria também o perfil público do formador.",
				"role"
			);
		}
		if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
			throw new ActionError(`A palavra-passe deve ter entre ${PASSWORD_MIN} e ${PASSWORD_MAX} caracteres.`, "password");
		}

		const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
		if (existing) throw new ActionError("Já existe uma conta com este e-mail.", "email");

		let createdId: string;
		try {
			const created = await auth.api.createUser({
				body: { name, email, password, role },
				headers: await headers(),
			});
			createdId = created.user.id;
		} catch (error) {
			if (authErrorCode(error) === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
				throw new ActionError("Já existe uma conta com este e-mail.", "email");
			}
			throw error;
		}

		// A palavra-passe nunca entra no registo de actividade.
		await logAudit(session, {
			action: "user.create",
			entityType: "user",
			entityId: createdId,
			summary: `Criou a conta de ${name} (${email}) com o perfil ${ROLE_LABELS[role]}.`,
			metadata: { email, role },
		});
		revalidateUsers();
		return { ok: true, id: createdId };
	} catch (error) {
		return actionFailure("createUser", error, "Não foi possível criar o utilizador.");
	}
}

// Conta de administrador que consegue entrar (não bloqueada, ou com o bloqueio já expirado).
const activeAdmin = and(
	eq(user.role, "admin"),
	sql`(${user.banned} is not true or (${user.banExpires} is not null and ${user.banExpires} <= now()))`
);

export async function updateUserRole(userId: string, role: UserRole): Promise<ActionResult> {
	try {
		const session = await assertPermission("users.manage");
		assertUserId(userId);
		if (!isUserRole(role)) throw new ActionError("Perfil inválido.");
		if (userId === session.user.id) throw new ActionError("Não pode alterar o seu próprio perfil.");

		await db.transaction(async (tx) => {
			// Bloqueia as contas de administrador (sempre pela mesma ordem): duas alterações em
			// simultâneo não podem deixar o backoffice sem nenhum administrador.
			await tx.select({ id: user.id }).from(user).where(eq(user.role, "admin")).orderBy(user.id).for("update");

			const [target] = await tx
				.select({ id: user.id, name: user.name, role: user.role })
				.from(user)
				.where(eq(user.id, userId))
				.for("update")
				.limit(1);
			if (!target) throw new ActionError("Utilizador não encontrado.");
			if (target.role === role) return;

			if (target.role === "admin") {
				const others = await tx
					.select({ id: user.id })
					.from(user)
					.where(and(activeAdmin, ne(user.id, userId)))
					.limit(1);
				if (!others.length) {
					throw new ActionError(
						"Tem de existir pelo menos um administrador activo. Dê primeiro o perfil Administrador a outra conta."
					);
				}
			}

			if (role === "instructor") {
				const [profile] = await tx
					.select({ id: instructorProfiles.id })
					.from(instructorProfiles)
					.where(eq(instructorProfiles.userId, userId))
					.limit(1);
				if (!profile) throw new ActionError(USE_PROMOTE);
			}

			await tx.update(user).set({ role }).where(eq(user.id, userId));
			await logAudit(
				session,
				{
					action: "user.role",
					entityType: "user",
					entityId: userId,
					summary: `Alterou o perfil de ${target.name} de ${ROLE_LABELS[toUserRole(target.role)]} para ${ROLE_LABELS[role]}.`,
					metadata: { from: target.role, to: role },
				},
				tx
			);
		});
		revalidateUsers();
		return { ok: true };
	} catch (error) {
		return actionFailure("updateUserRole", error, "Não foi possível alterar o perfil.");
	}
}

export async function banUser(userId: string, reason?: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("users.manage");
		assertUserId(userId);
		if (userId === session.user.id) throw new ActionError("Não pode bloquear a sua própria conta.");
		const banReason = typeof reason === "string" ? reason.trim().slice(0, 500) : "";

		const [target] = await db
			.select({ name: user.name, email: user.email })
			.from(user)
			.where(eq(user.id, userId))
			.limit(1);
		if (!target) throw new ActionError("Utilizador não encontrado.");

		// O plugin bloqueia a conta e termina as sessões que ela tiver abertas.
		await auth.api.banUser({
			body: { userId, banReason: banReason || undefined },
			headers: await headers(),
		});

		await logAudit(session, {
			action: "user.ban",
			entityType: "user",
			entityId: userId,
			summary: `Bloqueou a conta de ${target.name} (${target.email}).`,
			metadata: banReason ? { reason: banReason } : {},
		});
		revalidateUsers();
		return { ok: true };
	} catch (error) {
		return actionFailure("banUser", error, "Não foi possível bloquear o utilizador.");
	}
}

export async function unbanUser(userId: string): Promise<ActionResult> {
	try {
		const session = await assertPermission("users.manage");
		assertUserId(userId);

		const [target] = await db
			.select({ name: user.name, email: user.email })
			.from(user)
			.where(eq(user.id, userId))
			.limit(1);
		if (!target) throw new ActionError("Utilizador não encontrado.");

		await auth.api.unbanUser({
			body: { userId },
			headers: await headers(),
		});

		await logAudit(session, {
			action: "user.unban",
			entityType: "user",
			entityId: userId,
			summary: `Desbloqueou a conta de ${target.name} (${target.email}).`,
		});
		revalidateUsers();
		return { ok: true };
	} catch (error) {
		return actionFailure("unbanUser", error, "Não foi possível desbloquear o utilizador.");
	}
}

// Liga (ou desliga, com userId = null) uma conta a um perfil de formador. É por esta
// ligação que o formador vê "os seus" programas e inscritos no backoffice.
// Cada conta só pode estar ligada a um formador. Uma conta com o perfil Estudante passa
// a Formador ao ser ligada; os outros perfis mantêm-se.
export async function linkInstructorUser(
	instructorId: string,
	userId: string | null
): Promise<ActionResult<{ warning?: string }>> {
	try {
		const session = await assertPermission("users.manage");
		if (!isUuid(instructorId)) throw new ActionError("Formador inválido.");
		if (userId !== null) assertUserId(userId);

		const warning = await db.transaction(async (tx) => {
			const [profile] = await tx
				.select({ id: instructorProfiles.id, name: instructorProfiles.name, userId: instructorProfiles.userId })
				.from(instructorProfiles)
				.where(eq(instructorProfiles.id, instructorId))
				.for("update")
				.limit(1);
			if (!profile) throw new ActionError("Formador não encontrado.");
			if (profile.userId === userId) return undefined;

			let message: string | undefined;

			// Conta que estava ligada: fica sem formador associado.
			if (profile.userId) {
				const [previous] = await tx
					.select({ name: user.name, role: user.role })
					.from(user)
					.where(eq(user.id, profile.userId))
					.limit(1);
				await tx.update(instructorProfiles).set({ userId: null }).where(eq(instructorProfiles.id, instructorId));
				await logAudit(
					session,
					{
						action: "instructor.unlink",
						entityType: "instructor",
						entityId: instructorId,
						summary: `Desligou a conta de ${previous?.name ?? "um utilizador"} do formador ${quoted(profile.name)}.`,
						metadata: { userId: profile.userId },
					},
					tx
				);
				if (previous?.role === "instructor") {
					message = `A conta de ${previous.name} mantém o perfil Formador, mas deixou de ter um formador associado: no backoffice não verá nenhum programa. Altere-lhe o perfil em Utilizadores, se for o caso.`;
				}
			}

			if (userId === null) return message;

			// Bloqueia a conta: duas ligações em simultâneo não a associam a dois formadores.
			const [target] = await tx
				.select({ id: user.id, name: user.name, role: user.role })
				.from(user)
				.where(eq(user.id, userId))
				.for("update")
				.limit(1);
			if (!target) throw new ActionError("Utilizador não encontrado.");

			const [taken] = await tx
				.select({ name: instructorProfiles.name })
				.from(instructorProfiles)
				.where(and(eq(instructorProfiles.userId, userId), ne(instructorProfiles.id, instructorId)))
				.limit(1);
			if (taken) {
				throw new ActionError(`A conta de ${target.name} já está ligada ao formador ${quoted(taken.name)}.`);
			}

			await tx.update(instructorProfiles).set({ userId }).where(eq(instructorProfiles.id, instructorId));
			await logAudit(
				session,
				{
					action: "instructor.link",
					entityType: "instructor",
					entityId: instructorId,
					summary: `Ligou a conta de ${target.name} ao formador ${quoted(profile.name)}.`,
					metadata: { userId, previousUserId: profile.userId },
				},
				tx
			);

			// Um estudante ligado a um formador passa a entrar no backoffice como Formador.
			if (toUserRole(target.role) === "student") {
				await tx.update(user).set({ role: "instructor" }).where(eq(user.id, userId));
				await logAudit(
					session,
					{
						action: "user.role",
						entityType: "user",
						entityId: userId,
						summary: `Alterou o perfil de ${target.name} de ${ROLE_LABELS.student} para ${ROLE_LABELS.instructor}, ao ligá-lo ao formador ${quoted(profile.name)}.`,
						metadata: { from: target.role, to: "instructor", instructorId },
					},
					tx
				);
			}
			return message;
		});
		revalidateUsers();
		revalidatePath("/backoffice/instrutores");
		return warning ? { ok: true, warning } : { ok: true };
	} catch (error) {
		return actionFailure("linkInstructorUser", error, "Não foi possível alterar a conta associada ao formador.");
	}
}
