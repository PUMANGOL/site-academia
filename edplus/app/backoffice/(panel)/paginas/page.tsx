import Link from "next/link";
import {
	Alert,
	DefinitionList,
	KpiCard,
	KpiGrid,
	PageHeader,
	Panel,
	StatusBadge,
	formatNumber,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import { getPagesState, type PageState, type PageStateRow } from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";
import { formatAge, formatDate, formatDateTime } from "@/lib/backoffice-period";
import { can } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Páginas" };

const stateTones: Record<PageState, StatusTone> = {
	published: "success",
	draft: "warning",
	default: "neutral",
};

const stateIcons: Record<PageState, string> = {
	published: "ph-check-circle",
	draft: "ph-pencil-simple-line",
	default: "ph-squares-four",
};

// O que cada estado quer dizer para quem olha para o site.
const stateHelp: Record<PageState, string> = {
	published: "O site mostra a última versão publicada.",
	draft: "Há alterações guardadas que o site ainda não mostra.",
	default: "Nunca foi publicada no backoffice: o site mostra a composição original.",
};

function blocksText(page: PageStateRow): string {
	const hidden = page.blocks - page.visibleBlocks;
	const visible = `${formatNumber(page.visibleBlocks)} ${page.visibleBlocks === 1 ? "visível" : "visíveis"}`;
	return hidden > 0 ? `${visible}, ${formatNumber(hidden)} ${hidden === 1 ? "oculto" : "ocultos"}` : visible;
}

export default async function AdminPagesPage() {
	const session = await requirePermission("content.view");
	const canManage = can(session.user.role, "content.manage");
	const pages = await getPagesState();
	const pending = pages.filter((page) => page.hasPendingDraft);
	const published = pages.filter((page) => page.isPublished).length;
	const untouched = pages.filter((page) => page.state === "default").length;
	// A publicação mais recente de todas as páginas, para o último indicador.
	const lastPublished = pages.reduce<{ title: string; at: string } | null>(
		(latest, page) =>
			page.publishedAt && (!latest || page.publishedAt > latest.at) ? { title: page.title, at: page.publishedAt } : latest,
		null
	);

	return (
		<div className="bo-conteudos-page">
			<PageHeader
				title="Páginas"
				description={
					canManage
						? "As páginas do site que se montam com blocos. Edite o rascunho à vontade: o site só muda quando publicar."
						: "As páginas do site que se montam com blocos, com o estado de cada uma."
				}
			/>
			<div className="bo-stack">
				<KpiGrid columns={4} label="Estado das páginas do site">
					<KpiCard
						label="Publicadas no backoffice"
						value={published}
						icon="ph-check-circle"
						tone="green"
						hint={`De ${formatNumber(pages.length)} páginas editáveis`}
						highlight
					/>
					<KpiCard
						label="Com rascunho por publicar"
						value={pending.length}
						icon="ph-pencil-simple-line"
						tone="yellow"
						hint={
							pending.length
								? "Alterações guardadas que o site ainda não mostra"
								: "O site mostra tudo o que foi guardado"
						}
					/>
					<KpiCard
						label="Com o layout padrão"
						value={untouched}
						icon="ph-squares-four"
						tone="teal"
						hint="Nunca publicadas: o site mostra a composição original"
					/>
					<KpiCard
						label="Última publicação"
						value={lastPublished ? formatDate(lastPublished.at) : null}
						icon="ph-clock"
						hint={
							lastPublished
								? `${lastPublished.title}, ${formatAge(lastPublished.at)}`
								: "Nenhuma página foi publicada ainda"
						}
					/>
				</KpiGrid>

				{pending.length ? (
					<Alert
						tone="warning"
						title={
							pending.length === 1
								? "1 página com rascunho por publicar"
								: `${pending.length} páginas com rascunho por publicar`
						}
					>
						{pending.map((page) => page.title).join(", ")}:{" "}
						{pending.length === 1 ? "tem alterações guardadas" : "têm alterações guardadas"} que o site ainda não
						mostra. {canManage ? "Abra a página para as publicar ou descartar." : "Pode vê-las em «Pré-visualizar»."}
					</Alert>
				) : null}

				{/* São sempre as mesmas cinco páginas: um cartão por página lê-se melhor do que uma tabela
				    e não obriga a deslocar na horizontal em ecrãs estreitos. */}
				<ul className="bo-grid-3 bo-conteudos-pages" aria-label="Páginas do site">
					{pages.map((page) => (
						<li key={page.slug}>
							<Panel
								className="bo-conteudos-pagecard"
								title={
									<Link href={`/backoffice/paginas/${page.slug}`} className="bo-conteudos-pagecard-title">
										{page.title}
									</Link>
								}
								description={`Endereço no site: ${page.path}`}
								actions={
									<StatusBadge tone={stateTones[page.state]} icon={stateIcons[page.state]}>
										{page.stateLabel}
									</StatusBadge>
								}
								footer={
									<div className="bo-cluster bo-conteudos-pagecard-actions">
										<Link
											href={`/backoffice/paginas/${page.slug}`}
											className={`admin-btn ${canManage ? "admin-btn-primary" : "admin-btn-outline"}`}
											aria-label={`${canManage ? "Editar" : "Consultar"} a página ${page.title}`}
										>
											<i className={`ph ${canManage ? "ph-pencil-simple" : "ph-eye"}`} aria-hidden />
											{canManage ? "Editar" : "Consultar"}
										</Link>
										<Link
											href={`/pre-visualizar/${page.slug}`}
											target="_blank"
											rel="noopener noreferrer"
											className="admin-btn admin-btn-outline"
											title="Abre o rascunho guardado num novo separador"
											aria-label={`Pré-visualizar o rascunho de ${page.title} (abre num novo separador)`}
										>
											<i className="ph ph-monitor-play" aria-hidden />
											Pré-visualizar
										</Link>
										<Link
											href={page.path}
											target="_blank"
											rel="noopener noreferrer"
											className="admin-btn admin-btn-ghost admin-btn-icon"
											title={`Ver no site (${page.path})`}
											aria-label={`Ver ${page.title} no site (abre num novo separador)`}
										>
											<i className="ph ph-arrow-square-out" aria-hidden />
										</Link>
									</div>
								}
							>
								<p className="bo-conteudos-pagecard-help">{stateHelp[page.state]}</p>
								<DefinitionList
									items={[
										{ label: "Blocos no site", value: blocksText(page) },
										{
											label: "Última publicação",
											value: page.publishedAt ? (
												<time dateTime={page.publishedAt}>{formatDateTime(page.publishedAt)}</time>
											) : (
												"Nunca publicada"
											),
										},
										{
											label: "Última alteração",
											value: page.updatedAt ? (
												<>
													<time dateTime={page.updatedAt} title={formatDateTime(page.updatedAt)}>
														{formatAge(page.updatedAt)}
													</time>
													{page.updatedBy ? `, por ${page.updatedBy.name}` : ""}
												</>
											) : (
												"Sem alterações"
											),
										},
										{
											label: "Histórico",
											value:
												page.versions > 0
													? `${formatNumber(page.versions)} ${page.versions === 1 ? "publicação guardada" : "publicações guardadas"}`
													: "Sem publicações guardadas",
										},
									]}
								/>
							</Panel>
						</li>
					))}
				</ul>

				<p className="bo-muted bo-text-13">
					«Pré-visualizar» mostra o rascunho guardado; o botão{" "}
					<i className="ph ph-arrow-square-out" aria-hidden />
					<span className="sr-only">«Ver no site»</span> abre a página tal como os visitantes a
					vêem agora.
				</p>
			</div>
		</div>
	);
}
