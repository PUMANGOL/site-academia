"use client";

import Link from "next/link";
import Foto from "@/app/components/foto";
import RichText, { isRichTextEmpty } from "@/app/components/rich-text";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { PostDetail } from "@/db/queries/content";
import { pickLocale } from "@/lib/i18n-content";
import { safeImageSrc } from "@/lib/safe-image";
import { formatPostDate } from "./news";

// Larguras reais da capa: a coluna do artigo (46rem), dentro dos contentores de
// 720 px (43,5rem úteis) e 540 px, e com 1rem de margem no telemóvel.
const COVER_SIZES = "(min-width: 62rem) 46rem, (min-width: 48rem) 43.5rem, (min-width: 36rem) 32.25rem, calc(100vw - 2rem)";

// Seta para trás da ligação final.
function BackArrow() {
	return (
		<svg
			className="ap-ar"
			viewBox="0 0 20 20"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M16 10H4M9 5l-5 5 5 5" />
		</svg>
	);
}

// Artigo de Conhecimento: caminho, título, resumo e data; a capa (optimizada, com
// as larguras reais) e o texto numa coluna de leitura.
export default function NewsDetails({ post }: { post: PostDetail }) {
	const { t, locale } = useI18n();
	const title = pickLocale(post.title, locale);
	const excerpt = pickLocale(post.excerpt, locale);
	const localized = post.body?.[locale];
	const body = isRichTextEmpty(localized) ? post.body?.pt : localized;
	const category = pickLocale(post.category, locale);
	const date = formatPostDate(post.publishedAt, locale);
	const cover = safeImageSrc(post.coverImageUrl) ? post.coverImageUrl : null;

	return (
		<article className="ap-sec ap-sec-first ap-art-page">
			<div className="container">
				<div className="ap-art-doc">
					<p className="ap-crumbs">
						<Link href="/noticias">{t("pages.news")}</Link>
						{category ? ` / ${category}` : null}
					</p>
					<header className="ap-art-head">
						<h1>{title}</h1>
						{excerpt ? <p className="ap-lead">{excerpt}</p> : null}
						{date ? (
							<p className="ap-art-date">
								<time dateTime={post.publishedAt}>{date}</time>
							</p>
						) : null}
					</header>
					{/* Sem `eager`: o React pré-carregaria a capa em todas as larguras, e abaixo de
					    62rem nenhuma fotografia é pré-carregada (a primeira coisa do ecrã é o título). */}
					{cover ? <Foto picture={cover} sizes={COVER_SIZES} ratio="16 / 9" className="ap-art-hero" /> : null}
					<RichText doc={body} className="rich-text ap-art-text" />
					<p className="ap-art-end">
						<Link href="/noticias" className="ap-btn ap-btn-alt">
							<BackArrow />
							{t("inner.newsAll")}
						</Link>
					</p>
				</div>
			</div>
		</article>
	);
}
