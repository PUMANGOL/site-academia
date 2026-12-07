import Link from "next/link";
import { redirect } from "next/navigation";
import { FeedbackProvider } from "@/app/backoffice/components/conteudos/feedback";
import { formatBytes, mimeLabel } from "@/app/backoffice/components/conteudos/format";
import MediaLibrary from "@/app/backoffice/components/conteudos/media-library";
import MediaUploader from "@/app/backoffice/components/conteudos/media-uploader";
import {
	Alert,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Pagination,
	TableToolbar,
	buildHref,
	formatNumber,
	paramValue,
	parsePage,
} from "@/app/backoffice/components/ui";
import { getMediaTotals, listMedia, type MediaSortKey, type Sort } from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";
import { formatAge, formatDate, presetPeriod } from "@/lib/backoffice-period";
import { MEDIA_MAX_BYTES, MEDIA_TYPES } from "@/lib/media";
import { can } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Ficheiros" };

const BASE = "/backoffice/ficheiros";
const PAGE_SIZE = 24;

// Ordenações da grelha (?ordem=). Uma grelha não tem cabeçalhos de coluna, por isso a
// ordem escolhe-se numa lista; "recentes" é a de omissão e não vai para o endereço.
const orders: Record<string, { label: string; sort: Sort<MediaSortKey> }> = {
	recentes: { label: "Mais recentes", sort: { by: "created", direction: "desc" } },
	antigos: { label: "Mais antigos", sort: { by: "created", direction: "asc" } },
	nome: { label: "Nome (A a Z)", sort: { by: "name", direction: "asc" } },
	maiores: { label: "Maiores", sort: { by: "size", direction: "desc" } },
	menores: { label: "Mais pequenos", sort: { by: "size", direction: "asc" } },
};

// "JPG, PNG, WebP, GIF ou AVIF", a partir dos tipos que o servidor aceita.
function typesSentence(): string {
	const names = Object.values(MEDIA_TYPES).map((ext) => (ext === "webp" ? "WebP" : ext.toUpperCase()));
	return names.length > 1 ? `${names.slice(0, -1).join(", ")} ou ${names[names.length - 1]}` : (names[0] ?? "");
}

export default async function MediaLibraryPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("content.view");
	const canManage = can(session.user.role, "content.manage");
	const params = await searchParams;

	const search = paramValue(params, "q");
	const type = paramValue(params, "tipo");
	const uploader = paramValue(params, "por");
	const order = orders[paramValue(params, "ordem")] ?? orders.recentes;

	const [totals, list, recent] = await Promise.all([
		getMediaTotals(),
		listMedia(
			{ search, type: type || null, uploaderId: uploader || null },
			order.sort,
			{ page: parsePage(params), pageSize: PAGE_SIZE }
		),
		// Só a contagem dos últimos 30 dias, para o indicador.
		listMedia({ period: presetPeriod("30d") }, {}, { page: 1, pageSize: 1 }),
	]);

	// Depois de eliminar o último ficheiro de uma página, volta à última página que existe.
	if (list.rows.length === 0 && list.total > 0 && list.page > list.pageCount) {
		redirect(buildHref(BASE, params, { pagina: list.pageCount > 1 ? list.pageCount : null }));
	}

	const hasFilters = Boolean(search || type || uploader);
	const average = totals.files > 0 ? totals.bytes / totals.files : null;
	const typesLabel = typesSentence();

	return (
		<FeedbackProvider>
			<div className="bo-conteudos-page">
				<PageHeader
					title="Ficheiros"
					description="As imagens carregadas para o site. Copie o endereço de um ficheiro para o usar numa notícia, numa página, num programa ou no perfil de um formador."
				/>

				<div className="bo-stack">
					<KpiGrid columns={4} label="Totais da biblioteca de ficheiros">
						<KpiCard label="Ficheiros" value={totals.files} icon="ph-images" highlight />
						<KpiCard
							label="Espaço ocupado"
							value={formatBytes(totals.bytes)}
							icon="ph-hard-drives"
							tone="teal"
							hint={
								average !== null
									? `Em média ${formatBytes(average)} por ficheiro`
									: `Limite de ${formatBytes(MEDIA_MAX_BYTES)} por ficheiro`
							}
						/>
						<KpiCard
							label="Carregados nos últimos 30 dias"
							value={recent.total}
							icon="ph-upload-simple"
							tone="green"
						/>
						<KpiCard
							label="Último carregamento"
							value={totals.lastUploadAt ? formatDate(totals.lastUploadAt) : null}
							icon="ph-clock"
							tone="yellow"
							hint={totals.lastUploadAt ? formatAge(totals.lastUploadAt) : "Ainda não foi carregado nenhum ficheiro"}
						/>
					</KpiGrid>

					{canManage ? (
						<MediaUploader maxBytes={MEDIA_MAX_BYTES} types={Object.keys(MEDIA_TYPES)} typesLabel={typesLabel} />
					) : (
						<Alert tone="neutral" icon="ph-eye">
							O seu perfil consulta a biblioteca e copia endereços. Carregar e eliminar ficheiros cabe aos perfis
							Administrador e Editor de conteúdos.
						</Alert>
					)}

					<div className="bo-table-card" id="biblioteca">
						<TableToolbar
							basePath={BASE}
							searchParams={params}
							label="Pesquisa e filtros dos ficheiros"
							search={{ placeholder: "Nome do ficheiro" }}
							filters={[
								{
									name: "tipo",
									label: "Tipo",
									options: totals.byType.map((item) => ({
										value: item.mimeType,
										label: `${mimeLabel(item.mimeType)} (${formatNumber(item.files)})`,
									})),
								},
								{
									name: "por",
									label: "Carregado por",
									options: totals.byUploader
										.filter((item) => item.userId)
										.map((item) => ({
											value: item.userId as string,
											label: `${item.name} (${formatNumber(item.files)})`,
										})),
								},
								{
									name: "ordem",
									label: "Ordenar por",
									allLabel: orders.recentes.label,
									options: Object.entries(orders)
										.filter(([value]) => value !== "recentes")
										.map(([value, item]) => ({ value, label: item.label })),
								},
							]}
						/>

						{list.rows.length ? (
							<MediaLibrary items={list.rows} canManage={canManage} />
						) : hasFilters ? (
							<EmptyState
								plain
								icon="ph-magnifying-glass"
								title="Nenhum ficheiro com estes filtros"
								description="Experimente outro nome ou retire os filtros."
								action={
									<Link
										href={buildHref(BASE, params, { q: null, tipo: null, por: null, pagina: null })}
										className="admin-btn admin-btn-outline"
									>
										Limpar filtros
									</Link>
								}
							/>
						) : (
							<EmptyState
								plain
								icon="ph-images"
								title="A biblioteca está vazia"
								description={
									canManage
										? `Carregue as primeiras imagens na zona acima (${typesLabel}, até ${formatBytes(MEDIA_MAX_BYTES)} cada). As imagens enviadas a partir dos formulários também ficam aqui.`
										: "Quando a equipa de conteúdos carregar imagens, aparecem aqui."
								}
							/>
						)}

						<div className="bo-table-footer">
							<Pagination
								page={list.page}
								pageSize={list.pageSize}
								total={list.total}
								basePath={BASE}
								searchParams={params}
								itemLabel={["ficheiro", "ficheiros"]}
							/>
						</div>
					</div>
				</div>
			</div>
		</FeedbackProvider>
	);
}
