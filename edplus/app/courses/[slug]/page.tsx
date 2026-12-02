import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Header from "../../layouts/header2";
import CourseDetails from "../../template-parts/course-details";
import Footer from "../../layouts/foooter2";
import { getPublishedCourseBySlug } from "@/db/queries/courses";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { slug } = await params;
	const course = await getPublishedCourseBySlug(slug);
	if (!course) return {};
	return { title: course.title.pt, description: course.excerpt.pt || undefined };
}

export default async function CourseDetailsPage({ params }: Props) {
	const { slug } = await params;
	const course = await getPublishedCourseBySlug(slug);
	if (!course) notFound();

	return (
		<>
			<Header />
			<CourseDetails course={course} />
			<Footer />
		</>
	);
}
