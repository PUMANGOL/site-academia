import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FlashProvider, FlashRegion } from "@/app/backoffice/components/inscricoes/flash";
import { CourseStatusBadge } from "@/app/backoffice/components/programas/cells";
import EnroleesTab from "@/app/backoffice/components/programas/enrolees-tab";
import { OFFER_TYPE_LABEL } from "@/app/backoffice/components/programas/meta";
import OverviewTab from "@/app/backoffice/components/programas/overview-tab";
import ProgrammeActions from "@/app/backoffice/components/programas/programme-actions";
import ProgrammeForm from "@/app/backoffice/components/programas/programme-form";
import { PageHeader, Tabs, paramValue, type TabItem } from "@/app/backoffice/components/ui";
import { getAdminCourse, getInstructorOptions } from "@/db/queries/admin";
import { getEntityAudit } from "@/db/queries/backoffice/audit";
import { getCategoriesWithCounts, getCourseOverview } from "@/db/queries/backoffice/courses";
import { BACKOFFICE_NO_ACCESS_PATH, getOwnCourseIds, requirePermission } from "@/lib/admin-auth";
import { can, canAny } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export const metadata = { title: "Programa" };

type Tab = "resumo" | "editar" | "inscritos";

export default async function ProgrammePage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const session = await requirePermission(["courses.view", "courses.own"]);
	const [{ id }, query] = await Promise.all([params, searchParams]);
	const role = session.user.role;

	// Um formador (courses.own) só abre os programas que lecciona.
	const ownOnly = !can(role, "courses.view");
	const scope = ownOnly ? await getOwnCourseIds(session) : undefined;
	if (scope && !scope.includes(id)) redirect(BACKOFFICE_NO_ACCESS_PATH);

	const canManage = can(role, "courses.manage");
	const canSeeEnrolees = canAny(role, ["enrolments.view", "enrolments.own"]);

	// Um separador que o perfil não pode abrir leva a "sem acesso", como qualquer outra página.
	const requested = paramValue(query, "separador");
	if ((requested === "editar" && !canManage) || (requested === "inscritos" && !canSeeEnrolees)) {
		redirect(BACKOFFICE_NO_ACCESS_PATH);
	}
	const tab: Tab = requested === "editar" || requested === "inscritos" ? requested : "resumo";

	const overview = await getCourseOverview(id, { scope, latest: 6 });
	if (!overview) notFound();
	const { course } = overview;
	const base = `/backoffice/cursos/${course.id}`;

	const tabs: TabItem[] = [
		{ value: "resumo", label: "Resumo", icon: "ph-chart-bar" },
		...(canManage ? [{ value: "editar", label: "Editar", icon: "ph-pencil-simple" }] : []),
		...(canSeeEnrolees
			? [{ value: "inscritos", label: "Inscritos", icon: "ph-users", count: overview.enrolments.total }]
			: []),
	];

	const area = course.categories.find((category) => category.slug === course.area) ?? course.categories[0];
	// As últimas alterações vêm do registo de actividade: só para quem gere programas ou vê o registo.
	const activity =
		tab === "resumo" && (canManage || can(role, "audit.view")) ? await getEntityAudit("course", course.id, 5) : null;

	// O FlashProvider recebe o aviso deixado pelo formulário ao criar o programa (ver queueFlash).
	return (
		<FlashProvider>
			<div>
				<PageHeader
					title={course.title}
					description={[OFFER_TYPE_LABEL[course.offerType], area?.name].filter(Boolean).join(" · ")}
					breadcrumbs={[
						{ label: ownOnly ? "Os meus programas" : "Programas", href: "/backoffice/cursos" },
						{ label: course.title },
					]}
					badge={<CourseStatusBadge status={course.status} />}
					actions={
						<>
							{course.status === "published" && (tab === "editar" || !canManage) ? (
								<a
									href={`/courses/${course.slug}`}
									target="_blank"
									rel="noopener noreferrer"
									className="admin-btn admin-btn-outline"
								>
									<i className="ph ph-arrow-square-out" aria-hidden />
									Ver no site
									<span className="sr-only"> (abre noutro separador)</span>
								</a>
							) : null}
							{/* No separador "Editar" o estado muda-se no próprio formulário. */}
							{tab === "editar" ? null : (
								<ProgrammeActions
									id={course.id}
									title={course.title}
									slug={course.slug}
									status={course.status}
									enrolled={course.enrolled}
									variant="header"
								/>
							)}
						</>
					}
				/>

				<FlashRegion />

				{tabs.length > 1 ? (
					<Tabs
						items={tabs}
						current={tab}
						basePath={base}
						searchParams={query}
						defaultValue="resumo"
						reset={["pagina", "q", "estado", "ordenar", "dir"]}
						label="Secções do programa"
					/>
				) : null}

				{tab === "resumo" && canManage && course.status === "draft" ? (
					<p className="bo-programas-note">
						<i className="ph ph-info" aria-hidden />
						<span>
							Este programa está em rascunho: só aparece no site depois de publicado.{" "}
							<Link href={`${base}?separador=editar`}>Rever os dados</Link>
						</span>
					</p>
				) : null}

				{tab === "resumo" ? (
					<OverviewTab
						overview={overview}
						activity={activity}
						canManage={canManage}
						canSeeRequests={can(role, "leads.view")}
						canSeeEnrolees={canSeeEnrolees}
						canSeeInstructors={can(role, "instructors.view")}
					/>
				) : null}

				{tab === "editar" ? <EditTab id={course.id} enrolled={course.enrolled} /> : null}

				{tab === "inscritos" ? (
					<EnroleesTab overview={overview} params={query} canManage={can(role, "enrolments.manage")} />
				) : null}
			</div>
		</FlashProvider>
	);
}

// Separador "Editar": o formulário completo, com os dados tal como estão guardados.
async function EditTab({ id, enrolled }: { id: string; enrolled: number }) {
	const [course, instructors, categories] = await Promise.all([
		getAdminCourse(id),
		getInstructorOptions(),
		getCategoriesWithCounts(),
	]);
	if (!course) notFound();

	const categoryIds = course.categoryLinks.map((link) => link.categoryId);

	return (
		<ProgrammeForm
			mode="edit"
			courseId={course.id}
			enrolledCount={enrolled}
			initial={{
				slug: course.slug,
				titlePt: course.title.pt,
				titleEn: course.title.en,
				excerptPt: course.excerpt.pt,
				excerptEn: course.excerpt.en,
				imageUrl: course.imageUrl,
				price: course.price,
				skillLevel: course.skillLevel,
				offerType: course.offerType,
				audienceLevels: course.audienceLevels ?? [],
				status: course.status,
				descriptionPt: course.description.pt,
				descriptionEn: course.description.en,
				objectivesPt: course.objectives.pt,
				objectivesEn: course.objectives.en,
				instructorIds: course.instructorLinks.length
					? course.instructorLinks.map((link) => link.instructorId)
					: course.instructorId
						? [course.instructorId]
						: [],
				modality: course.modality,
				durationHours: course.durationMinutes == null ? null : course.durationMinutes / 60,
				startDate: course.startDate,
				endDate: course.endDate,
				categoryIds,
				isFeatured: course.isFeatured,
				isFree: course.isFree,
				seats: course.seats,
			}}
			instructors={instructors.map((instructor) => ({ id: instructor.id, label: instructor.name }))}
			// Categorias activas, mais as inactivas que o programa já tem (para não as perder ao guardar).
			categories={categories
				.filter((category) => category.isActive || categoryIds.includes(category.id))
				.map((category) => ({
					id: category.id,
					label: category.isActive ? category.name.pt : `${category.name.pt} (inactiva)`,
				}))}
		/>
	);
}
