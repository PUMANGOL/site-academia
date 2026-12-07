import PostEditor from "@/app/backoffice/components/conteudos/post-editor";
import { PageHeader } from "@/app/backoffice/components/ui";
import { getPostCategories } from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata = { title: "Nova notícia" };

export default async function NewPostPage() {
	await requirePermission("content.manage");
	const categories = await getPostCategories();

	return (
		<div className="bo-conteudos-page">
			<PageHeader
				title="Nova notícia"
				description="Escreva o artigo e guarde-o como rascunho; só aparece no site quando o estado passar a «Publicada»."
				breadcrumbs={[{ label: "Notícias", href: "/backoffice/noticias" }, { label: "Nova notícia" }]}
			/>
			<PostEditor mode="create" categories={categories.map((item) => item.value)} />
		</div>
	);
}
