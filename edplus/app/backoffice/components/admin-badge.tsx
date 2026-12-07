import type { ReactNode } from "react";

// Tons de estado: neutral, info, success, warning, danger.
// "default" (= info) e "muted" (= neutral) ficam para os ecrãs existentes.
export type AdminBadgeVariant = "default" | "muted" | "neutral" | "info" | "success" | "warning" | "danger";

export default function AdminBadge({
	children,
	variant = "default",
	dot = false,
	icon,
	title,
}: {
	children: ReactNode;
	variant?: AdminBadgeVariant;
	// Ponto de cor antes do texto.
	dot?: boolean;
	// Ícone Phosphor (classe "ph-...").
	icon?: string;
	title?: string;
}) {
	return (
		<span className={`admin-badge admin-badge-${variant}${dot ? " admin-badge-dot" : ""}`} title={title}>
			{icon ? <i className={`ph ${icon}`} aria-hidden /> : null}
			{children}
		</span>
	);
}
