import type { Metadata } from "next";
import Header from "../layouts/header2";
import Footer from "../layouts/foooter2";
import ProgrammeGuide from "../components/programme-guide";
import { getPublishedCourses } from "@/db/queries/courses";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Orientador de programas" };

export default async function GuidePage() {
	const courses = await getPublishedCourses();
	return (
		<>
			<Header />
			<ProgrammeGuide courses={courses} />
			<Footer />
		</>
	);
}
