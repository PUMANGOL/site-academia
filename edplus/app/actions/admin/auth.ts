"use server";

import { getCurrentSession } from "@/lib/admin-auth";
import { hasBackofficeAccess } from "@/lib/permissions";
import type { UserRole } from "@/lib/roles";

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
