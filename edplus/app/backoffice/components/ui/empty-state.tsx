import type { ReactNode } from "react";

// Estado vazio: o que falta, porquê e o que fazer a seguir.
export function EmptyState({
	icon = "ph-tray",
	title,
	description,
	action,
	compact = false,
	plain = false,
	className,
}: {
	// Ícone Phosphor (classe "ph-...").
	icon?: string;
	title: string;
	description?: ReactNode;
	// Botão ou ligação para sair do estado vazio.
	action?: ReactNode;
	compact?: boolean;
	// Sem moldura, para usar dentro de um painel ou de uma tabela.
	plain?: boolean;
	className?: string;
}) {
	const classes = ["bo-empty", compact ? "is-compact" : "", plain ? "is-plain" : "", className ?? ""].filter(Boolean).join(" ");

	return (
		<div className={classes}>
			<span className="bo-empty-icon" aria-hidden>
				<i className={`ph ${icon}`} />
			</span>
			<p className="bo-empty-title">{title}</p>
			{description ? <p className="bo-empty-description">{description}</p> : null}
			{action ? <div className="bo-empty-action">{action}</div> : null}
		</div>
	);
}
