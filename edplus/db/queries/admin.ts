import { eq } from "drizzle-orm";
import { db } from "@/db";
import { courses, instructorProfiles } from "@/db/schema";

// Consultas antigas do backoffice que o formulário de programas ainda usa. O resto das
// consultas do backoffice vive em db/queries/backoffice/ (por módulo).

export async function getAdminCourse(id: string) {
	return db.query.courses.findFirst({
		where: eq(courses.id, id),
		with: {
			instructor: true,
			categoryLinks: { with: { category: true } },
			instructorLinks: {
				orderBy: (table, { asc }) => [asc(table.sortOrder)],
			},
		},
	});
}

export async function getInstructorOptions() {
	return db.query.instructorProfiles.findMany({
		columns: { id: true, name: true },
		orderBy: [instructorProfiles.name],
	});
}
