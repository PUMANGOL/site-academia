"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { assertPermission, getCurrentSession } from "@/lib/admin-auth";
import { auth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { hasBackofficeAccess, type Permission } from "@/lib/permissions";
import type { UserRole } from "@/lib/roles";
import { ActionError, actionFailure, isRecord, quoted, type ActionResult } from "./shared";

export type BackofficeAccess =
	// Sessão válida e perfil com acesso ao backoffice.
	| { ok: true; signedIn: true; role: UserRole }
	// Sessão válida, mas o perfil (Estudante) não entra no backoffice.
	| { ok: false; signedIn: true; role: UserRole }
	// Sem sessão (ou conta bloqueada).
	| { ok: false; signedIn: false; role: null };

// Usado pelo formulário de login do backoffice logo a seguir a iniciar sessão:
// distingue "sem sessão" de "com sessão mas sem acesso", para mostrar a mensagem certa
// e terminar a sessão de quem não pode entrar.
export async function checkBackofficeAccess(): Promise<BackofficeAccess> {
	const session = await getCurrentSession();
	if (!session) return { ok: false, signedIn: false, role: null };
	const role = session.user.role;
	return hasBackofficeAccess(role) ? { ok: true, signedIn: true, role } : { ok: false, signedIn: true, role };
}

// Nome antigo, mantido para o formulário actual: `ok` passa a ser verdadeiro para
// qualquer perfil com acesso ao backoffice, não só para administradores.
export async function checkAdminAccess(): Promise<BackofficeAccess> {
	return checkBackofficeAccess();
}

// ---------- O meu perfil (/backoffice/perfil) ----------

// Todos os perfis do backoffice têm "dashboard.view": é a permissão que identifica
// "qualquer pessoa da equipa" para as acções sobre a própria conta.
const OWN_ACCOUNT_PERMISSION: Permission = "dashboard.view";

const NAME_MIN = 2;
const NAME_MAX = 120;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

// Código de erro devolvido pelo better-auth (APIError), quando existe.
function authErrorCode(error: unknown) {
	const body = (error as { body?: { code?: unknown } } | undefined)?.body;
	return typeof body?.code === "string" ? body.code : null;
}

export type OwnProfileInput = { name: string };

// Altera o nome da própria conta (o e-mail não muda aqui: é o identificador de entrada).
export async function updateOwnProfile(input: OwnProfileInput): Promise<ActionResult<{ name: string }>> {
	try {
		const session = await assertPermission(OWN_ACCOUNT_PERMISSION);
		if (!isRecord(input)) throw new ActionError("Dados inválidos.");
		const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
		if (name.length < NAME_MIN || name.length > NAME_MAX) {
			throw new ActionError(`Indique o nome (${NAME_MIN} a ${NAME_MAX} caracteres).`, "name");
		}
		if (name === session.user.name) return { ok: true, name };

		await auth.api.updateUser({ body: { name }, headers: await headers() });
		await logAudit(session, {
			action: "user.update",
			entityType: "user",
			entityId: session.user.id,
			summary: `Alterou o nome da própria conta de ${quoted(session.user.name)} para ${quoted(name)}.`,
			metadata: { field: "name", from: session.user.name, to: name },
		});
		// O nome aparece no menu lateral, na barra de topo e nas listagens.
		revalidatePath("/backoffice", "layout");
		return { ok: true, name };
	} catch (error) {
		return actionFailure("updateOwnProfile", error, "Não foi possível guardar os seus dados.");
	}
}

export type OwnPasswordInput = {
	currentPassword: string;
	newPassword: string;
	// Termina as sessões abertas noutros dispositivos (a sessão actual continua).
	revokeOtherSessions?: boolean;
};

// Altera a palavra-passe da própria conta, confirmando a actual. A palavra-passe
// nunca entra no registo de actividade.
export async function changeOwnPassword(input: OwnPasswordInput): Promise<ActionResult> {
	try {
		const session = await assertPermission(OWN_ACCOUNT_PERMISSION);
		if (!isRecord(input)) throw new ActionError("Dados inválidos.");
		const currentPassword = typeof input.currentPassword === "string" ? input.currentPassword : "";
		const newPassword = typeof input.newPassword === "string" ? input.newPassword : "";
		const revokeOtherSessions = input.revokeOtherSessions === true;

		if (!currentPassword) throw new ActionError("Indique a palavra-passe actual.", "currentPassword");
		if (newPassword.length < PASSWORD_MIN || newPassword.length > PASSWORD_MAX) {
			throw new ActionError(
				`A nova palavra-passe deve ter entre ${PASSWORD_MIN} e ${PASSWORD_MAX} caracteres.`,
				"newPassword"
			);
		}
		if (newPassword === currentPassword) {
			throw new ActionError("A nova palavra-passe tem de ser diferente da actual.", "newPassword");
		}

		try {
			// Com revokeOtherSessions o better-auth cria uma sessão nova para este browser
			// (o cookie é gravado pelo plugin nextCookies) e apaga as restantes.
			await auth.api.changePassword({
				body: { currentPassword, newPassword, revokeOtherSessions },
				headers: await headers(),
			});
		} catch (error) {
			const code = authErrorCode(error);
			if (code === "INVALID_PASSWORD") {
				throw new ActionError("A palavra-passe actual não está correcta.", "currentPassword");
			}
			if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") {
				throw new ActionError(
					`A nova palavra-passe deve ter entre ${PASSWORD_MIN} e ${PASSWORD_MAX} caracteres.`,
					"newPassword"
				);
			}
			if (code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
				throw new ActionError("Esta conta não tem uma palavra-passe definida. Peça ajuda a um administrador.");
			}
			throw error;
		}

		await logAudit(session, {
			action: "user.password",
			entityType: "user",
			entityId: session.user.id,
			summary: revokeOtherSessions
				? "Alterou a palavra-passe da própria conta e terminou as sessões abertas noutros dispositivos."
				: "Alterou a palavra-passe da própria conta.",
			metadata: { revokeOtherSessions },
		});
		revalidatePath("/backoffice/perfil");
		return { ok: true };
	} catch (error) {
		return actionFailure("changeOwnPassword", error, "Não foi possível alterar a palavra-passe.");
	}
}
