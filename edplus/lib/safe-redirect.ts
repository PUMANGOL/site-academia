// Destino depois de entrar (parâmetro ?redirect= dos formulários de login). O valor vem do
// endereço, por isso qualquer pessoa o pode escolher e enviar numa ligação: aceita-se apenas
// um caminho deste site ("/aluno", "/cursos?area=gestao"), nunca outro endereço. Sem esta
// regra, uma ligação para o login verdadeiro levava quem acabou de entrar para um site
// imitado ("https://…", "//…") que pedia a palavra-passe uma segunda vez.
// Serve o login do site e o do backoffice (que acrescenta a exigência de /backoffice).

// Origem fictícia só para resolver o caminho: o que interessa é não sair dela.
const PROBE_ORIGIN = "http://academia.invalid";

export function safeLocalPath(value: unknown, fallback = "/"): string {
	if (typeof value !== "string") return fallback;
	// Uma só barra no início: "//outro.site" é lido pelo browser como outro domínio.
	if (!value.startsWith("/") || value.startsWith("//")) return fallback;
	// Barras invertidas ("/\outro.site") e caracteres de controlo (tabulação, mudança de linha)
	// podem ser convertidos ou ignorados pelo browser e transformar o caminho noutro destino.
	if (/[\\\u0000-\u001f\u007f]/.test(value) || value.includes("//")) return fallback;
	// Confirmação final com o mesmo leitor de endereços do browser: tem de ficar na mesma origem.
	try {
		if (new URL(value, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return fallback;
	} catch {
		return fallback;
	}
	return value;
}
