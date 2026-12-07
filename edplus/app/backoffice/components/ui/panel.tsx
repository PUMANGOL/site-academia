import type { ReactNode } from "react";

// Cartão com cabeçalho, corpo e rodapé opcionais: a moldura de gráficos, listas e formulários.
export function Panel({
	title,
	description,
	actions,
	footer,
	children,
	flush = false,
	headingLevel = 2,
	id,
	className,
}: {
	title?: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
	footer?: ReactNode;
	children: ReactNode;
	// Sem margem interior (para tabelas e listas que vão de lado a lado).
	flush?: boolean;
	headingLevel?: 2 | 3 | 4;
	id?: string;
	className?: string;
}) {
	const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
	const hasHead = Boolean(title || description || actions);

	return (
		<section id={id} className={className ? `bo-panel ${className}` : "bo-panel"}>
			{hasHead ? (
				<div className="bo-panel-head">
					<div className="bo-panel-heading">
						{title ? <Heading className="bo-panel-title">{title}</Heading> : null}
						{description ? <p className="bo-panel-description">{description}</p> : null}
					</div>
					{actions ? <div className="bo-panel-actions">{actions}</div> : null}
				</div>
			) : null}
			<div className={flush ? "bo-panel-body is-flush" : "bo-panel-body"}>{children}</div>
			{footer ? <div className="bo-panel-foot">{footer}</div> : null}
		</section>
	);
}
