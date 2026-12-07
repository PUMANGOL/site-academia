import Link from "next/link";
import { notFound } from "next/navigation";
import { listPageVersions } from "@/app/actions/admin/pages";
import PageBuilder from "@/app/backoffice/components/page-builder/page-builder";
import {
	Alert,
	DefinitionList,
	EmptyState,
	PageHeader,
	Panel,
	StatusBadge,
	formatNumber,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import { getPagesState, type PageState } from "@/db/queries/backoffice";
import { getPageBySlug } from "@/db/queries/content";
import { requirePermission } from "@/lib/admin-auth";
import { formatDateTime } from "@/lib/backoffice-period";
import { blockDefinitionMap, editablePages, isEditablePage } from "@/lib/page-blocks";
import { ROLE_LABELS, can } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const stateTones: Record<PageState, StatusTone> = {
	published: "success",
	draft: "warning",
	default: "neutral",
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
	const { slug } = await params;
	return { title: isEditablePage(slug) ? `Página: ${editablePages[slug].title}` : "Páginas" };
}

export default async function EditPagePage({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	// Quem só consulta (Direcção) abre a página em modo de leitura; editar exige content.manage.
	const session = await requirePermission("content.view");
	const canManage = can(session.user.role, "content.manage");
	const { slug } = await params;
	if (!isEditablePage(slug)) notFound();

	const definition = editablePages[slug];
	const [page, states] = await Promise.all([getPageBySlug(slug), getPagesState()]);
	const state = states.find((row) => row.slug === slug);
	const breadcrumbs = [{ label: "Páginas", href: "/backoffice/paginas" }, { label: definition.title }];

	if (canManage) {
		return (
			<div className="bo-conteudos-page bo-conteudos-builder">
				<PageHeader
					title={definition.title}
					breadcrumbs={breadcrumbs}
					description="Arraste os blocos para mudar a ordem e clique num bloco para editar o conteúdo. O site só muda quando publicar."
					actions={
						<Link
							href={definition.path}
							target="_blank"
							rel="noopener noreferrer"
							className="admin-btn admin-btn-outline"
						>
							<i className="ph ph-arrow-square-out" aria-hidden />
							Ver no site
						</Link>
					}
				/>
				<PageBuilder
					slug={slug}
					initialBlocks={page?.draftBlocks ?? definition.defaultBlocks}
					initialPublishedAt={page?.publishedAt?.toISOString() ?? null}
					// A comparação da camada de consultas ignora a ordem das chaves do jsonb.
					hasUnpublishedChanges={state?.hasPendingDraft ?? false}
				/>
			</div>
		);
	}

	// ---------- Modo de consulta ----------

	const versionsResult = await listPageVersions(slug);
	const versions = versionsResult.ok ? versionsResult.versions : [];
	const shown = page?.publishedBlocks ?? definition.defaultBlocks;

	return (
		<div className="bo-conteudos-page">
			<PageHeader
				title={definition.title}
				breadcrumbs={breadcrumbs}
				badge={state ? <StatusBadge tone={stateTones[state.state]}>{state.stateLabel}</StatusBadge> : null}
				description={`Página do site em ${definition.path}.`}
				actions={
					<>
						<Link
							href={`/pre-visualizar/${slug}`}
							target="_blank"
							rel="noopener noreferrer"
							className="admin-btn admin-btn-outline"
						>
							<i className="ph ph-monitor-play" aria-hidden />
							Pré-visualizar o rascunho
						</Link>
						<Link
							href={definition.path}
							target="_blank"
							rel="noopener noreferrer"
							className="admin-btn admin-btn-primary"
						>
							<i className="ph ph-arrow-square-out" aria-hidden />
							Ver no site
						</Link>
					</>
				}
			/>

			<div className="bo-stack">
				<Alert tone="neutral" icon="ph-eye" title="Só de consulta">
					O perfil {ROLE_LABELS[session.user.role]} vê o estado e a composição das páginas, mas não as altera.
					Editar e publicar cabe aos perfis Administrador e Editor de conteúdos.
				</Alert>

				{state?.hasPendingDraft ? (
					<Alert tone="warning" title="Há um rascunho por publicar">
						A equipa de conteúdos guardou alterações que o site ainda não mostra. Use «Pré-visualizar o rascunho»
						para as ver.
					</Alert>
				) : null}

				<div className="bo-grid-aside">
					<Panel
						title="O que o site mostra agora"
						description={
							state?.isPublished
								? "Os blocos da última versão publicada, pela ordem em que aparecem."
								: "A página nunca foi publicada no backoffice: o site mostra a composição original."
						}
						flush
					>
						{shown.length ? (
							<ol className="bo-list bo-conteudos-blocks">
								{shown.map((block, index) => {
									const def = blockDefinitionMap.get(block.type);
									return (
										<li key={block.id}>
											<span className="bo-conteudos-list-icon" aria-hidden>
												<i className={`ph ${def?.icon ?? "ph-square"}`} />
											</span>
											<div className="bo-list-main">
												<span className="bo-list-title">
													{index + 1}. {def?.label ?? block.type}
												</span>
												{def?.description ? <span className="bo-list-meta">{def.description}</span> : null}
											</div>
											{block.hidden ? (
												<span className="bo-list-aside">
													<StatusBadge tone="neutral" icon="ph-eye-slash">
														Oculto
													</StatusBadge>
												</span>
											) : null}
										</li>
									);
								})}
							</ol>
						) : (
							<EmptyState plain compact icon="ph-squares-four" title="A página não tem blocos" />
						)}
					</Panel>

					<div className="bo-stack">
						<Panel title="Estado">
							<DefinitionList
								items={[
									{ label: "Estado", value: state?.stateLabel },
									{ label: "Endereço", value: definition.path },
									{
										label: "Blocos",
										value: state
											? `${formatNumber(state.visibleBlocks)} visíveis de ${formatNumber(state.blocks)}`
											: null,
									},
									{
										label: "Última publicação",
										value: state?.publishedAt ? formatDateTime(state.publishedAt) : "Nunca publicada",
									},
									{
										label: "Última alteração",
										value: state?.updatedAt
											? `${formatDateTime(state.updatedAt)}${state.updatedBy ? `, por ${state.updatedBy.name}` : ""}`
											: "Sem alterações",
									},
								]}
							/>
						</Panel>

						<Panel
							title="Histórico de publicações"
							description="As últimas versões publicadas desta página."
							flush={versions.length > 0}
						>
							{!versionsResult.ok ? (
								<Alert tone="danger">{versionsResult.error}</Alert>
							) : versions.length ? (
								<ul className="bo-list">
									{versions.map((version, index) => (
										<li key={version.id}>
											<div className="bo-list-main">
												<span className="bo-list-title">{formatDateTime(version.createdAt)}</span>
												<span className="bo-list-meta">
													{version.author ?? "Autor desconhecido"} · {formatNumber(version.blockCount)}{" "}
													{version.blockCount === 1 ? "bloco" : "blocos"}
												</span>
											</div>
											{index === 0 ? (
												<span className="bo-list-aside">
													<StatusBadge tone="success">No site</StatusBadge>
												</span>
											) : null}
										</li>
									))}
								</ul>
							) : (
								<EmptyState
									plain
									compact
									icon="ph-clock-counter-clockwise"
									title="Ainda não há publicações"
									description="Quando a página for publicada pela primeira vez, a versão fica guardada aqui."
								/>
							)}
						</Panel>
					</div>
				</div>
			</div>
		</div>
	);
}
