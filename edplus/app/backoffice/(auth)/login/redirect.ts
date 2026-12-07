// Destino depois do login. O parâmetro ?redirect= vem do endereço, por isso só se aceita
// um caminho dentro do backoffice: nada de outros sítios ("https://…", "//…") nem de outras
// áreas do site.

export const DEFAULT_REDIRECT = "/backoffice";

export function safeBackofficeRedirect(value: unknown): string {
	if (typeof value !== "string") return DEFAULT_REDIRECT;
	// Tem de ser exactamente /backoffice ou continuar com "/", "?" ou "#".
	if (!/^\/backoffice(?:[/?#]|$)/.test(value)) return DEFAULT_REDIRECT;
	// Barras invertidas e caracteres de controlo podem ser lidos pelo browser como outro destino.
	if (/[\\\u0000-\u001f\u007f]/.test(value) || value.includes("//")) return DEFAULT_REDIRECT;
	// Voltar ao próprio login não serve de nada.
	if (/^\/backoffice\/login(?:[/?#]|$)/.test(value)) return DEFAULT_REDIRECT;
	return value;
}
