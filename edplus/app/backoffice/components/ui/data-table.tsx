import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "./empty-state";
import { Pagination } from "./pagination";
import { SelectAllCheckbox, FormAutoSubmit } from "./table-client";
import { buildHref, hiddenParams, paramValue, toSearchParams, type SearchParamsInput, type SortState } from "./url";

export type DataTableColumn<T> = {
	key: string;
	header: ReactNode;
	cell: (row: T, index: number) => ReactNode;
	// Números: alinhados à direita, com algarismos tabulares.
	numeric?: boolean;
	align?: "start" | "center" | "end";
	// Valor de ?ordenar= quando a coluna é ordenável.
	sortKey?: string;
	// Coluna principal: parte linhas em vez de cortar (nomes e títulos compridos).
	main?: boolean;
	// Corta o texto com reticências numa só linha.
	clip?: boolean;
	nowrap?: boolean;
	// Coluna das acções da linha: estreita, à direita.
	actions?: boolean;
	width?: string;
	className?: string;
};

function cellClass<T>(column: DataTableColumn<T>): string | undefined {
	const classes = [
		column.numeric ? "bo-cell-num" : "",
		column.align === "end" && !column.numeric ? "text-end" : "",
		column.align === "center" ? "bo-cell-center" : "",
		column.main ? "bo-cell-main" : "",
		column.clip ? "bo-cell-clip" : "",
		column.nowrap ? "bo-cell-nowrap" : "",
		column.actions ? "bo-cell-actions" : "",
		column.className ?? "",
	].filter(Boolean);
	return classes.length ? classes.join(" ") : undefined;
}

// Cabeçalho ordenável: uma ligação que alterna ascendente/descendente em ?ordenar=&dir=.
export function SortLink({
	label,
	sortKey,
	sort,
	basePath,
	searchParams,
	sortParam = "ordenar",
	dirParam = "dir",
	defaultDirection = "asc",
}: {
	label: ReactNode;
	sortKey: string;
	sort?: SortState | null;
	basePath: string;
	searchParams?: SearchParamsInput;
	sortParam?: string;
	dirParam?: string;
	// Sentido do primeiro clique (datas e contagens costumam começar por "desc").
	defaultDirection?: "asc" | "desc";
}) {
	const active = sort?.key === sortKey;
	const next = active ? (sort.direction === "asc" ? "desc" : "asc") : defaultDirection;
	const icon = active ? (sort.direction === "asc" ? "ph-arrow-up" : "ph-arrow-down") : "ph-arrows-down-up";

	return (
		<Link
			href={buildHref(basePath, searchParams, { [sortParam]: sortKey, [dirParam]: next, pagina: null })}
			className={`bo-sort${active ? " is-active" : ""}`}
			scroll={false}
		>
			{label}
			<i className={`ph ${icon}`} aria-hidden />
			<span className="sr-only">
				{active
					? `, ordenado por ordem ${sort.direction === "asc" ? "ascendente" : "descendente"}; inverter`
					: ", ordenar"}
			</span>
		</Link>
	);
}

// Tabela de dados dentro de um cartão: barra de ferramentas, deslocamento horizontal com
// a primeira coluna fixa em ecrãs estreitos, cabeçalho fixo, estado vazio e paginação.
// Sem "use client": as funções `cell` podem ficar no servidor.
export function DataTable<T>({
	columns,
	rows,
	rowKey,
	caption,
	toolbar,
	bulkBar,
	footer,
	pagination,
	sort,
	basePath,
	searchParams,
	empty,
	emptyTitle = "Sem resultados",
	emptyDescription = "Nenhum registo corresponde aos filtros aplicados.",
	stickyHeader = true,
	compact = false,
	selectable,
	rowClassName,
	className,
	title,
	description,
	headingLevel = 2,
}: {
	columns: readonly DataTableColumn<T>[];
	rows: readonly T[];
	rowKey: (row: T, index: number) => string;
	// Descrição da tabela para leitores de ecrã.
	caption: string;
	// Normalmente um <TableToolbar>.
	toolbar?: ReactNode;
	// Faixa das acções em lote, por cima da tabela.
	bulkBar?: ReactNode;
	// Rodapé livre; com `pagination` o rodapé é a paginação.
	footer?: ReactNode;
	pagination?: { page: number; pageSize: number; total: number; itemLabel?: readonly [string, string] };
	sort?: SortState | null;
	// Necessários para as ligações de ordenação e de paginação.
	basePath?: string;
	searchParams?: SearchParamsInput;
	// Substitui o estado vazio por omissão.
	empty?: ReactNode;
	emptyTitle?: string;
	emptyDescription?: string;
	// Cabeçalho fixo com a tabela a deslocar-se dentro do cartão.
	stickyHeader?: boolean;
	// Tabela pequena: sem largura mínima nem coluna fixa no telemóvel.
	compact?: boolean;
	// Caixas de selecção por linha: `name` do campo, valor de cada linha e, se o formulário
	// das acções em lote estiver fora da tabela, o seu id em `form`.
	selectable?: { name?: string; value: (row: T) => string; label: (row: T) => string; form?: string };
	rowClassName?: (row: T) => string | undefined;
	className?: string;
	// Título visível do cartão (como o do Panel), por cima da barra de ferramentas.
	title?: ReactNode;
	description?: ReactNode;
	// Use 3 quando a tabela está dentro de uma Section (que já tem o h2).
	headingLevel?: 2 | 3 | 4;
}) {
	const path = basePath ?? "";
	const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
	const selectName = selectable?.name ?? "ids";
	const tableClass = ["admin-table", "bo-table", compact ? "bo-table-compact" : "", selectable ? "bo-table-selectable" : ""]
		.filter(Boolean)
		.join(" ");

	return (
		<div className={className ? `bo-table-card ${className}` : "bo-table-card"}>
			{title || description ? (
				<div className="bo-panel-head">
					<div className="bo-panel-heading">
						{title ? <Heading className="bo-panel-title">{title}</Heading> : null}
						{description ? <p className="bo-panel-description">{description}</p> : null}
					</div>
				</div>
			) : null}
			{toolbar}
			{bulkBar}
			{rows.length === 0 ? (
				(empty ?? <EmptyState icon="ph-magnifying-glass" title={emptyTitle} description={emptyDescription} plain />)
			) : (
				<div className={`bo-table-scroll${stickyHeader ? " is-sticky" : ""}`}>
					<table className={tableClass}>
						<caption className="sr-only">{caption}</caption>
						<thead>
							<tr>
								{selectable ? (
									<th scope="col" className="bo-cell-check">
										<SelectAllCheckbox name={selectName} />
									</th>
								) : null}
								{columns.map((column) => {
									const sorted = column.sortKey && sort?.key === column.sortKey ? sort.direction : null;
									return (
										<th
											key={column.key}
											scope="col"
											className={cellClass(column)}
											style={column.width ? { width: column.width } : undefined}
											aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
										>
											{column.sortKey && basePath ? (
												<SortLink
													label={column.header}
													sortKey={column.sortKey}
													sort={sort}
													basePath={path}
													searchParams={searchParams}
													defaultDirection={column.numeric ? "desc" : "asc"}
												/>
											) : (
												column.header
											)}
										</th>
									);
								})}
							</tr>
						</thead>
						<tbody>
							{rows.map((row, index) => (
								<tr key={rowKey(row, index)} className={rowClassName?.(row)}>
									{selectable ? (
										<td className="bo-cell-check">
											<input
												type="checkbox"
												name={selectName}
												value={selectable.value(row)}
												form={selectable.form}
												aria-label={`Seleccionar ${selectable.label(row)}`}
											/>
										</td>
									) : null}
									{columns.map((column) => (
										<td key={column.key} className={cellClass(column)}>
											{column.cell(row, index)}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
			{pagination && basePath ? (
				<div className="bo-table-footer">
					<Pagination {...pagination} basePath={path} searchParams={searchParams} />
				</div>
			) : footer ? (
				<div className="bo-table-footer">{footer}</div>
			) : null}
		</div>
	);
}

export type ToolbarFilter = {
	// Nome do parâmetro de pesquisa.
	name: string;
	label: string;
	options: readonly { value: string; label: string }[];
	// Texto da opção vazia; null retira-a.
	allLabel?: string | null;
};

// Barra de pesquisa e filtros de uma listagem: um <form method="get"> que mantém os outros
// parâmetros do endereço. Com JavaScript, os selects enviam o formulário ao mudar.
export function TableToolbar({
	basePath,
	searchParams,
	search,
	filters = [],
	children,
	actions,
	submitLabel = "Filtrar",
	reset = ["pagina"],
	label = "Pesquisa e filtros",
}: {
	basePath: string;
	searchParams?: SearchParamsInput;
	// Campo de pesquisa (parâmetro ?q= por omissão).
	search?: { name?: string; placeholder?: string; label?: string };
	filters?: readonly ToolbarFilter[];
	// Campos extra (datas, por exemplo): devem ter `name`.
	children?: ReactNode;
	// Botões à direita (exportar, criar).
	actions?: ReactNode;
	submitLabel?: string;
	reset?: readonly string[];
	label?: string;
}) {
	const searchName = search?.name ?? "q";
	const controlled = [...(search ? [searchName] : []), ...filters.map((filter) => filter.name)];
	const kept = hiddenParams(searchParams, [...controlled, ...reset]);
	const hasValues = controlled.some((name) => paramValue(searchParams, name) !== "");
	const clearHref = buildHref(basePath, searchParams, Object.fromEntries([...controlled, ...reset].map((name) => [name, null])));
	// Os campos não são controlados (defaultValue) e as ligações da página (chips, «Limpar»,
	// paginação, ordenação) navegam no cliente sem recriar o formulário: sem esta chave, um
	// select ficava com o valor antigo e o envio seguinte voltava a aplicar um filtro já retirado.
	// A chave muda com o endereço e o formulário é recriado com os valores actuais.
	const formKey = toSearchParams(searchParams).toString();

	return (
		<form key={formKey} method="get" action={basePath} className="bo-toolbar" role="search" aria-label={label}>
			<FormAutoSubmit />
			{kept.map(([name, value], index) => (
				<input key={`${name}-${index}`} type="hidden" name={name} value={value} />
			))}
			{search ? (
				<div className="admin-filter-field admin-filter-field-lg">
					<label className="admin-filter-label" htmlFor={`bo-search-${searchName}`}>
						{search.label ?? "Pesquisar"}
					</label>
					<div className="admin-filter-search">
						<i className="ph ph-magnifying-glass" aria-hidden />
						<input
							id={`bo-search-${searchName}`}
							type="search"
							name={searchName}
							defaultValue={paramValue(searchParams, searchName)}
							placeholder={search.placeholder ?? "Pesquisar…"}
							className="admin-input"
						/>
					</div>
				</div>
			) : null}
			{filters.map((filter) => (
				<div key={filter.name} className="admin-filter-field admin-filter-field-md">
					<label className="admin-filter-label" htmlFor={`bo-filter-${filter.name}`}>
						{filter.label}
					</label>
					<select
						id={`bo-filter-${filter.name}`}
						name={filter.name}
						defaultValue={paramValue(searchParams, filter.name)}
						className="admin-input form-select"
						data-auto-submit
					>
						{filter.allLabel === null ? null : <option value="">{filter.allLabel ?? "Todos"}</option>}
						{filter.options.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
				</div>
			))}
			{children}
			<div className="bo-cluster">
				<button type="submit" className="admin-btn admin-btn-outline">
					{submitLabel}
				</button>
				{hasValues ? (
					<Link href={clearHref} className="admin-btn admin-btn-ghost" scroll={false}>
						<i className="ph ph-x" aria-hidden />
						Limpar
					</Link>
				) : null}
			</div>
			{actions ? <div className="bo-toolbar-actions">{actions}</div> : null}
		</form>
	);
}
