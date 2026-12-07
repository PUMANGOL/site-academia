import type { ReactNode } from "react";
import type { StatusTone } from "./status-badge";

export type TimelineItem = {
	id: string;
	// O que aconteceu, numa frase ("Estado alterado para Em tratamento").
	title: ReactNode;
	// Corpo opcional (o texto de uma nota).
	text?: ReactNode;
	// Quem e quando ("Ana Silva · 2 de Dezembro, 10:42").
	meta?: ReactNode;
	// Ícone Phosphor (classe "ph-...").
	icon?: string;
	tone?: StatusTone;
};

// Cronologia de um registo: eventos do mais recente para o mais antigo (ou vice-versa).
export function Timeline({
	items,
	label = "Cronologia",
	empty = "Ainda não há registos.",
	className,
}: {
	items: readonly TimelineItem[];
	label?: string;
	empty?: ReactNode;
	className?: string;
}) {
	if (items.length === 0) {
		return <p className="bo-muted">{empty}</p>;
	}

	return (
		<ol className={className ? `bo-timeline ${className}` : "bo-timeline"} aria-label={label}>
			{items.map((item) => (
				<li key={item.id} className={`bo-timeline-item${item.tone ? ` is-${item.tone}` : ""}`}>
					<span className="bo-timeline-marker" aria-hidden>
						<i className={`ph ${item.icon ?? "ph-circle"}`} />
					</span>
					<div className="bo-timeline-body">
						<p className="bo-timeline-title">{item.title}</p>
						{item.meta ? <p className="bo-timeline-meta">{item.meta}</p> : null}
						{item.text ? <div className="bo-timeline-text">{item.text}</div> : null}
					</div>
				</li>
			))}
		</ol>
	);
}
