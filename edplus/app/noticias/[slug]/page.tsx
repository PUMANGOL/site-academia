import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { pictureBySrc } from "@/app/data/imagery";
import Footer from "@/app/layouts/foooter2";
import Header from "@/app/layouts/header2";
import NewsDetails from "@/app/template-parts/news-details";
import { getPublishedPostBySlug } from "@/db/queries/content";
import { pickLocale } from "@/lib/i18n-content";
import { safeImageSrc } from "@/lib/safe-image";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };
type ShareImages = NonNullable<Metadata["openGraph"]>["images"];

// Uma só consulta por pedido, partilhada pelos metadados e pela página.
const loadPost = cache((slug: string) => getPublishedPostBySlug(slug));

// Largura da imagem de partilha (uma das larguras do optimizador de imagens).
const SHARE_WIDTH = 1200;

// Endereço público do site: o mesmo das ligações enviadas por e-mail e da
// autenticação (BETTER_AUTH_URL). Sem ele, o Next.js completa o endereço com o do
// deployment na Vercel (ou com localhost, em desenvolvimento).
function publicOrigin() {
	const value = process.env.BETTER_AUTH_URL?.trim();
	if (!value) return null;
	try {
		const url = new URL(value);
		return url.protocol === "https:" || url.protocol === "http:" ? url : null;
	} catch {
		return null;
	}
}

// Imagem de partilha (Open Graph): a capa a 1200 px pelo optimizador de imagens,
// em vez do ficheiro original (as capas do site chegam a ter 15 MB). Uma capa
// externa segue como está; uma capa com endereço inválido não segue.
function shareImages(cover: string | null, alt: string): ShareImages {
	const source = safeImageSrc(cover);
	if (!source) return undefined;
	if (source.external) return [{ url: source.src, alt }];
	const path = `/_next/image?url=${encodeURIComponent(source.src)}&w=${SHARE_WIDTH}&q=75`;
	const origin = publicOrigin();
	// O optimizador nunca amplia: uma imagem do registo mais estreita sai com a sua largura.
	const entry = pictureBySrc(source.src);
	const width = entry ? Math.min(SHARE_WIDTH, entry.width) : 0;
	return [
		{
			url: origin ? new URL(path, origin).href : path,
			alt,
			...(entry && width ? { width, height: Math.round((width * entry.height) / entry.width) } : {}),
		},
	];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { slug } = await params;
	const post = await loadPost(slug);
	if (!post) return {};
	// O modelo do layout raiz acrescenta " · Academia Pumangol".
	const title = pickLocale(post.title, "pt");
	const images = shareImages(post.coverImageUrl, title);
	return {
		title,
		description: pickLocale(post.excerpt, "pt") || undefined,
		openGraph: {
			type: "article",
			publishedTime: post.publishedAt,
			...(images ? { images } : {}),
		},
	};
}

export default async function NewsDetailsPage({ params }: Props) {
	const { slug } = await params;
	const post = await loadPost(slug);
	if (!post) notFound();

	return (
		<>
			<Header />
			<NewsDetails post={post} />
			<Footer />
		</>
	);
}
