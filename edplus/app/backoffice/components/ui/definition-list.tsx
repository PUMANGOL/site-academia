import type { CSSProperties, ReactNode } from "react";

export type DefinitionItem = {
	label: string;
	value: ReactNode;
};

// Pares rótulo/valor de um registo (dados de um pedido, de um contacto, de um programa).
export function DefinitionList({
	items,
	layout = "inline",
	columns = 1,
	emptyValue = "—",
	className,
}: {
	items: readonly DefinitionItem[];
	// "inline": rótulo à esquerda do valor. "stacked": rótulo por cima, em `columns` colunas.
	layout?: "inline" | "stacked";
	columns?: 1 | 2 | 3;
	// O que mostrar quando o valor está vazio.
	emptyValue?: ReactNode;
	className?: string;
}) {
	const isEmpty = (value: ReactNode) => value === null || value === undefined || value === "" || value === false;

	if (layout === "stacked") {
		return (
			<dl
				className={className ? `bo-dl is-stacked ${className}` : "bo-dl is-stacked"}
				style={{ "--bo-dl-cols": columns } as CSSProperties}
			>
				{items.map((item) => (
					<div key={item.label}>
						<dt>{item.label}</dt>
						<dd>{isEmpty(item.value) ? emptyValue : item.value}</dd>
					</div>
				))}
			</dl>
		);
	}

	return (
		<dl className={className ? `bo-dl ${className}` : "bo-dl"}>
			{items.flatMap((item) => [
				<dt key={`${item.label}-dt`}>{item.label}</dt>,
				<dd key={`${item.label}-dd`}>{isEmpty(item.value) ? emptyValue : item.value}</dd>,
			])}
		</dl>
	);
}
