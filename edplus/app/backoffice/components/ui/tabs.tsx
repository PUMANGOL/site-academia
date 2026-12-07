import Link from "next/link";
import { buildHref, type SearchParamsInput } from "./url";

export type TabItem = {
	value: string;
	label: string;
	// Contador ao lado do rótulo.
	count?: number;
	// Ícone Phosphor (classe "ph-...").
	icon?: string;
};

// Separadores guiados por um parâmetro de pesquisa: cada um é uma ligação,
// por isso funcionam sem JavaScript e o endereço pode ser partilhado.
export function Tabs({
	items,
	current,
	basePath,
	searchParams,
	param = "separador",
	defaultValue,
	reset = ["pagina"],
	label = "Secções",
	variant = "underline",
	className,
}: {
	items: readonly TabItem[];
	// Valor activo (já validado pela página).
	current: string;
	basePath: string;
	searchParams?: SearchParamsInput;
	param?: string;
	// O separador por omissão sai do endereço (fica limpo).
	defaultValue?: string;
	// Parâmetros a limpar ao mudar de separador.
	reset?: readonly string[];
	label?: string;
	// "underline" para secções de página; "segmented" para alternar vistas (Lista/Quadro).
	variant?: "underline" | "segmented";
	className?: string;
}) {
	const base = variant === "segmented" ? "bo-segmented" : "admin-tabs bo-tabs";
	const cleared = Object.fromEntries(reset.map((key) => [key, null]));

	return (
		<nav className={className ? `${base} ${className}` : base} aria-label={label}>
			{items.map((item) => {
				const active = item.value === current;
				const href = buildHref(basePath, searchParams, {
					...cleared,
					[param]: item.value === defaultValue ? null : item.value,
				});
				return (
					<Link
						key={item.value}
						href={href}
						className={variant === "segmented" ? (active ? "is-active" : undefined) : `admin-tab${active ? " is-active" : ""}`}
						aria-current={active ? "page" : undefined}
						scroll={false}
					>
						{item.icon ? <i className={`ph ${item.icon}`} aria-hidden /> : null}
						{item.label}
						{item.count !== undefined ? <span className="bo-tab-count">{item.count}</span> : null}
					</Link>
				);
			})}
		</nav>
	);
}
