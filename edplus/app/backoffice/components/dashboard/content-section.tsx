import Link from "next/link";
import {
	EmptyState,
	KpiCard,
	KpiGrid,
	Panel,
	Section,
	StatusBadge,
	type StatusTone,
} from "@/app/backoffice/components/ui";
import type { ContentDashboard, PostListRow } from "@/db/queries/backoffice";
import { formatAge, formatDate, type Period } from "@/lib/backoffice-period";
import { count, deltaOf, links } from "./helpers";
import { PanelLink, SectionLink } from "./parts";

const postTone: Record<string, StatusTone> = { published: "success", draft: "warning", archived: "neutral" };
const pageTone: Record<string, StatusTone> = { published: "success", draft: "warning", default: "neutral" };

// O formulário de edição de uma notícia exige content.manage. Quem só consulta (direcção)
// abre a notícia publicada no site, como na listagem de notícias; um rascunho fica sem ligação.
function PostTitle({ post, canManage }: { post: PostListRow; canManage: boolean }) {
	if (canManage) {
		return (
			<Link href={links.post(post.id)} className="bo-list-title bo-painel-rowlink">
				{post.title}
			</Link>
		);
	}
	if (post.status === "published") {
		return (
			<a
				href={links.publicPost(post.slug)}
				target="_blank"
				rel="noopener noreferrer"
				className="bo-list-title bo-painel-rowlink"
			>
				{post.title}
				<span className="sr-only"> (abre o site noutro separador)</span>
			</a>
		);
	}
	return <span className="bo-list-title">{post.title}</span>;
}

// Secção de conteúdos do painel (permissão content.view): notícias e páginas do site.
export function ContentSection({
	data,
	period,
	now,
	canManage,
}: {
	data: ContentDashboard;
	period: Period;
	now: Date;
	canManage: boolean;
}) {
	const { posts, pages, pagesWithDraft, latestPosts } = data;

	return (
		<Section
			id="conteudos"
			title="Conteúdos"
			description="Notícias e páginas do site."
			actions={<SectionLink href={links.posts}>Abrir notícias</SectionLink>}
			className="bo-painel-section"
		>
			<div className="bo-stack">
				<KpiGrid columns={4} label="Indicadores de conteúdos">
					<KpiCard
						label="Notícias publicadas"
						value={posts.published}
						icon="ph-newspaper"
						hint={
							posts.lastPublishedAt ? `Última publicação ${formatAge(posts.lastPublishedAt, now)}` : "Ainda sem notícias publicadas"
						}
						href={links.postsPublished}
						highlight
					/>
					<KpiCard
						label="Publicadas no período"
						value={posts.publishedInPeriod.value}
						icon="ph-calendar-check"
						tone="green"
						delta={deltaOf(posts.publishedInPeriod, period)}
						hint={period.previous ? undefined : "Notícias com data de publicação no período"}
						href={links.postsPublishedInPeriod(period)}
					/>
					<KpiCard
						label="Notícias em rascunho"
						value={posts.draft}
						icon="ph-note-pencil"
						tone="yellow"
						hint={
							posts.draft === 0
								? "Nada por publicar"
								: posts.staleDrafts > 0
									? `${count(posts.staleDrafts, "parada", "paradas")} há mais de 30 dias`
									: "Todas mexidas nos últimos 30 dias"
						}
						href={links.postsDraft}
					/>
					<KpiCard
						label="Páginas com rascunho por publicar"
						value={pagesWithDraft}
						icon="ph-layout"
						tone="teal"
						hint={
							pagesWithDraft === 0
								? `O site mostra a última versão das ${pages.length} páginas`
								: "Alterações guardadas que o site ainda não mostra"
						}
						href={links.pages}
					/>
				</KpiGrid>

				<div className="bo-grid">
					<Panel
						className="bo-col-7"
						headingLevel={3}
						title="Últimas notícias"
						description="As alteradas mais recentemente, com o estado de cada uma."
						flush
						actions={
							<PanelLink href={links.posts} label="Ver todas as notícias">
								Ver todas
							</PanelLink>
						}
					>
						{latestPosts.length === 0 ? (
							<EmptyState
								icon="ph-newspaper"
								title="Ainda não há notícias"
								description={
									canManage
										? "Crie a primeira notícia para ela aparecer na página Conhecimento do site."
										: "Quando forem criadas, as notícias aparecem aqui."
								}
								action={
									canManage ? (
										<Link href={`${links.posts}/novo`} className="admin-btn admin-btn-primary admin-btn-sm">
											Criar notícia
										</Link>
									) : undefined
								}
								plain
								compact
							/>
						) : (
							<ul className="bo-list bo-painel-list" aria-label="Últimas notícias">
								{latestPosts.map((post) => (
									<li key={post.id}>
										<div className="bo-list-main">
											<PostTitle post={post} canManage={canManage} />
											<span className="bo-list-meta">
												{post.category ? `${post.category} · ` : ""}
												alterada {formatAge(post.updatedAt, now)}
												{post.author ? ` · ${post.author.name}` : ""}
											</span>
										</div>
										<span className="bo-list-aside">
											<StatusBadge tone={postTone[post.status] ?? "neutral"}>{post.statusLabel}</StatusBadge>
										</span>
									</li>
								))}
							</ul>
						)}
					</Panel>

					<Panel
						className="bo-col-5"
						headingLevel={3}
						title="Páginas do site"
						description="O que o site mostra em cada página editável."
						flush
						actions={
							<PanelLink href={links.pages} label="Ver todas as páginas">
								Ver todas
							</PanelLink>
						}
					>
						<ul className="bo-list bo-painel-list" aria-label="Páginas do site">
							{pages.map((page) => (
								<li key={page.slug}>
									<div className="bo-list-main">
										<Link href={links.page(page.slug)} className="bo-list-title bo-painel-rowlink">
											{page.title}
										</Link>
										<span className="bo-list-meta">
											{page.publishedAt
												? `Publicada a ${formatDate(page.publishedAt)}${page.updatedBy ? ` · ${page.updatedBy.name}` : ""}`
												: "Nunca publicada no backoffice"}
										</span>
									</div>
									<span className="bo-list-aside">
										<StatusBadge tone={pageTone[page.state] ?? "neutral"}>{page.stateLabel}</StatusBadge>
									</span>
								</li>
							))}
						</ul>
					</Panel>
				</div>
			</div>
		</Section>
	);
}
