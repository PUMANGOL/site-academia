import Link from "next/link";
import { redirect } from "next/navigation";
import { FeedbackProvider } from "@/app/backoffice/components/conteudos/feedback";
import PostRowActions from "@/app/backoffice/components/conteudos/post-row-actions";
import {
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Panel,
	PeriodFilter,
	StatusBadge,
	TableToolbar,
	buildHref,
	formatNumber,
	paramValue,
	parsePage,
	parseSort,
	type DataTableColumn,
	type KpiDelta,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import { TrendChart } from "@/app/backoffice/components/ui/charts";
import {
	getPostCategories,
	getPostKpis,
	getPostTrend,
	isContentStatus,
	listPosts,
	type Metric,
	type PostAttention,
	type PostListRow,
	type PostSortKey,
} from "@/db/queries/backoffice";
import type { ContentStatus } from "@/db/schema";
import { requirePermission } from "@/lib/admin-auth";
import { formatAge, formatDate, formatDateTime, parsePeriod, type Granularity } from "@/lib/backoffice-period";
import { can } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Notícias" };

const BASE = "/backoffice/noticias";
const PAGE_SIZE = 12;

const statusTones: Record<ContentStatus, StatusTone> = {
	published: "success",
	draft: "warning",
	archived: "neutral",
};

const statusIcons: Record<ContentStatus, string> = {
	published: "ph-check-circle",
	draft: "ph-pencil-simple-line",
	archived: "ph-archive",
};

// Valores de ?rever= (notícias que pedem atenção) e o filtro da camada de consultas.
const attentionParams: Record<string, { filter: PostAttention; label: string; short: string; detail: string }> = {
	"sem-capa": {
		filter: "withoutCover",
		label: "Publicadas sem imagem de capa",
		short: "Sem imagem de capa",
		detail: "Notícias publicadas",
	},
	"sem-ingles": {
		filter: "withoutEnglish",
		label: "Publicadas sem título em inglês",
		short: "Sem título em inglês",
		detail: "Notícias publicadas",
	},
	parados: {
		filter: "staleDraft",
		label: "Rascunhos parados há mais de 30 dias",
		short: "Rascunhos parados",
		detail: "Sem alterações há mais de 30 dias",
	},
};

const granularityNames: Record<Granularity, string> = { day: "dia", week: "semana", month: "mês" };

// Variação face ao período anterior: em % quando há base de comparação, em número quando a base era zero.
function deltaOf(metric: Metric): KpiDelta | null {
	if (metric.changePct !== null) return { value: metric.changePct };
	if (metric.change !== null && metric.change !== 0) return { value: metric.change, unit: "abs" };
	return null;
}

export default async function AdminPostsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("content.view");
	const canManage = can(session.user.role, "content.manage");
	const params = await searchParams;
	const period = parsePeriod(params);

	const search = paramValue(params, "q");
	const statusParam = paramValue(params, "estado");
	const status = isContentStatus(statusParam) ? statusParam : null;
	const category = paramValue(params, "categoria");
	const inPeriodOnly = paramValue(params, "publicacao") === "periodo";
	const attention = attentionParams[paramValue(params, "rever")] ?? null;
	const sort = parseSort<PostSortKey>(params, ["title", "category", "status", "published", "updated"], {
		key: "updated",
		direction: "desc",
	});
	// Com poucos dias o gráfico vai dia a dia; nos 30 dias agrupa por semana, para a linha se ler.
	const granularity: Granularity =
		period.granularity === "day" && (period.days ?? 0) > 14 ? "week" : period.granularity;

	const [kpis, trend, categories, list] = await Promise.all([
		getPostKpis(period),
		getPostTrend(period, { granularity }),
		getPostCategories(),
		listPosts(
			{
				search,
				status,
				category: category || null,
				period: inPeriodOnly ? period : null,
				attention: attention?.filter ?? null,
			},
			{ by: sort.key, direction: sort.direction },
			{ page: parsePage(params), pageSize: PAGE_SIZE }
		),
	]);

	// Depois de eliminar a última linha de uma página, volta à última página que existe.
	if (list.rows.length === 0 && list.total > 0 && list.page > list.pageCount) {
		redirect(buildHref(BASE, params, { pagina: list.pageCount > 1 ? list.pageCount : null }));
	}

	// Ligações dos indicadores: aplicam o filtro e limpam os que o contrariam.
	const filterHref = (overrides: Record<string, string | null>) =>
		`${buildHref(BASE, params, {
			q: null,
			estado: null,
			categoria: null,
			publicacao: null,
			rever: null,
			pagina: null,
			...overrides,
		})}#lista`;

	const hasFilters = Boolean(search || status || category || inPeriodOnly || attention);
	const inPeriod = kpis.publishedInPeriod;
	const trendTotal = trend.points.reduce((sum, point) => sum + point.value, 0);
	const attentionItems = [
		{ key: "sem-capa", count: kpis.withoutCover, icon: "ph-image-broken" },
		{ key: "sem-ingles", count: kpis.withoutEnglish, icon: "ph-translate" },
		{ key: "parados", count: kpis.staleDrafts, icon: "ph-hourglass-medium" },
	];

	const columns: DataTableColumn<PostListRow>[] = [
		{
			key: "title",
			header: "Notícia",
			sortKey: "title",
			main: true,
			cell: (post) => {
				const publicPath = `/noticias/${post.slug}`;
				return (
					<div className="bo-cell-media">
						<span className="bo-conteudos-thumb" aria-hidden>
							{post.coverImageUrl ? (
								// eslint-disable-next-line @next/next/no-img-element -- capas de origem variável (ficheiros enviados ou endereços externos)
								<img src={post.coverImageUrl} alt="" loading="lazy" />
							) : (
								<i className="ph ph-image" />
							)}
						</span>
						<div>
							{canManage ? (
								<Link href={`${BASE}/${post.id}`} className="bo-cell-title">
									{post.title || "(sem título)"}
								</Link>
							) : post.status === "published" ? (
								<Link href={publicPath} target="_blank" rel="noopener noreferrer" className="bo-cell-title">
									{post.title || "(sem título)"}
								</Link>
							) : (
								<span className="bo-cell-title">{post.title || "(sem título)"}</span>
							)}
							<span className="bo-cell-sub">
								<span className="bo-conteudos-post-path">{publicPath}</span>
								{post.isFeatured ? (
									<span className="bo-conteudos-flag">
										<i className="ph ph-star" aria-hidden />
										Em destaque
									</span>
								) : null}
							</span>
						</div>
					</div>
				);
			},
		},
		{
			key: "category",
			header: "Categoria",
			sortKey: "category",
			cell: (post) => post.category || <span className="bo-muted">—</span>,
		},
		{
			key: "author",
			header: "Autor",
			nowrap: true,
			cell: (post) => post.author?.name ?? <span className="bo-muted">—</span>,
		},
		{
			key: "status",
			header: "Estado",
			sortKey: "status",
			cell: (post) => (
				<StatusBadge tone={statusTones[post.status]} icon={statusIcons[post.status]}>
					{post.statusLabel}
				</StatusBadge>
			),
		},
		{
			key: "published",
			header: "Publicação",
			sortKey: "published",
			nowrap: true,
			cell: (post) =>
				post.publishedAt ? (
					<time dateTime={post.publishedAt} title={formatDateTime(post.publishedAt)}>
						{formatDate(post.publishedAt)}
					</time>
				) : (
					<span className="bo-muted">—</span>
				),
		},
		{
			key: "updated",
			header: "Última alteração",
			sortKey: "updated",
			nowrap: true,
			cell: (post) => (
				<time dateTime={post.updatedAt} title={formatDateTime(post.updatedAt)}>
					{formatAge(post.updatedAt)}
				</time>
			),
		},
		{
			key: "actions",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (post) =>
				canManage ? (
					<PostRowActions post={{ id: post.id, slug: post.slug, title: post.title, status: post.status }} />
				) : post.status === "published" ? (
					<Link
						href={`/noticias/${post.slug}`}
						target="_blank"
						rel="noopener noreferrer"
						className="admin-btn admin-btn-ghost admin-btn-sm"
					>
						<i className="ph ph-arrow-square-out" aria-hidden />
						Ver no site
					</Link>
				) : null,
		},
	];

	return (
		<FeedbackProvider>
			<div className="bo-conteudos-page">
				<PageHeader
					title="Notícias"
					description="Os artigos da página Conhecimento do site: o que está publicado, o que está em rascunho e o que falta rever."
					actions={
						canManage ? (
							<Link href={`${BASE}/novo`} className="admin-btn admin-btn-secondary">
								<i className="ph ph-plus" aria-hidden />
								Nova notícia
							</Link>
						) : null
					}
				/>

				<div className="bo-stack">
					<PeriodFilter period={period} basePath={BASE} searchParams={params} />

					<KpiGrid columns={4} label="Indicadores das notícias">
						<KpiCard
							label="Publicadas"
							value={kpis.published}
							icon="ph-newspaper"
							tone="green"
							href={filterHref({ estado: "published" })}
							hint={
								kpis.lastPublishedAt
									? `A mais recente saiu a ${formatDate(kpis.lastPublishedAt)}`
									: "Ainda não há notícias no site"
							}
							highlight
						/>
						<KpiCard
							label="Publicadas no período"
							value={inPeriod.value}
							icon="ph-calendar-check"
							href={filterHref({ estado: "published", publicacao: "periodo" })}
							delta={deltaOf(inPeriod)}
							hint={
								period.previous
									? inPeriod.changePct === null && (inPeriod.change ?? 0) === 0
										? `Tantas como nos ${period.previousLabel ?? "dias anteriores"}`
										: undefined
									: "Desde a primeira notícia"
							}
							sparkline={trend.points.map((point) => point.value)}
						/>
						<KpiCard
							label="Rascunhos"
							value={kpis.draft}
							icon="ph-pencil-simple-line"
							tone="yellow"
							href={filterHref({ estado: "draft" })}
							hint={
								kpis.staleDrafts > 0
									? `${formatNumber(kpis.staleDrafts)} sem alterações há mais de 30 dias`
									: kpis.draft > 0
										? "Todos alterados nos últimos 30 dias"
										: "Nada por acabar"
							}
						/>
						<KpiCard
							label="Em destaque"
							value={kpis.featured}
							icon="ph-star"
							tone="teal"
							hint="Publicadas e marcadas para aparecer primeiro"
						/>
					</KpiGrid>

					<div className="bo-grid">
						<Panel
							className="bo-col-8"
							title={`Notícias publicadas por ${granularityNames[trend.granularity]}`}
							description={`${period.label}, pela data de publicação.`}
						>
							<TrendChart
								title={`Notícias publicadas por ${granularityNames[trend.granularity]}, ${period.label.toLowerCase()}`}
								data={trend.points}
								series={[{ key: "value", label: "Notícias publicadas", color: 1 }]}
								variant="area"
								height={220}
								xLabel={trend.granularity === "month" ? "Mês" : trend.granularity === "week" ? "Semana" : "Dia"}
								summary={
									trendTotal > 0
										? `${formatNumber(trendTotal)} ${trendTotal === 1 ? "notícia publicada" : "notícias publicadas"} neste período.`
										: undefined
								}
								emptyLabel="Nenhuma notícia publicada neste período. Escolha um período maior ou publique um rascunho."
							/>
						</Panel>

						<Panel
							className="bo-col-4"
							title="A rever"
							description="O que convém corrigir no que já está escrito."
							flush
						>
							<ul className="bo-list">
								{attentionItems.map((item) => {
									const copy = attentionParams[item.key];
									return (
										<li key={item.key}>
											<span className={`bo-conteudos-list-icon${item.count > 0 ? " is-warning" : ""}`} aria-hidden>
												<i className={`ph ${item.count > 0 ? item.icon : "ph-check"}`} />
											</span>
											<div className="bo-list-main">
												{item.count > 0 ? (
													<Link href={filterHref({ rever: item.key })} className="bo-list-title">
														{copy.short}
													</Link>
												) : (
													<span className="bo-list-title">{copy.short}</span>
												)}
												<span className="bo-list-meta">{item.count > 0 ? copy.detail : "Nada a corrigir"}</span>
											</div>
											<span className="bo-list-aside bo-strong">{formatNumber(item.count)}</span>
										</li>
									);
								})}
							</ul>
						</Panel>
					</div>

					<div id="lista" className="bo-conteudos-anchor">
						<DataTable
							className="bo-conteudos-news"
							caption="Notícias"
							columns={columns}
							rows={list.rows}
							rowKey={(post) => post.id}
							sort={sort}
							basePath={BASE}
							searchParams={params}
							stickyHeader={false}
							pagination={{
								page: list.page,
								pageSize: list.pageSize,
								total: list.total,
								itemLabel: ["notícia", "notícias"],
							}}
							toolbar={
								<TableToolbar
									basePath={BASE}
									searchParams={params}
									label="Pesquisa e filtros das notícias"
									search={{ placeholder: "Título, endereço ou categoria" }}
									filters={[
										{
											name: "estado",
											label: "Estado",
											options: [
												{ value: "published", label: "Publicada" },
												{ value: "draft", label: "Rascunho" },
												{ value: "archived", label: "Arquivada" },
											],
										},
										{
											name: "categoria",
											label: "Categoria",
											allLabel: "Todas",
											options: categories.map((item) => ({
												value: item.value,
												label: `${item.value} (${formatNumber(item.total)})`,
											})),
										},
										{
											name: "publicacao",
											label: "Data de publicação",
											allLabel: "Qualquer data",
											options: [{ value: "periodo", label: `No período: ${period.label}` }],
										},
										{
											name: "rever",
											label: "A rever",
											allLabel: "Tudo",
											options: Object.entries(attentionParams).map(([value, item]) => ({
												value,
												label: item.label,
											})),
										},
									]}
								/>
							}
							empty={
								hasFilters ? (
									<EmptyState
										plain
										icon="ph-magnifying-glass"
										title="Nenhuma notícia com estes filtros"
										description="Experimente outras palavras, outro estado ou um período maior."
										action={
											<Link href={`${filterHref({})}`} className="admin-btn admin-btn-outline">
												Limpar filtros
											</Link>
										}
									/>
								) : (
									<EmptyState
										plain
										icon="ph-newspaper"
										title="Ainda não há notícias"
										description={
											canManage
												? "Escreva a primeira: fica em rascunho até a publicar."
												: "Quando a equipa de conteúdos escrever a primeira notícia, aparece aqui."
										}
										action={
											canManage ? (
												<Link href={`${BASE}/novo`} className="admin-btn admin-btn-secondary">
													<i className="ph ph-plus" aria-hidden />
													Nova notícia
												</Link>
											) : null
										}
									/>
								)
							}
						/>
					</div>
				</div>
			</div>
		</FeedbackProvider>
	);
}
