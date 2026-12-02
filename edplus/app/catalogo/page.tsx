import type { Metadata } from "next";
import Header from "../layouts/header2";
import Footer from "../layouts/foooter2";
import PageBlocks from "../components/page-blocks/page-blocks";
import { loadPage } from "../components/page-blocks/load-page";
import { LEVEL_PARAM, OFFER_PARAM, fromParam, isAreaSlug } from "@/lib/programme-meta";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Programas" };

type Params = Record<string, string | string[] | undefined>;

// /catalogo?oferta=executiva&nivel=gerir&area=hsse&q=... abre o catálogo já filtrado.
export default async function CatalogPage({ searchParams }: { searchParams: Promise<Params> }) {
	const [page, params] = await Promise.all([loadPage("courses"), searchParams]);
	const one = (name: string) => {
		const value = params[name];
		return ((Array.isArray(value) ? value[0] : value) ?? "").trim();
	};
	const area = one("area");
	const catalogFilter = {
		q: one("q").slice(0, 120),
		offer: fromParam(OFFER_PARAM, one("oferta")),
		level: fromParam(LEVEL_PARAM, one("nivel")),
		area: isAreaSlug(area) ? area : "",
	} as const;

	return (
		<>
			<Header />
			<PageBlocks {...page} catalogFilter={catalogFilter} />
			<Footer />
		</>
	);
}
