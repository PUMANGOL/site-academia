"use server";

import { getBackofficeSession, getCurrentSession } from "@/lib/admin-auth";

export type BackofficeAccess =
	| { ok: true }
	// "no-access": sessão válida, mas o perfil (estudante) não entra no backoffice.
	| { ok: false; reason: "no-session" | "no-access" };

// Chamado pelo formulário de login depois de o better-auth aceitar as credenciais:
// qualquer perfil com acesso ao backoffice entra; os restantes são recusados.
export async function checkBackofficeAccess(): Promise<BackofficeAccess> {
	if (await getBackofficeSession()) return { ok: true };
	return { ok: false, reason: (await getCurrentSession()) ? "no-access" : "no-session" };
}
