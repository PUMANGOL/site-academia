import Link from "next/link";
import {
	Alert,
	BarList,
	DataTable,
	KpiCard,
	KpiGrid,
	Panel,
	Section,
	StatusBadge,
	formatNumber,
	type DataTableColumn,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import { BarsChart, DonutChart } from "@/app/backoffice/components/ui/charts";
import {
	getMediaTotals,
	getPagesState,
	getPostCategories,
	getPostKpis,
	getPostTrend,
	type PageStateRow,
} from "@/db/queries/backoffice";
import { formatDate, type Period } from "@/lib/backoffice-period";
import type { ReportDefinition } from "@/lib/reports";
import { ExportsSection } from "./exports-section";
import { axisLabel, count, deltaOf, formatBytes, inPeriodText, links, trendWhen } from "./helpers";
import { TableHead } from "./parts";

const PAGE_STATE_TONE: Record<PageStateRow["state"], StatusTone> = {
	published: "success",
	draft: "warning",
	default: "neutral",
};

// Nome curto de um tipo de ficheiro: "image/jpeg" -> "Imagem JPEG", "application/pdf" -> "PDF".
function mimeLabel(mime: string): string {
	const [group, sub = ""] = mime.split("/");
	const name = sub.replace(/^x-/, "").replace(/\+xml$/, "").toUpperCase();
	if (group === "image") return `Imagem ${name}`;
	if (group === "video") return `Vídeo ${name}`;
	if (mime === "application/pdf") return "PDF";
	return name || mime;
}

async function loadContent(period: Period, now: Date) {
	const [posts, trend, pages, media, categories] = await Promise.all([
		getPostKpis(period, now),
		getPostTrend(period, { now }),
		getPagesState(),
		getMediaTotals(),
		getPostCategories(),
	]);
	return { posts, trend, pages, media, categories };
}

// Separador "Conteúdos" (content.view): notícias publicadas, estado das páginas e ficheiros.
export async function ContentTab({
	period,
	now,
	canManage,
	exports,
	email,
}: {
	period: Period;
	now: Date;
	// Só quem edita conteúdos recebe a ligação ao editor de cada página.
	canManage: boolean;
	exports: readonly ReportDefinition[];
	email: string;
}) {
	let data: Awaited<ReturnType<typeof loadContent>>;
	try {
		data = await loadContent(period, now);
	} catch (error) {
		console.error("[relatorios] o separador de conteúdos não carregou", error);
		return (
			<Alert tone="danger" title="Não foi possível carregar a análise dos conteúdos.">
				Actualize a página dentro de momentos. Se o problema continuar, avise o administrador do sistema.
			</Alert>
		);
	}
	const { posts, trend, pages, media, categories } = data;
	const pendingPages = pages.filter((page) => page.hasPendingDraft).length;
	const defaultPages = pages.filter((page) => page.state === "default").length;

	const pageColumns: DataTableColumn<PageStateRow>[] = [
		{
			key: "pagina",
			header: "Página",
			main: true,
			cell: (row) => (
				<>
					{canManage ? (
						<Link href={links.page(row.slug)} className="bo-cell-title">
							{row.title}
						</Link>
					) : (
						<span className="bo-cell-title">{row.title}</span>
					)}
					<span className="bo-cell-sub">{row.path}</span>
				</>
			),
		},
		{
			key: "estado",
			header: "Estado",
			nowrap: true,
			cell: (row) => (
				<StatusBadge tone={PAGE_STATE_TONE[row.state]} dot>
					{row.stateLabel}
				</StatusBadge>
			),
		},
		{
			key: "blocos",
			header: "Blocos visíveis",
			numeric: true,
			cell: (row) => `${formatNumber(row.visibleBlocks)} de ${formatNumber(row.blocks)}`,
		},
		{
			key: "publicada",
			header: "Publicada em",
			nowrap: true,
			cell: (row) => (row.publishedAt ? formatDate(row.publishedAt) : <span className="bo-muted">Nunca</span>),
		},
		{
			key: "alterada",
			header: "Última alteração",
			nowrap: true,
			cell: (row) =>
				row.updatedAt ? (
					<>
						{formatDate(row.updatedAt)}
						{row.updatedBy ? <span className="bo-cell-sub">{row.updatedBy.name}</span> : null}
					</>
				) : (
					<span className="bo-muted">—</span>
				),
		},
		{ key: "versoes", header: "Versões guardadas", numeric: true, cell: (row) => formatNumber(row.versions) },
	];

	const mediaSlices = media.byType
		.map((row) => ({ label: mimeLabel(row.mimeType), value: row.files }))
		// Dois tipos podem dar o mesmo nome curto: juntam-se numa fatia.
		.reduce<{ label: string; value: number }[]>((list, slice) => {
			const same = list.find((item) => item.label === slice.label);
			if (same) same.value += slice.value;
			else list.push({ ...slice });
			return list;
		}, [])
		.sort((a, b) => b.value - a.value);

	return (
		<div className="bo-relatorios-tab">
			<KpiGrid columns={6} label="Indicadores dos conteúdos">
				<KpiCard
					label="Notícias publicadas no período"
					value={posts.publishedInPeriod.value}
					icon="ph-newspaper"
					delta={deltaOf(posts.publishedInPeriod, period)}
					sparkline={trend.points.map((point) => point.value)}
					href={links.postsInPeriod(period)}
					highlight
				/>
				<KpiCard
					label="Notícias no site"
					value={posts.published}
					icon="ph-globe"
					tone="teal"
					hint={posts.lastPublishedAt ? `Última publicada a ${formatDate(posts.lastPublishedAt)}` : "Ainda nenhuma publicada"}
					href={`${links.posts}?estado=published`}
				/>
				<KpiCard
					label="Rascunhos"
					value={posts.draft}
					icon="ph-note-pencil"
					tone="yellow"
					hint={
						posts.staleDrafts > 0
							? `${count(posts.staleDrafts, "parado", "parados")} há mais de 30 dias`
							: "Nenhum parado há mais de 30 dias"
					}
					href={links.postsDraft}
				/>
				<KpiCard
					label="Páginas por publicar"
					value={pendingPages}
					icon="ph-files"
					tone="yellow"
					hint={`Com alterações guardadas que o site ainda não mostra, em ${count(pages.length, "página", "páginas")}`}
					href={links.pages}
				/>
				<KpiCard
					label="Ficheiros"
					value={media.files}
					icon="ph-images"
					tone="blue"
					hint={media.files === 0 ? "Ainda não foram carregados ficheiros" : `${formatBytes(media.bytes)} no total`}
					href={links.media}
				/>
				<KpiCard
					label="Ficheiros sem texto alternativo"
					value={media.withoutAlt}
					icon="ph-eye-slash"
					tone="yellow"
					hint="A descrição que os leitores de ecrã lêem no lugar da imagem"
					href={links.media}
				/>
			</KpiGrid>

			<Section
				id="noticias"
				title="Notícias"
				description={`O ritmo de publicação ${inPeriodText(period)} e como as notícias se repartem pelas categorias.`}
			>
				<div className="bo-grid">
					<Panel
						className="bo-col-8 bo-relatorios-chart-panel"
						headingLevel={3}
						title="Notícias publicadas ao longo do tempo"
						description={`Número de notícias publicadas no site, ${trendWhen(period, trend.granularity)}.`}
					>
						<BarsChart
							title="Notícias publicadas"
							data={trend.points}
							series={[{ key: "value", label: "Notícias publicadas", color: 1 }]}
							height={260}
							xLabel={axisLabel(trend.granularity)}
							emptyLabel="Não foram publicadas notícias no período escolhido."
						/>
					</Panel>
					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Notícias por categoria"
						description="Todas as notícias, de qualquer estado e data, pela categoria."
						footer={
							<span>
								Publicadas sem imagem de capa: {formatNumber(posts.withoutCover)} · sem versão em inglês:{" "}
								{formatNumber(posts.withoutEnglish)}
							</span>
						}
					>
						<BarList
							title="Notícias por categoria"
							items={categories.map((row) => ({ label: row.value || "Sem categoria", value: row.total }))}
							emptyLabel="Ainda não há notícias."
						/>
					</Panel>
				</div>
			</Section>

			<Section
				id="paginas-ficheiros"
				title="Páginas e ficheiros"
				description="O estado de hoje das páginas editáveis do site e da biblioteca de ficheiros. Não depende do período."
			>
				<div className="bo-grid">
					<div>
						<DataTable
							caption="Estado das páginas editáveis do site"
							columns={pageColumns}
							rows={pages}
							rowKey={(row) => row.slug}
							stickyHeader={false}
							toolbar={
								<TableHead
									title="Estado das páginas"
									description={`Se o site mostra a versão publicada, se há um rascunho por publicar ou se ainda mostra o layout padrão${defaultPages > 0 ? ` (${formatNumber(defaultPages)} ainda no padrão)` : ""}.`}
								/>
							}
							emptyTitle="Sem páginas editáveis"
							emptyDescription="As páginas que o backoffice pode editar aparecem aqui."
						/>
					</div>
					<Panel
						className="bo-col-6"
						headingLevel={3}
						title="Ficheiros por tipo"
						description="A parte de cada tipo de ficheiro na biblioteca."
						footer={media.lastUploadAt ? <span>Último carregado a {formatDate(media.lastUploadAt)}</span> : null}
					>
						<DonutChart
							title="Ficheiros da biblioteca por tipo"
							data={mediaSlices}
							centerLabel="Ficheiros"
							emptyLabel="Ainda não foram carregados ficheiros."
						/>
					</Panel>
					<Panel
						className="bo-col-6"
						headingLevel={3}
						title="Quem carregou os ficheiros"
						description="Número de ficheiros carregados por cada pessoa, com o espaço que ocupam."
					>
						<BarList
							title="Ficheiros por pessoa que os carregou"
							items={[...media.byUploader]
								.sort((a, b) => b.files - a.files)
								.map((row) => ({
									label: row.name,
									value: row.files,
									hint: formatBytes(row.bytes),
								}))}
							emptyLabel="Ainda não foram carregados ficheiros."
						/>
					</Panel>
				</div>
			</Section>

			<ExportsSection id="exportar-conteudos" definitions={exports} options={{}} period={period} email={email} />
		</div>
	);
}
