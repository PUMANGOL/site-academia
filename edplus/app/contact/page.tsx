import type { Metadata } from "next";
import Header from "../layouts/header2";
import Contact from "../components/contact";
import Footer from "../layouts/foooter2";
import { getPublishedCourseBySlug } from "@/db/queries/courses";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Contactos" };

// /contact?programa=<slug> chega das fichas do catálogo com o programa já escolhido.
// Sem programa válido, a página funciona como pedido geral.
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
			<Contact programme={programme} />
			<Footer />
		</>
	);
}
