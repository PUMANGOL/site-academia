import type { Metadata } from "next";
import Header from "../layouts/header2";
import Faq from "../template-parts/faq";
import Footer from "../layouts/foooter2";

export const metadata: Metadata = { title: "Perguntas frequentes" };

export default function FAQ() {
	return (
		<>
			<Header />
			<Faq />
			<Footer />
		</>
	);
}
