"use client";

import Link from "next/link";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import { PostCard } from "@/app/template-parts/news";
import type { PostListItem } from "@/db/queries/content";
import { localizedText } from "@/lib/page-blocks";

// Larguras reais da capa: na grelha de três colunas, como em /noticias; abaixo de
// 52rem os cartões deslizam na horizontal com 82% da largura, no máximo 22rem.
const SIZES =
	"(min-width: 87.5rem) 26.5rem, (min-width: 75rem) 23rem, (min-width: 62rem) 19rem, (min-width: 52rem) 14rem, (min-width: 28.85rem) 22rem, calc(82vw - 1.65rem)";

// As mais recentes primeiro (a lista do servidor põe as notícias em destaque à frente).
function newestFirst(posts: PostListItem[]) {
	return [...posts].sort((a, b) => String(b.publishedAt ?? "").localeCompare(String(a.publishedAt ?? "")));
}

// Bloco "Últimas notícias" (página inicial): as notícias mais recentes com o mesmo
// cartão de /noticias e a ligação para todo o conhecimento. Sem notícias publicadas,
// não desenha nada. Nada se move sozinho: no telemóvel os cartões deslizam só com o dedo.
export default function NewsCarousel({ data, posts = [] }: { data?: BlockData; posts?: PostListItem[] }) {
	const { t, locale, text } = useBlockContent("latestNews", data);
	const count = Math.min(Math.max(Math.trunc(Number(text("count"))) || 6, 1), 12);
	const latest = Array.isArray(posts) ? newestFirst(posts).slice(0, count) : [];
	if (!latest.length) return null;

	// Um título escrito no backoffice sem a segunda parte fica sozinho (a segunda
	// parte por omissão só acompanha o título por omissão).
	const own = (name: string) => localizedText(data?.[name], locale).trim();
	const title =
		own("title") && !own("titleHighlight")
			? text("title")
			: [text("title"), text("titleHighlight")].filter(Boolean).join(" ");
	const background = text("background");

	return (
		<section
			id="noticias"
			className={`ap-sec ap-news-latest${background && background !== "default" ? ` ap-sec-bg cms-bg-${background}` : ""}`}
		>
			<div className="container">
				{text("eyebrow") ? <p className="ap-kicker">{text("eyebrow")}</p> : null}
				<h2 data-r>{title}</h2>
				<div className="ap-arts ap-news-rail">
					{latest.map((post, index) => (
						<PostCard key={post.id} post={post} index={index} sizes={SIZES} />
					))}
				</div>
				<p className="ap-more">
					<Link href="/noticias">{t("inner.newsAll")}</Link>
				</p>
			</div>
		</section>
	);
}
