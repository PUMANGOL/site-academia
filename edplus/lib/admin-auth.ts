import { cache } from "react";
import { redirect } from "next/navigation";
import { and, eq, exists, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { courseInstructors, courses, instructorProfiles, user } from "@/db/schema";
import { canAny, hasBackofficeAccess, type Permission } from "@/lib/permissions";
import { DEFAULT_USER_ROLE, isUserRole, type UserRole } from "@/lib/roles";
import { getServerSession } from "@/lib/session";

// Guardas de acesso ao backoffice. Regras (SPEC, secção 1):
// - cada página de app/backoffice/(panel) chama requirePermission(...) ela própria;
// - cada server action e route handler chama assertPermission(...) ANTES de validar os dados;
// - sem sessão -> /backoffice/login; com sessão mas sem a permissão -> /backoffice/sem-acesso.

export const BACKOFFICE_LOGIN_PATH = "/backoffice/login";
export const BACKOFFICE_NO_ACCESS_PATH = "/backoffice/sem-acesso";
export const NOT_AUTHORISED_MESSAGE = "Não autorizado.";

type ServerSession = NonNullable<Awaited<ReturnType<typeof getServerSession>>>;

// Sessão do better-auth com o perfil lido da base de dados neste pedido.
export type BackofficeSession = Omit<ServerSession, "user"> & {
	user: Omit<ServerSession["user"], "role"> & { role: UserRole };
};

type PermissionInput = Permission | readonly Permission[];

function toPermissions(permission: PermissionInput): readonly Permission[] {
	return typeof permission === "string" ? [permission] : permission;
}

// Sessão actual com o perfil acabado de ler da base de dados: uma mudança de perfil
// ou um bloqueio valem no pedido seguinte, sem esperar que a sessão expire.
// cache() do React: layout, página e consultas do mesmo pedido partilham uma só leitura
// (fora da renderização, em route handlers, corre simplesmente a cada chamada).
const loadSession = cache(async (): Promise<BackofficeSession | null> => {
	const session = await getServerSession();
	if (!session?.user) return null;

	const [record] = await db
		.select({ role: user.role, banned: user.banned, banExpires: user.banExpires })
		.from(user)
		.where(eq(user.id, session.user.id))
		.limit(1);
	if (!record) return null;

	// Conta bloqueada (o better-auth apaga as sessões ao bloquear; isto é a segunda barreira).
	const banActive = !!record.banned && (!record.banExpires || record.banExpires.getTime() > Date.now());
	if (banActive) return null;

	// Um valor que a aplicação não conhece conta como estudante: sem acesso ao backoffice.
	const role: UserRole = isUserRole(record.role) ? record.role : DEFAULT_USER_ROLE;
	return { ...session, user: { ...session.user, role } };
});

// Sessão de qualquer utilizador autenticado e não bloqueado, seja qual for o perfil.
// Serve para o login do backoffice distinguir "sem sessão" de "sem acesso".
export async function getCurrentSession(): Promise<BackofficeSession | null> {
	return loadSession();
}

// Sessão de quem pode entrar no backoffice; null sem sessão, com a conta bloqueada
// ou com um perfil sem nenhuma permissão (estudante).
export async function getBackofficeSession(): Promise<BackofficeSession | null> {
	const session = await loadSession();
	if (!session || !hasBackofficeAccess(session.user.role)) return null;
	return session;
}

// Para páginas e layouts que só exigem acesso ao backoffice (layout do painel,
// perfil próprio, página "sem acesso").
export async function requireBackoffice(): Promise<BackofficeSession> {
	const session = await getBackofficeSession();
	if (!session) redirect(BACKOFFICE_LOGIN_PATH);
	return session;
}

// Sessão com pelo menos uma das permissões indicadas, ou null. Para route handlers
// que respondem 401 em vez de lançar um erro.
export async function getPermittedSession(permission: PermissionInput): Promise<BackofficeSession | null> {
	const session = await getBackofficeSession();
	if (!session || !canAny(session.user.role, toPermissions(permission))) return null;
	return session;
}

// Para páginas: exige pelo menos uma das permissões indicadas.
export async function requirePermission(permission: PermissionInput): Promise<BackofficeSession> {
	const session = await getBackofficeSession();
	if (!session) redirect(BACKOFFICE_LOGIN_PATH);
	if (!canAny(session.user.role, toPermissions(permission))) redirect(BACKOFFICE_NO_ACCESS_PATH);
	return session;
}

// Para server actions e route handlers: devolve a sessão ou lança "Não autorizado.".
// Chamar antes de validar os dados recebidos.
export async function assertPermission(permission: PermissionInput): Promise<BackofficeSession> {
	const session = await getPermittedSession(permission);
	if (!session) throw new Error(NOT_AUTHORISED_MESSAGE);
	return session;
}

const instructorIdsOf = cache(async (userId: string): Promise<string[]> => {
	const rows = await db
		.select({ id: instructorProfiles.id })
		.from(instructorProfiles)
		.where(eq(instructorProfiles.userId, userId));
	return rows.map((row) => row.id);
});

// Âmbito "own" de um formador: ids de instructor_profiles ligados à conta
// (instructor_profiles.user_id). Lista vazia quando a conta não tem perfil de formador.
export async function getInstructorScope(session: { user: { id: string } }): Promise<string[]> {
	return instructorIdsOf(session.user.id);
}

const ownCourseIdsOf = cache(async (userId: string): Promise<string[]> => {
	const instructorIds = await instructorIdsOf(userId);
	if (!instructorIds.length) return [];
	const rows = await db
		.select({ id: courses.id })
		.from(courses)
		.where(
			or(
				inArray(courses.instructorId, instructorIds),
				exists(
					db
						.select({ one: sql`1` })
						.from(courseInstructors)
						.where(
							and(
								eq(courseInstructors.courseId, courses.id),
								inArray(courseInstructors.instructorId, instructorIds)
							)
						)
				)
			)
		);
	return rows.map((row) => row.id);
});

// Programas do formador (permissões courses.own e enrolments.own): os cursos ligados
// por course_instructors ou pelo campo antigo courses.instructor_id.
export async function getOwnCourseIds(session: { user: { id: string } }): Promise<string[]> {
	return ownCourseIdsOf(session.user.id);
}

// --- Compatibilidade: código ainda não migrado para as permissões ---

// Sessão só de administradores (perfil "admin"). Preferir assertPermission /
// requirePermission com a permissão concreta.
export async function getAdminSession(): Promise<BackofficeSession | null> {
	const session = await loadSession();
	if (!session || session.user.role !== "admin") return null;
	return session;
}

export async function requireAdmin(): Promise<BackofficeSession> {
	const session = await getAdminSession();
	if (!session) {
		redirect(BACKOFFICE_LOGIN_PATH);
	}
	return session;
}

// Área do aluno: qualquer utilizador autenticado, sem verificação de perfil.
export async function requireUser() {
	const session = await getServerSession();
	if (!session?.user) {
		redirect("/login");
	}
	return session;
}
