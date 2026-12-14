"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { banUser, unbanUser, updateUserRole } from "@/app/actions/admin/users";
import { promoteUserToInstructor } from "@/app/actions/admin/instructors";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownLabel,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, Field } from "@/app/backoffice/components/ui";
import { SLUG_PATTERN, slugify } from "@/lib/content";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/permissions";
import { USER_ROLES, type UserRole } from "@/lib/roles";
import { useSistemaFeedback } from "./feedback";
import { ROLE_ICONS } from "./labels";

// O que a linha da lista sabe da conta (só dados serializáveis).
export type UserActionTarget = {
	id: string;
	name: string;
	email: string;
	role: UserRole;
	banned: boolean;
	banReason: string | null;
	// Ficha pública de formador ligada à conta (necessária para o perfil Formador).
	trainerName: string | null;
	isSelf: boolean;
};

type Dialog = "role" | "ban" | "unban" | "promote" | null;

const BAN_REASON_MAX = 500;

// Acções de uma conta na lista de utilizadores (só para quem tem users.manage).
// O servidor valida tudo de novo: as regras mostradas aqui servem para explicar antes de recusar.
export function UserRowActions({ user, activityHref }: { user: UserActionTarget; activityHref: string | null }) {
	const router = useRouter();
	const feedback = useSistemaFeedback();
	const uid = useId();
	const [dialog, setDialog] = useState<Dialog>(null);
	const [pending, startTransition] = useTransition();
	const [error, setError] = useState<string | null>(null);
	const [nextRole, setNextRole] = useState<UserRole>(user.role);
	const [reason, setReason] = useState("");
	const [promote, setPromote] = useState({ name: "", slug: "", headlinePt: "", headlineEn: "", featured: false });
	const [promoteErrors, setPromoteErrors] = useState<Partial<Record<"name" | "slug", string>>>({});
	const [slugTouched, setSlugTouched] = useState(false);

	function openDialog(next: Exclude<Dialog, null>) {
		setError(null);
		if (next === "role") setNextRole(user.role);
		if (next === "ban") setReason("");
		if (next === "promote") {
			setPromote({ name: user.name, slug: slugify(user.name), headlinePt: "", headlineEn: "", featured: false });
			setPromoteErrors({});
			setSlugTouched(false);
		}
		setDialog(next);
	}

	const close = () => {
		if (!pending) setDialog(null);
	};

	// Corre a acção; em caso de sucesso fecha, avisa acima da lista e actualiza os dados.
	function run(action: () => Promise<{ ok: true } | { ok: false; error: string; field?: string }>, success: string) {
		setError(null);
		startTransition(async () => {
			const result = await action();
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setDialog(null);
			feedback.success(success);
			router.refresh();
		});
	}

	// "Formador" exige a ficha pública: sem ela a mudança passa por «Promover a formador».
	const needsPromotion = nextRole === "instructor" && !user.trainerName;
	// A promoção recusa sempre administradores (promoteUserToInstructor): o caminho fica
	// fechado aqui e o aviso explica o que fazer, em vez de abrir um formulário que falharia.
	const promotionBlocked = needsPromotion && user.role === "admin";

	function submitRole(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (nextRole === user.role || promotionBlocked) return;
		if (needsPromotion) {
			openDialog("promote");
			return;
		}
		run(
			() => updateUserRole(user.id, nextRole),
			`O perfil de ${user.name} passou de ${ROLE_LABELS[user.role]} para ${ROLE_LABELS[nextRole]}.`
		);
	}

	function submitBan() {
		run(() => banUser(user.id, reason.trim()), `A conta de ${user.name} foi bloqueada e as sessões abertas terminaram.`);
	}

	function submitUnban() {
		run(() => unbanUser(user.id), `A conta de ${user.name} foi desbloqueada.`);
	}

	function submitPromote(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const errors: Partial<Record<"name" | "slug", string>> = {};
		if (!promote.name.trim()) errors.name = "Indique o nome público do formador.";
		if (!SLUG_PATTERN.test(promote.slug)) errors.slug = "Use só letras minúsculas sem acentos, algarismos e hífens.";
		setPromoteErrors(errors);
		if (Object.keys(errors).length) return;
		setError(null);
		startTransition(async () => {
			const result = await promoteUserToInstructor(user.id, {
				name: promote.name.trim(),
				slug: promote.slug,
				headlinePt: promote.headlinePt.trim(),
				headlineEn: promote.headlineEn.trim(),
				isFeatured: promote.featured,
			});
			if (!result.ok) {
				if (result.field === "slug" || result.field === "name") setPromoteErrors({ [result.field]: result.error });
				else setError(result.error);
				return;
			}
			setDialog(null);
			feedback.success(
				`${user.name} passou a Formador e já tem ficha de formador. Atribua-lhe os programas que lecciona em Formadores ou na ficha de cada programa.`
			);
			router.refresh();
		});
	}

	const formRole = `${uid}-perfil`;
	const formPromote = `${uid}-promover`;

	return (
		<>
			<AdminDropdown
				label={`Acções da conta de ${user.name}`}
				trigger={
					<button
						type="button"
						className="admin-btn admin-btn-ghost admin-btn-icon"
						aria-label={`Acções da conta de ${user.name}`}
					>
						<i className="ph ph-dots-three-outline" aria-hidden />
					</button>
				}
			>
				{user.isSelf ? (
					<>
						<AdminDropdownLabel
							title="É a sua conta"
							subtitle="O perfil e o bloqueio da sua conta só podem ser mudados por outro administrador."
						/>
						<AdminDropdownSeparator />
						<AdminDropdownItem href="/backoffice/perfil">
							<i className="ph ph-user-circle" aria-hidden />
							Abrir o meu perfil
						</AdminDropdownItem>
					</>
				) : (
					<>
						<AdminDropdownLabel title={user.name} subtitle={user.email} />
						<AdminDropdownSeparator />
						<AdminDropdownItem onSelect={() => openDialog("role")}>
							<i className="ph ph-user-switch" aria-hidden />
							Mudar perfil
						</AdminDropdownItem>
						{!user.trainerName && user.role !== "admin" ? (
							<AdminDropdownItem onSelect={() => openDialog("promote")}>
								<i className="ph ph-presentation" aria-hidden />
								Promover a formador
							</AdminDropdownItem>
						) : null}
						{user.banned ? (
							<AdminDropdownItem onSelect={() => openDialog("unban")}>
								<i className="ph ph-lock-simple-open" aria-hidden />
								Desbloquear a conta
							</AdminDropdownItem>
						) : (
							<AdminDropdownItem danger onSelect={() => openDialog("ban")}>
								<i className="ph ph-prohibit" aria-hidden />
								Bloquear a conta
							</AdminDropdownItem>
						)}
					</>
				)}
				{activityHref ? (
					<>
						<AdminDropdownSeparator />
						<AdminDropdownItem href={activityHref}>
							<i className="ph ph-clock-counter-clockwise" aria-hidden />
							Ver a actividade
						</AdminDropdownItem>
					</>
				) : null}
			</AdminDropdown>

			{/* Mudar perfil */}
			<AdminModal
				open={dialog === "role"}
				onClose={close}
				title="Mudar perfil"
				description={`${user.name} · ${user.email}. O novo perfil vale a partir da próxima página que a pessoa abrir.`}
				size="lg"
				closeOnBackdrop={false}
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button
							type="submit"
							form={formRole}
							className="admin-btn admin-btn-primary"
							disabled={pending || nextRole === user.role || promotionBlocked}
						>
							{pending
								? "A mudar…"
								: needsPromotion && !promotionBlocked
									? "Continuar para «Promover a formador»"
									: "Mudar perfil"}
						</button>
					</>
				}
			>
				<form id={formRole} onSubmit={submitRole} className="admin-form-stack">
					{error ? <Alert tone="danger">{error}</Alert> : null}
					<fieldset className="bo-sistema-roles">
						<legend className="admin-label">Perfil de acesso</legend>
						{USER_ROLES.map((role) => (
							<label key={role} className={`bo-sistema-role-option${nextRole === role ? " is-checked" : ""}`}>
								<input
									type="radio"
									name="perfil"
									value={role}
									checked={nextRole === role}
									onChange={() => setNextRole(role)}
									className="form-check-input"
									data-autofocus={nextRole === role ? true : undefined}
								/>
								<span className="bo-sistema-role-text">
									<span className="bo-sistema-role-name">
										<i className={`ph ${ROLE_ICONS[role]}`} aria-hidden />
										{ROLE_LABELS[role]}
										{role === user.role ? <span className="bo-sistema-tag">Perfil actual</span> : null}
									</span>
									<span className="bo-sistema-role-desc">{ROLE_DESCRIPTIONS[role]}</span>
								</span>
							</label>
						))}
					</fieldset>
					{needsPromotion ? (
						<Alert tone="info" title="Esta conta ainda não tem ficha de formador">
							{user.role === "admin"
								? "Um administrador não pode passar directamente a Formador: dê-lhe primeiro outro perfil (por exemplo, Estudante) e use depois «Promover a formador»."
								: "O perfil Formador só mostra os programas que a pessoa lecciona, e isso depende da ficha de formador. «Promover a formador» cria a ficha e muda o perfil numa só operação."}
						</Alert>
					) : null}
					{nextRole === "student" && user.role !== "student" ? (
						<Alert tone="warning">
							Com o perfil Estudante, {user.name} deixa de entrar no backoffice. Continua a poder usar a área do aluno no site.
						</Alert>
					) : null}
				</form>
			</AdminModal>

			{/* Bloquear */}
			<AdminModal
				open={dialog === "ban"}
				onClose={close}
				title="Bloquear a conta?"
				description={`${user.name} (${user.email}) deixa de conseguir entrar no site e no backoffice, e as sessões que tiver abertas terminam já.`}
				size="sm"
				closeOnBackdrop={false}
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-danger" onClick={submitBan} disabled={pending}>
							{pending ? "A bloquear…" : "Bloquear a conta"}
						</button>
					</>
				}
			>
				<div className="admin-form-stack">
					{error ? <Alert tone="danger">{error}</Alert> : null}
					<Field
						label="Motivo"
						htmlFor={`${uid}-motivo`}
						hint={`Opcional. Fica visível na lista de utilizadores e no registo de actividade (${reason.length} de ${BAN_REASON_MAX} caracteres).`}
					>
						<textarea
							id={`${uid}-motivo`}
							className="admin-input"
							rows={3}
							maxLength={BAN_REASON_MAX}
							value={reason}
							onChange={(event) => setReason(event.target.value)}
							aria-describedby={`${uid}-motivo-ajuda`}
						/>
					</Field>
					<p className="bo-muted bo-text-13 mb-0">Pode desbloqueá-la mais tarde, na mesma lista.</p>
				</div>
			</AdminModal>

			{/* Desbloquear */}
			<AdminModal
				open={dialog === "unban"}
				onClose={close}
				title="Desbloquear a conta?"
				description={`${user.name} (${user.email}) volta a poder entrar com a palavra-passe que já tinha.`}
				size="sm"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-primary" onClick={submitUnban} disabled={pending}>
							{pending ? "A desbloquear…" : "Desbloquear a conta"}
						</button>
					</>
				}
			>
				{error ? <Alert tone="danger">{error}</Alert> : null}
				<p className="mb-0">
					<span className="bo-strong">Motivo do bloqueio: </span>
					{user.banReason ? user.banReason : <span className="bo-muted">não foi indicado.</span>}
				</p>
			</AdminModal>

			{/* Promover a formador */}
			<AdminModal
				open={dialog === "promote"}
				onClose={close}
				title="Promover a formador"
				description={`Cria a ficha de formador de ${user.name} e dá à conta o perfil Formador: no backoffice passa a ver só os programas que lecciona e os respectivos inscritos.`}
				size="lg"
				closeOnBackdrop={false}
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button aria-busy={pending || undefined} type="submit" form={formPromote} className="admin-btn admin-btn-primary" disabled={pending}>
							{pending ? "A promover…" : "Promover a formador"}
						</button>
					</>
				}
			>
				<form id={formPromote} onSubmit={submitPromote} className="admin-form-stack" noValidate>
					{error ? <Alert tone="danger">{error}</Alert> : null}
					<div className="admin-form-grid">
						<Field label="Nome público" htmlFor={`${uid}-p-nome`} required error={promoteErrors.name}>
							<input
								id={`${uid}-p-nome`}
								className={`admin-input${promoteErrors.name ? " admin-input-error" : ""}`}
								value={promote.name}
								maxLength={180}
								required
								data-autofocus
								aria-invalid={promoteErrors.name ? true : undefined}
								aria-describedby={promoteErrors.name ? `${uid}-p-nome-erro` : undefined}
								onChange={(event) => {
									const name = event.target.value;
									setPromote((current) => ({ ...current, name, slug: slugTouched ? current.slug : slugify(name) }));
								}}
							/>
						</Field>
						<Field
							label="Endereço da ficha"
							htmlFor={`${uid}-p-slug`}
							required
							error={promoteErrors.slug}
							hint="Parte final do endereço da página do formador no site."
						>
							<input
								id={`${uid}-p-slug`}
								className={`admin-input${promoteErrors.slug ? " admin-input-error" : ""}`}
								value={promote.slug}
								maxLength={160}
								required
								spellCheck={false}
								autoCapitalize="off"
								aria-invalid={promoteErrors.slug ? true : undefined}
								aria-describedby={promoteErrors.slug ? `${uid}-p-slug-erro` : `${uid}-p-slug-ajuda`}
								onChange={(event) => {
									setSlugTouched(true);
									setPromote((current) => ({ ...current, slug: event.target.value }));
								}}
							/>
						</Field>
						<Field label="Especialidade (português)" htmlFor={`${uid}-p-pt`} hint="Uma linha, mostrada por baixo do nome.">
							<input
								id={`${uid}-p-pt`}
								className="admin-input"
								value={promote.headlinePt}
								maxLength={300}
								aria-describedby={`${uid}-p-pt-ajuda`}
								onChange={(event) => setPromote((current) => ({ ...current, headlinePt: event.target.value }))}
							/>
						</Field>
						<Field label="Especialidade (inglês)" htmlFor={`${uid}-p-en`} hint="Para a versão inglesa do site.">
							<input
								id={`${uid}-p-en`}
								className="admin-input"
								value={promote.headlineEn}
								maxLength={300}
								aria-describedby={`${uid}-p-en-ajuda`}
								onChange={(event) => setPromote((current) => ({ ...current, headlineEn: event.target.value }))}
							/>
						</Field>
					</div>
					<label className="admin-check-row">
						<input
							type="checkbox"
							className="form-check-input"
							checked={promote.featured}
							onChange={(event) => setPromote((current) => ({ ...current, featured: event.target.checked }))}
						/>
						Mostrar em destaque na página de formadores do site
					</label>
					<p className="bo-muted bo-text-13 mb-0">
						A biografia e a fotografia completam-se depois em Formadores.
					</p>
				</form>
			</AdminModal>
		</>
	);
}
