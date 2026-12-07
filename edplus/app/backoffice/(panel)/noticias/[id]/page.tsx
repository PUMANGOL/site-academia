import Link from "next/link";
import { notFound } from "next/navigation";
import PostEditor from "@/app/backoffice/components/conteudos/post-editor";
import { Alert, PageHeader, StatusBadge, type DefinitionItem, type StatusTone } from "@/app/backoffice/components/ui";
import { contentStatusLabels, getPostAuthor, getPostCategories } from "@/db/queries/backoffice";
import { getAdminPost } from "@/db/queries/content";
import type { ContentStatus } from "@/db/schema";
import { requirePermission } from "@/lib/admin-auth";
import { formatDateTime } from "@/lib/backoffice-period";

export const dynamic = "force-dynamic";

export const metadata = { title: "Editar notícia" };

const statusTones: Record<ContentStatus, StatusTone> = {
	published: "success",
	draft: "warning",
	archived: "neutral",
};

export default async function EditPostPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	await requirePermission("content.manage");
	const [{ id }, query] = await Promise.all([params, searchParams]);
	const post = await getAdminPost(id);
	if (!post) notFound();

	const [categories, author] = await Promise.all([getPostCategories(), getPostAuthor(post.id)]);

	const details: DefinitionItem[] = [
		{ label: "Publicada em", value: post.publishedAt ? formatDateTime(post.publishedAt) : "Ainda não publicada" },
		{ label: "Criada em", value: formatDateTime(post.createdAt) },
		{ label: "Última alteração", value: formatDateTime(post.updatedAt) },
		{ label: "Autor", value: author?.name },
	];

	return (
		<div className="bo-conteudos-page">
			<PageHeader
				title={post.title.pt || "Notícia sem título"}
				breadcrumbs={[{ label: "Notícias", href: "/backoffice/noticias" }, { label: "Editar notícia" }]}
				badge={<StatusBadge tone={statusTones[post.status]}>{contentStatusLabels[post.status]}</StatusBadge>}
				description={
					post.status === "published"
						? `Visível no site em /noticias/${post.slug}.`
						: post.status === "archived"
							? "Arquivada: não aparece no site."
							: "Rascunho: ainda não aparece no site."
				}
				actions={
					post.status === "published" ? (
						<Link
							href={`/noticias/${post.slug}`}
							target="_blank"
							rel="noopener noreferrer"
							className="admin-btn admin-btn-outline"
						>
							<i className="ph ph-arrow-square-out" aria-hidden />
							Ver no site
						</Link>
					) : null
				}
			/>
			{query.criada === "1" ? (
				<Alert tone="success" className="bo-conteudos-notice">
					Notícia criada.{" "}
					{post.status === "published"
						? "Já está visível no site."
						: "Está guardada como rascunho: mude o estado para «Publicada» quando estiver pronta."}
				</Alert>
			) : null}
			<PostEditor
				mode="edit"
				postId={post.id}
				categories={categories.map((item) => item.value)}
				details={details}
				initial={{
					slug: post.slug,
					titlePt: post.title.pt,
					titleEn: post.title.en,
					excerptPt: post.excerpt.pt,
					excerptEn: post.excerpt.en,
					categoryPt: post.category.pt,
					categoryEn: post.category.en,
					bodyPt: post.body.pt,
					bodyEn: post.body.en,
					coverImageUrl: post.coverImageUrl ?? "",
					status: post.status,
					isFeatured: post.isFeatured,
				}}
			/>
		</div>
	);
}
