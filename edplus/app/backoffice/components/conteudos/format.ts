// Formatação própria dos conteúdos: tamanhos de ficheiro e tipos de imagem.
// Sem importações de servidor: serve páginas e componentes de cliente.

const decimal = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 0 });

// Tamanho legível: "812 B", "284 KB", "1,2 MB". Múltiplos de 1024, como mostra o sistema de ficheiros.
export function formatBytes(bytes: number | null | undefined): string {
	if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "—";
	if (bytes < 1024) return `${integer.format(bytes)} B`;
	const kb = bytes / 1024;
	if (kb < 1024) return `${kb < 10 ? decimal.format(kb) : integer.format(kb)} KB`;
	const mb = kb / 1024;
	if (mb < 1024) return `${decimal.format(mb)} MB`;
	return `${decimal.format(mb / 1024)} GB`;
}

const mimeNames: Record<string, string> = {
	"image/jpeg": "JPEG",
	"image/png": "PNG",
	"image/webp": "WebP",
	"image/gif": "GIF",
	"image/avif": "AVIF",
};

// Nome curto do tipo de ficheiro ("image/jpeg" -> "JPEG").
export function mimeLabel(mimeType: string): string {
	return mimeNames[mimeType] ?? (mimeType.split("/").pop() || mimeType).toUpperCase();
}

export function isImageType(mimeType: string): boolean {
	return mimeType.startsWith("image/");
}

// Ícone Phosphor para ficheiros que não têm miniatura.
export function mimeIcon(mimeType: string): string {
	if (mimeType.startsWith("image/")) return "ph-image";
	if (mimeType === "application/pdf") return "ph-file-pdf";
	if (mimeType.startsWith("video/")) return "ph-file-video";
	return "ph-file";
}
