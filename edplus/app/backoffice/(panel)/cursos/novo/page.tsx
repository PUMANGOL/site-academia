import ProgrammeForm from "@/app/backoffice/components/programas/programme-form";
import { PageHeader } from "@/app/backoffice/components/ui";
import { getInstructorOptions } from "@/db/queries/admin";
import { getCategoriesWithCounts } from "@/db/queries/backoffice/courses";
import { requirePermission } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export const metadata = { title: "Novo programa" };

export default async function NewProgrammePage() {
	await requirePermission("courses.manage");
	const [instructors, categories] = await Promise.all([getInstructorOptions(), getCategoriesWithCounts()]);

	return (
		<div>
			<PageHeader
				title="Novo programa"
				description="Fica em rascunho até o publicar: só então aparece no catálogo do site."
				breadcrumbs={[{ label: "Programas", href: "/backoffice/cursos" }, { label: "Novo programa" }]}
			/>
			<ProgrammeForm
				mode="create"
				instructors={instructors.map((instructor) => ({ id: instructor.id, label: instructor.name }))}
				categories={categories
					.filter((category) => category.isActive)
					.map((category) => ({ id: category.id, label: category.name.pt }))}
			/>
		</div>
	);
}
