import type { ReactNode } from "react";

// Os cinco tons de estado do backoffice. A cor nunca vai sozinha: leva sempre texto.
export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

export function StatusBadge({
	tone = "neutral",
	children,
	dot = false,
	icon,
	outline = false,
	title,
	className,
}: {
	tone?: StatusTone;
	children: ReactNode;
	// Ponto de cor antes do texto.
	dot?: boolean;
	// Ícone Phosphor (classe "ph-...").
	icon?: string;
	outline?: boolean;
	title?: string;
	className?: string;
}) {
	const classes = [
		"admin-badge",
		`admin-badge-${tone}`,
		dot ? "admin-badge-dot" : "",
		outline ? "admin-badge-outline" : "",
		className ?? "",
	]
		.filter(Boolean)
		.join(" ");

	return (
		<span className={classes} title={title}>
			{icon ? <i className={`ph ${icon}`} aria-hidden /> : null}
			{children}
		</span>
	);
}
