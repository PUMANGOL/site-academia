"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { Arrow } from "@/app/components/ap-icons";
import Foto from "@/app/components/foto";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { PostListItem } from "@/db/queries/content";
import { formatLongDate, pickLocale } from "@/lib/i18n-content";
import { safeImageSrc } from "@/lib/safe-image";

export function formatPostDate(iso: string, locale: string) {
	// Uma data inválida não parte a página: fica sem data.
	if (typeof iso !== "string" || Number.isNaN(Date.parse(iso))) return "";
	return formatLongDate(iso, locale);
}

// Larguras reais da capa de um cartão na grelha .ap-arts: uma coluna abaixo de
// 52rem (contentor com 1rem de margem, depois 540 e 720 px); três colunas a partir
// daí, nos contentores de 720, 960, 1140 e 1320 px.
export const POST_CARD_SIZES =
	"(min-width: 87.5rem) 26.5rem, (min-width: 75rem) 23rem, (min-width: 62rem) 19rem, (min-width: 52rem) 14rem, (min-width: 48rem) 43.5rem, (min-width: 36rem) 32.25rem, calc(100vw - 2rem)";
// O cartão em destaque ocupa a linha toda a partir de 52rem, com a capa em 1.1fr de 2.1fr.
const FEATURED_SIZES =
	"(min-width: 87.5rem) 42.5rem, (min-width: 75rem) 36.5rem, (min-width: 62rem) 30.75rem, (min-width: 52rem) 23rem, (min-width: 48rem) 43.5rem, (min-width: 36rem) 32.25rem, calc(100vw - 2rem)";

// Cartão de artigo (lista de /noticias e últimas notícias da página inicial): capa
// optimizada, categoria e data, título e resumo. O título é a única ligação e cobre
// o cartão inteiro; uma capa com endereço inválido não se desenha. A capa nunca é
// `eager`: o React pré-carregá-la-ia em todas as larguras, e abaixo de 62rem
// nenhuma fotografia é pré-carregada (a primeira coisa do ecrã é o título).
export function PostCard({
	post,
	featured = false,
	index = 0,
	sizes = POST_CARD_SIZES,
}: {
	post: PostListItem;
	featured?: boolean;
	index?: number;
	// Larguras reais da capa, quando o cartão não está na grelha de /noticias.
	sizes?: string;
}) {
	const { t, locale } = useI18n();
	const title = pickLocale(post.title, locale);
	const excerpt = pickLocale(post.excerpt, locale);
	const date = formatPostDate(post.publishedAt, locale);
	const cover = safeImageSrc(post.coverImageUrl) ? post.coverImageUrl : null;

	return (
		<article
			className={`ap-art${featured ? " is-featured" : ""}${cover ? " has-cover" : ""}`}
			data-r
			style={{ "--d": `${Math.min(index, 5) * 0.08}s` } as CSSProperties}
		>
			{cover ? (
				<Foto
					picture={cover}
					sizes={featured ? FEATURED_SIZES : sizes}
					className="ap-art-cover"
					decorative
					tag={false}
				/>
			) : null}
			<div className="ap-art-body">
				<p className="ap-art-meta">
					{pickLocale(post.category, locale) || t("news.category")}
					{date ? (
						<>
							{" · "}
							<time dateTime={post.publishedAt}>{date}</time>
						</>
					) : null}
				</p>
				<h3>
					<Link href={`/noticias/${post.slug}`} className="ap-stretch">
						{title}
					</Link>
				</h3>
				{excerpt ? <p>{excerpt}</p> : null}
				<span className="ap-go" aria-hidden="true">
					{t("news.readMore")}
					<Arrow />
				</span>
			</div>
		</article>
	);
}

// Bloco "Lista de notícias" (página /noticias). Sem `data`, usa os valores por omissão.
export default function NewsList({ posts = [], data }: { posts?: PostListItem[]; data?: BlockData }) {
	const { t, locale, text, flag } = useBlockContent("newsList", data);
	const pageSize = Number(text("pageSize")) || 9;
	const [category, setCategory] = useState("");
	const [visible, setVisible] = useState(pageSize);

	// Categorias pela ordem em que aparecem nas notícias (a mais recente primeiro).
	const categories = useMemo(() => {
		const names = posts.map((post) => pickLocale(post.category, locale)).filter(Boolean);
		return [...new Set(names)];
	}, [posts, locale]);

	const filtered = category
		? posts.filter((post) => pickLocale(post.category, locale) === category)
		: posts;
	const shown = filtered.slice(0, visible);
	const featureFirst = flag("featureFirst") && !category && shown.length > 1;
	const heading = flag("showHeading");

	return (
		<section className={`ap-sec${heading ? "" : " ap-sec-tight"}`}>
			<div className="container">
				{/* Sem título visível (a página já tem o seu), a lista mantém um título para quem usa leitor de ecrã. */}
				{heading ? <h2 data-r>{text("title")}</h2> : <h2 className="visually-hidden">{text("title")}</h2>}
				{flag("showFilters") && categories.length > 1 ? (
					<div className="ap-tabs" role="group" aria-label={t("news.filter")}>
						{["", ...categories].map((name) => (
							<button
								key={name || "all"}
								type="button"
								aria-pressed={category === name}
								onClick={() => {
									setCategory(name);
									setVisible(pageSize);
								}}
							>
								{name || t("news.all")}
							</button>
						))}
					</div>
				) : null}

				{shown.length ? (
					<div className="ap-arts" key={category}>
						{shown.map((post, index) => (
							<PostCard key={post.id} post={post} index={index} featured={featureFirst && index === 0} />
						))}
					</div>
				) : (
					<p className="ap-sub">{t("news.empty")}</p>
				)}

				{filtered.length > visible ? (
					<div className="ap-acts">
						<button
							type="button"
							className="ap-btn ap-btn-alt"
							onClick={() => setVisible((value) => value + pageSize)}
						>
							{t("news.loadMore")} ({filtered.length - visible})
						</button>
					</div>
				) : null}
			</div>
		</section>
	);
}
