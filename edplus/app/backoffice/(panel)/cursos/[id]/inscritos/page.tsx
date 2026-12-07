import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

// Endereço antigo da lista de inscritos de um programa: agora é um separador da página
// do programa, que confirma se o formador lecciona este programa.
export default async function CourseEnroleesRedirect({ params }: { params: Promise<{ id: string }> }) {
	await requirePermission(["enrolments.view", "enrolments.own"]);
	const { id } = await params;
	redirect(`/backoffice/cursos/${encodeURIComponent(id)}?separador=inscritos`);
}
