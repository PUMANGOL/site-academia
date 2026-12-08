"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { getLinkableUsers } from "@/db/queries/backoffice/users";
import { instructorProfiles, user } from "@/db/schema";
import { assertPermission } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit";
import { SLUG_PATTERN } from "@/lib/content";
import { ROLE_LABELS, toUserRole } from "@/lib/permissions";
import {
	ActionError,
	actionFailure,
	fail,
	isRecord,
	isUniqueViolation,
	isUuid,
	mergeLocalized,
	optionalText,
	quoted,
	type ActionResult,
} from "./shared";

export type InstructorFormInput = {
	slug: string;
	name: string;
	headlinePt: string;
	headlineEn: string;
	bioPt?: string;
	bioEn?: string;
	photoUrl?: string;
	isFeatured?: boolean;
	// Ignorado por createInstructor e updateInstructor: a conta associada só muda com
	// linkInstructorUser (app/actions/admin/users.ts) ou promoteUserToInstructor.
	userId?: string;
};

// Na edição, um campo que não vem (undefined) mantém o valor guardado. Um texto
// vazio ("") limpa o campo: o formulário só deve enviar os campos que mostra preenchidos.
export type InstructorUpdateInput = Partial<InstructorFormInput>;

const DUPLICATE_SLUG = "Já existe um formador com este endereço.";

type CleanInstructor = {
	slug?: string;
	name?: string;
	headlinePt?: string;
	headlineEn?: string;
	bioPt?: string;
	bioEn?: string;
	photoUrl?: string;
	isFeatured?: boolean;
};

// Valida e limpa os campos enviados; os que não vieram ficam undefined.
function cleanInput(input: unknown): CleanInstructor {
	if (!isRecord(input)) throw new ActionError("Dados inválidos.");

	const clean: CleanInstructor = {
		slug: optionalText(input.slug, 160),
		name: optionalText(input.name, 180),
		headlinePt: optionalText(input.headlinePt, 300),
		headlineEn: optionalText(input.headlineEn, 300),
		bioPt: optionalText(input.bioPt, 6000),
		bioEn: optionalText(input.bioEn, 6000),
		photoUrl: optionalText(input.photoUrl, 500),
	};

	if (clean.slug !== undefined && !SLUG_PATTERN.test(clean.slug)) {
		throw new ActionError("O endereço só pode ter letras minúsculas, números e hífens.", "slug");
	}
	if (clean.name !== undefined && !clean.name) {
		throw new ActionError("Indique o nome do formador.", "name");
	}
	if (input.isFeatured !== undefined && input.isFeatured !== null) {
		clean.isFeatured = input.isFeatured === true;
	}
	return clean;
}

// Campos obrigatórios para criar um perfil de formador.
function requireCreateFields(clean: CleanInstructor) {
	if (clean.slug === undefined) throw new ActionError("Indique o endereço.", "slug");
	if (clean.name === undefined) throw new ActionError("Indique o nome do formador.", "name");
	return {
		slug: clean.slug,
		name: clean.name,
		headline: { pt: clean.headlinePt ?? "", en: clean.headlineEn ?? "" },
		bio: { pt: clean.bioPt ?? "", en: clean.bioEn ?? "" },
		photoUrl: clean.photoUrl || null,
		isFeatured: clean.isFeatured ?? false,
	};
}

// Os formadores aparecem nas fichas dos programas e em /instructors.
function revalidateInstructors() {
	revalidatePath("/backoffice/instrutores");
	revalidatePath("/backoffice/cursos");
	revalidatePath("/instructors", "layout");
	revalidatePath("/courses", "layout");
}

export async function createInstructor(input: InstructorFormInput): Promise<ActionResult<{ id: string }>> {
	try {
		const session = await assertPermission("instructors.manage");
		const values = requireCreateFields(cleanInput(input));

		const [created] = await db.transaction(async (tx) => {
			const rows = await tx.insert(instructorProfiles).values(values).returning({ id: instructorProfiles.id });
			await logAudit(
				session,
				{
					action: "instructor.create",
					entityType: "instructor",
					entityId: rows[0].id,
					summary: `Criou o formador ${quoted(values.name)}.`,
					metadata: { slug: values.slug },
				},
				tx
			);
			return rows;
		});
		revalidateInstructors();
		return { ok: true, id: created.id };
	} catch (error) {
		if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
		return actionFailure("createInstructor", error, "Não foi possível criar o formador.");
	}
}

// Edita os dados públicos do formador. Nunca mexe na conta associada (user_id).
export async function updateInstructor(id: string, input: InstructorUpdateInput): Promise<ActionResult> {
	try {
		const session = await assertPermission("instructors.manage");
		if (!isUuid(id)) throw new ActionError("Formador inválido.");
		const clean = cleanInput(input);

		await db.transaction(async (tx) => {
			const [current] = await tx
				.select()
				.from(instructorProfiles)
				.where(eq(instructorProfiles.id, id))
				.for("update")
				.limit(1);
			if (!current) throw new ActionError("Formador não encontrado.");

			// Só entram no UPDATE os campos que foram enviados.
			const values: Partial<typeof instructorProfiles.$inferInsert> = {};
			if (clean.slug !== undefined) values.slug = clean.slug;
			if (clean.name !== undefined) values.name = clean.name;
			if (clean.headlinePt !== undefined || clean.headlineEn !== undefined) {
				values.headline = mergeLocalized(current.headline, clean.headlinePt, clean.headlineEn);
			}
			if (clean.bioPt !== undefined || clean.bioEn !== undefined) {
				values.bio = mergeLocalized(current.bio, clean.bioPt, clean.bioEn);
			}
			if (clean.photoUrl !== undefined) values.photoUrl = clean.photoUrl || null;
			if (clean.isFeatured !== undefined) values.isFeatured = clean.isFeatured;

			const fields = Object.keys(values);
			if (!fields.length) return;

			await tx.update(instructorProfiles).set(values).where(eq(instructorProfiles.id, id));
			await logAudit(
				session,
				{
					action: "instructor.update",
					entityType: "instructor",
					entityId: id,
					summary: `Editou o formador ${quoted(values.name ?? current.name)}.`,
					metadata: { fields },
				},
				tx
			);
		});
		revalidateInstructors();
		return { ok: true };
	} catch (error) {
		if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
		return actionFailure("updateInstructor", error, "Não foi possível actualizar o formador.");
	}
}

// Cria o perfil público de formador para uma conta existente e dá-lhe o perfil de
// acesso "Formador". Altera o perfil de acesso de uma conta: só para quem gere utilizadores.
export async function promoteUserToInstructor(
	userId: string,
	input: InstructorFormInput
): Promise<ActionResult<{ id: string }>> {
	try {
		const session = await assertPermission("users.manage");
		if (typeof userId !== "string" || !userId) throw new ActionError("Utilizador inválido.");
		if (userId === session.user.id) throw new ActionError("Não pode alterar o seu próprio perfil.");
		const values = requireCreateFields(cleanInput(input));

		const created = await db.transaction(async (tx) => {
			// Bloqueia a conta: duas promoções em simultâneo não criam dois perfis.
			const [target] = await tx
				.select({ id: user.id, name: user.name, role: user.role })
				.from(user)
				.where(eq(user.id, userId))
				.for("update")
				.limit(1);
			if (!target) throw new ActionError("Utilizador não encontrado.");
			if (target.role === "admin") {
				throw new ActionError(
					"Um administrador não pode ser promovido a formador. Altere primeiro o perfil da conta, se for mesmo essa a intenção."
				);
			}

			const [existing] = await tx
				.select({ name: instructorProfiles.name })
				.from(instructorProfiles)
				.where(eq(instructorProfiles.userId, userId))
				.limit(1);
			if (existing) {
				throw new ActionError(
					`Esta conta já está ligada ao formador ${quoted(existing.name)}. Para lhe dar acesso, altere o perfil da conta para Formador.`
				);
			}

			const [profile] = await tx
				.insert(instructorProfiles)
				.values({ ...values, userId })
				.returning({ id: instructorProfiles.id });
			await logAudit(
				session,
				{
					action: "instructor.create",
					entityType: "instructor",
					entityId: profile.id,
					summary: `Criou o formador ${quoted(values.name)} a partir da conta de ${target.name}.`,
					metadata: { slug: values.slug, userId },
				},
				tx
			);

			const previousRole = toUserRole(target.role);
			if (previousRole !== "instructor") {
				await tx.update(user).set({ role: "instructor" }).where(eq(user.id, userId));
				await logAudit(
					session,
					{
						action: "user.role",
						entityType: "user",
						entityId: userId,
						summary: `Promoveu ${target.name} a formador (perfil anterior: ${ROLE_LABELS[previousRole]}).`,
						metadata: { from: target.role, to: "instructor", instructorId: profile.id },
					},
					tx
				);
			}
			return profile;
		});
		revalidateInstructors();
		revalidatePath("/backoffice/utilizadores");
		return { ok: true, id: created.id };
	} catch (error) {
		if (isUniqueViolation(error)) return fail(DUPLICATE_SLUG, "slug");
		return actionFailure("promoteUserToInstructor", error, "Não foi possível promover o utilizador a formador.");
	}
}

export type LinkableAccount = { id: string; name: string; email: string; role: string };

// Procura contas ainda sem formador associado (nome, e-mail ou nome de utilizador), para a
// escolha da conta a ligar quando há demasiadas contas para irem todas para o browser.
// Só leitura; exige users.manage porque é quem pode ligar contas (linkInstructorUser).
export async function searchLinkableAccounts(search: string): Promise<ActionResult<{ users: LinkableAccount[] }>> {
	try {
		await assertPermission("users.manage");
		const text = optionalText(search, 120) ?? "";
		if (text.length < 2) return { ok: true, users: [] };
		const users = await getLinkableUsers({ search: text, limit: 50 });
		return { ok: true, users };
	} catch (error) {
		return actionFailure("searchLinkableAccounts", error, "Não foi possível procurar as contas.");
	}
}

// Elimina o perfil público. Os programas ficam sem este formador (as ligações são
// removidas pela base de dados); a conta associada, se existir, mantém-se.
export async function deleteInstructor(id: string): Promise<ActionResult<{ warning?: string }>> {
	try {
		const session = await assertPermission("instructors.manage");
		if (!isUuid(id)) throw new ActionError("Formador inválido.");

		const warning = await db.transaction(async (tx) => {
			const [deleted] = await tx
				.delete(instructorProfiles)
				.where(eq(instructorProfiles.id, id))
				.returning({
					name: instructorProfiles.name,
					slug: instructorProfiles.slug,
					userId: instructorProfiles.userId,
				});
			if (!deleted) throw new ActionError("Formador não encontrado.");

			await logAudit(
				session,
				{
					action: "instructor.delete",
					entityType: "instructor",
					entityId: id,
					summary: `Eliminou o formador ${quoted(deleted.name)}.`,
					metadata: { slug: deleted.slug, userId: deleted.userId },
				},
				tx
			);

			if (!deleted.userId) return undefined;
			const [linked] = await tx
				.select({ name: user.name, role: user.role })
				.from(user)
				.where(eq(user.id, deleted.userId))
				.limit(1);
			if (linked?.role !== "instructor") return undefined;
			const [other] = await tx
				.select({ id: instructorProfiles.id })
				.from(instructorProfiles)
				.where(eq(instructorProfiles.userId, deleted.userId))
				.limit(1);
			return other
				? undefined
				: `A conta de ${linked.name} mantém o perfil Formador, mas deixou de ter um formador associado: no backoffice não verá nenhum programa.`;
		});
		revalidateInstructors();
		return warning ? { ok: true, warning } : { ok: true };
	} catch (error) {
		return actionFailure("deleteInstructor", error, "Não foi possível eliminar o formador.");
	}
}
