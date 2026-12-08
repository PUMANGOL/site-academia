import Link from "next/link";
import { FlashProvider, FlashRegion } from "@/app/backoffice/components/inscricoes/flash";
import {
	CategoryActions,
	CategoryCreateButton,
	type CategoryData,
} from "@/app/backoffice/components/programas/categories";
import {
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Pagination,
	StatusBadge,
	formatNumber,
	type DataTableColumn,
} from "@/app/backoffice/components/ui";
import { getCategoriesWithCounts, getCourseKpis } from "@/db/queries/backoffice/courses";
import { requirePermission } from "@/lib/admin-auth";
import { isAreaSlug } from "@/lib/programme-meta";

export const dynamic = "force-dynamic";

export const metadata = { title: "Categorias" };

const BASE = "/backoffice/categorias";

export default async function CategoriesPage() {
	await requirePermission("courses.manage");
	const [rows, kpis] = await Promise.all([getCategoriesWithCounts(), getCourseKpis()]);

	const categories: CategoryData[] = rows.map((row) => ({
		id: row.id,
		slug: row.slug,
		namePt: row.name.pt,
		nameEn: row.name.en,
		descriptionPt: row.description.pt,
		descriptionEn: row.description.en,
		iconUrl: row.iconUrl ?? "",
		imageUrl: row.imageUrl ?? "",
		sortOrder: row.sortOrder,
		isActive: row.isActive,
		courses: row.courses,
		published: row.published,
		isArea: isAreaSlug(row.slug),
	}));

	const active = categories.filter((category) => category.isActive).length;
	const inactive = categories.length - active;
	const empty = categories.filter((category) => category.courses === 0).length;
	const areas = categories.filter((category) => category.isArea).length;
	const nextSortOrder = categories.reduce((highest, category) => Math.max(highest, category.sortOrder), 0) + 1;

	const columns: DataTableColumn<CategoryData>[] = [
		{
			key: "ordem",
			header: "Ordem",
			numeric: true,
			width: "5rem",
			cell: (row) => formatNumber(row.sortOrder),
		},
		{
			key: "categoria",
			header: "Categoria",
			main: true,
			cell: (row) => (
				<>
					<span className="bo-cell-title">{row.namePt}</span>
					<span className="bo-cell-sub">
						{row.nameEn && row.nameEn !== row.namePt ? row.nameEn : "Sem nome em inglês"}
					</span>
				</>
			),
		},
		{
			key: "slug",
			header: "Identificador",
			cell: (row) => (
				<>
					<code className="bo-code">{row.slug}</code>
					{row.isArea ? <span className="bo-cell-sub">Área do catálogo do site</span> : null}
				</>
			),
		},
		{
			key: "programas",
			header: "Programas",
			cell: (row) =>
				row.courses === 0 ? (
					<span className="bo-muted">Sem programas</span>
				) : (
					<>
						<Link href={`/backoffice/cursos?area=${row.slug}`} className="bo-cell-title bo-num">
							{formatNumber(row.published)} {row.published === 1 ? "publicado" : "publicados"}
						</Link>
						<span className="bo-cell-sub bo-num">
							de {formatNumber(row.courses)} {row.courses === 1 ? "programa" : "programas"} no total
						</span>
					</>
				),
		},
		{
			key: "estado",
			header: "Estado",
			nowrap: true,
			cell: (row) => (
				<StatusBadge tone={row.isActive ? "success" : "neutral"} dot>
					{row.isActive ? "Activa" : "Inactiva"}
				</StatusBadge>
			),
		},
		{
			key: "accoes",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (row) => <CategoryActions category={row} />,
		},
	];

	// O FlashProvider abrange o cabeçalho ("Nova categoria") e as linhas: as confirmações de
	// criar, editar, activar e eliminar aparecem na faixa por cima da tabela.
	return (
		<FlashProvider>
			<div>
				<PageHeader
					title="Categorias"
					description="As áreas em que os programas se arrumam no catálogo e nos filtros."
					actions={<CategoryCreateButton nextSortOrder={nextSortOrder} />}
				/>

				<div className="bo-stack">
					<KpiGrid columns={4} label="Indicadores das categorias">
						<KpiCard
							label="Categorias activas"
							value={active}
							icon="ph-tag"
							hint={
								inactive === 0
									? "Todas podem ser escolhidas nos programas"
									: `${formatNumber(inactive)} ${inactive === 1 ? "inactiva" : "inactivas"}`
							}
							highlight
						/>
						<KpiCard
							label="Áreas do catálogo do site"
							value={areas}
							icon="ph-squares-four"
							tone="green"
							hint="Categorias que o site usa no filtro por área e nas capas dos programas"
						/>
						<KpiCard
							label="Categorias sem programas"
							value={empty}
							icon="ph-tray"
							tone="yellow"
							hint={empty === 0 ? "Todas têm pelo menos um programa" : "Sem nenhum programa ligado"}
						/>
						<KpiCard
							label="Programas sem categoria"
							value={kpis.withoutCategory}
							icon="ph-warning"
							tone="orange"
							hint={
								kpis.withoutCategory === 0
									? "Todos os programas publicados têm área"
									: "Publicados que não aparecem em nenhuma área do catálogo"
							}
						/>
					</KpiGrid>

					<div>
						<FlashRegion />
						<DataTable
							caption="Categorias de programas"
							columns={columns}
							rows={categories}
							rowKey={(row) => row.id}
							stickyHeader={false}
							footer={
								<Pagination
									page={1}
									pageSize={Math.max(1, categories.length)}
									total={categories.length}
									basePath={BASE}
									itemLabel={["categoria", "categorias"]}
								/>
							}
							empty={
								<EmptyState
									plain
									icon="ph-tag"
									title="Ainda não há categorias"
									description="Crie a primeira categoria para arrumar os programas por área."
								/>
							}
						/>
					</div>
				</div>
			</div>
		</FlashProvider>
	);
}
