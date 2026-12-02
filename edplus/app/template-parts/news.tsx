"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { Arrow } from "@/app/components/ap-icons";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { PostListItem } from "@/db/queries/content";
import { formatLongDate, pickLocale } from "@/lib/i18n-content";

export function formatPostDate(iso: string, locale: string) {
	return formatLongDate(iso, locale);
}

// Cartão de artigo: categoria e data, título, resumo e, quando existe, a fotografia.
export function PostCard({
	post,
	featured = false,
	index = 0,
}: {
	post: PostListItem;
	featured?: boolean;
	index?: number;
}) {
	const { t, locale } = useI18n();
	const title = pickLocale(post.title, locale);
	const href = `/noticias/${post.slug}`;

	return (
		<article
			className={`ap-art${featured ? " is-featured" : ""}`}
			data-r
			style={{ "--d": `${Math.min(index, 5) * 0.08}s` } as CSSProperties}
		>
			{post.coverImageUrl ? (
				<Link href={href} className="ap-art-cover" tabIndex={-1} aria-hidden="true">
					{/* eslint-disable-next-line @next/next/no-img-element */}
					<img src={post.coverImageUrl} alt="" loading="lazy" />
				</Link>
			) : null}
			<div className="ap-art-body">
				<p className="ap-art-meta">
					{pickLocale(post.category, locale) || t("news.category")} ·{" "}
					{formatPostDate(post.publishedAt, locale)}
				</p>
				<h3>
					<Link href={href}>{title}</Link>
				</h3>
				<p>{pickLocale(post.excerpt, locale)}</p>
				<Link href={href} className="ap-go" aria-label={`${t("news.readMore")}: ${title}`}>
					{t("news.readMore")}
					<Arrow />
				</Link>
			</div>
		</article>
	);
}

// Bloco "Lista de notícias" (página /noticias). Sem `data`, usa os valores por omissão.
export default function NewsList({ posts, data }: { posts: PostListItem[]; data?: BlockData }) {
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
				{heading ? <h2 data-r>{text("title")}</h2> : null}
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
