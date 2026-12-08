import { safeLocalPath } from "@/lib/safe-redirect";

// Destino depois do login. O parâmetro ?redirect= vem do endereço, por isso só se aceita
// um caminho dentro do backoffice: nada de outros sítios ("https://…", "//…") nem de outras
// áreas do site. A regra comum aos dois logins está em lib/safe-redirect.ts.

export const DEFAULT_REDIRECT = "/backoffice";

export function safeBackofficeRedirect(value: unknown): string {
	const path = safeLocalPath(value, DEFAULT_REDIRECT);
	// Tem de ser exactamente /backoffice ou continuar com "/", "?" ou "#".
	if (!/^\/backoffice(?:[/?#]|$)/.test(path)) return DEFAULT_REDIRECT;
	// Voltar ao próprio login não serve de nada.
	if (/^\/backoffice\/login(?:[/?#]|$)/.test(path)) return DEFAULT_REDIRECT;
	return path;
}
