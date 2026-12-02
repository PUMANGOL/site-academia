import type { Metadata } from "next";
import Header from "../layouts/header2";
import InstructorsList from "../template-parts/instructors-list";
import Footer from "../layouts/foooter2";

export const metadata: Metadata = { title: "Formadores" };

export default function InstructorsPage() {
	return (
		<>
			<Header />
			<InstructorsList />
			<Footer />
		</>
	);
}
