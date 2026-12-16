// Um endereço de imagem que next/image aceita sem lançar excepção: um caminho
// local sem "?", "#" nem espaços, ou um endereço https. Os campos de imagem do
// construtor de páginas e as capas vindas da base de dados chegam como texto
// livre (na pré-visualização, a meio de serem escritos): passam sempre por aqui.
export function safeImageSrc(value: unknown): { src: string; external: boolean } | null {
	if (typeof value !== "string") return null;
	const src = value.trim();
	if (src.length < 2 || src.length > 1000) return null;
	if (/^https:\/\/[^\s"'<>]+$/i.test(src)) return { src, external: true };
	if (/^\/(?!\/)[^\s?#"'<>]*$/.test(src)) return { src, external: false };
	return null;
}
