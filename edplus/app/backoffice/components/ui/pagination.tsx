import Link from "next/link";
import { formatNumber } from "./format";
import { buildHref, type SearchParamsInput } from "./url";

// Páginas a mostrar: primeira, última e vizinhas da actual, com "…" nos saltos.
function pageList(current: number, last: number): (number | "gap")[] {
	const wanted = new Set([1, 2, last - 1, last, current - 1, current, current + 1]);
	const pages = [...wanted].filter((page) => page >= 1 && page <= last).sort((a, b) => a - b);
	const result: (number | "gap")[] = [];
	pages.forEach((page, index) => {
		if (index > 0 && page - pages[index - 1] > 1) result.push("gap");
		result.push(page);
	});
	return result;
}

// Contagem de resultados sem paginação ("7 edições", "Sem edições"), para listas que mostram
// tudo de uma vez: o mesmo texto e a mesma região anunciada que a Pagination.
export function ResultCount({
	total,
	itemLabel = ["resultado", "resultados"],
	className,
}: {
	total: number;
	// Singular e plural do que se está a contar.
	itemLabel?: readonly [string, string];
	className?: string;
}) {
	return (
		<div className={className ? `bo-pagination ${className}` : "bo-pagination"}>
			<p className="bo-pagination-info" role="status">
				{total === 0 ? `Sem ${itemLabel[1]}` : `${formatNumber(total)} ${total === 1 ? itemLabel[0] : itemLabel[1]}`}
			</p>
		</div>
	);
}

// Paginação guiada por ?pagina= (ligações simples).
export function Pagination({
	page,
	pageSize,
	total,
	basePath,
	searchParams,
	param = "pagina",
	itemLabel = ["resultado", "resultados"],
	className,
}: {
	// Página actual, a começar em 1.
	page: number;
	pageSize: number;
	// Total de registos depois dos filtros.
	total: number;
	basePath: string;
	searchParams?: SearchParamsInput;
	param?: string;
	// Singular e plural do que se está a contar.
	itemLabel?: readonly [string, string];
	className?: string;
}) {
	const last = Math.max(1, Math.ceil(total / pageSize));
	const current = Math.min(Math.max(1, page), last);
	const first = total === 0 ? 0 : (current - 1) * pageSize + 1;
	const end = Math.min(total, current * pageSize);
	const href = (target: number) => buildHref(basePath, searchParams, { [param]: target === 1 ? null : target });

	return (
		<div className={className ? `bo-pagination ${className}` : "bo-pagination"}>
			<p className="bo-pagination-info" role="status">
				{total === 0
					? `Sem ${itemLabel[1]}`
					: last === 1
						? `${formatNumber(total)} ${total === 1 ? itemLabel[0] : itemLabel[1]}`
						: `${formatNumber(first)}–${formatNumber(end)} de ${formatNumber(total)} ${itemLabel[1]}`}
			</p>

			{last > 1 ? (
				<nav aria-label="Paginação">
					<ul className="bo-pagination-pages">
						<li>
							{current > 1 ? (
								<Link href={href(current - 1)} className="bo-page" rel="prev" aria-label="Página anterior">
									<i className="ph ph-caret-left" aria-hidden />
								</Link>
							) : (
								<span className="bo-page is-disabled" aria-hidden>
									<i className="ph ph-caret-left" />
								</span>
							)}
						</li>
						{pageList(current, last).map((item, index) =>
							item === "gap" ? (
								<li key={`gap-${index}`}>
									<span className="bo-page is-gap" aria-hidden>
										…
									</span>
								</li>
							) : (
								<li key={item}>
									{item === current ? (
										<span className="bo-page is-current" aria-current="page">
											<span className="sr-only">Página </span>
											{item}
										</span>
									) : (
										<Link
											href={href(item)}
											className={`bo-page${Math.abs(item - current) > 1 && item !== 1 && item !== last ? " is-far" : ""}`}
											aria-label={`Página ${item}`}
										>
											{item}
										</Link>
									)}
								</li>
							)
						)}
						<li>
							{current < last ? (
								<Link href={href(current + 1)} className="bo-page" rel="next" aria-label="Página seguinte">
									<i className="ph ph-caret-right" aria-hidden />
								</Link>
							) : (
								<span className="bo-page is-disabled" aria-hidden>
									<i className="ph ph-caret-right" />
								</span>
							)}
						</li>
					</ul>
				</nav>
			) : null}
		</div>
	);
}
