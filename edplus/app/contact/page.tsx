import Header from "../layouts/header2";
import Banner from "../components/banner";
import Contact from "../components/contact";
import Footer from "../layouts/foooter2";
import { getPublishedCourseBySlug } from "@/db/queries/courses";

export const dynamic = "force-dynamic";

// /contact?programa=<slug> chega das fichas do catálogo com o programa já escolhido.
// Sem programa válido, o formulário funciona como pedido geral.
async function programmeTitle(slug: string) {
	if (!/^[a-z0-9-]{1,180}$/.test(slug)) return null;
	return (await getPublishedCourseBySlug(slug))?.title ?? null;
}

export default async function ContactPage({
	searchParams,
}: {
	searchParams: Promise<{ programa?: string | string[] }>;
}) {
	const { programa } = await searchParams;
	const slug = (Array.isArray(programa) ? programa[0] : programa) ?? "";
	const programme = slug ? await programmeTitle(slug) : null;

	return (
		<>
			<Header />
			<Banner page="contact" bgImage="/assets/img/academia/hero-braids.jpg" />
			<Contact programme={programme} />
			<Footer />
		</>
	);
}
