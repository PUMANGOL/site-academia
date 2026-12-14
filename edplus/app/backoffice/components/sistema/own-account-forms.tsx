"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { changeOwnPassword, updateOwnProfile } from "@/app/actions/admin/auth";
import { Alert, Field } from "@/app/backoffice/components/ui";

const NAME_MIN = 2;
const NAME_MAX = 120;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

type Notice = { tone: "success" | "danger"; text: string } | null;

// aria-describedby do controlo de um Field: o erro tem prioridade sobre a ajuda.
const describedBy = (id: string, error?: string, hint?: boolean) =>
	error ? `${id}-erro` : hint ? `${id}-ajuda` : undefined;

// Dados da própria conta: o nome muda-se aqui; o e-mail e o nome de utilizador só por um administrador.
export function OwnProfileForm({
	name: initialName,
	email,
	username,
}: {
	name: string;
	email: string;
	username: string | null;
}) {
	const router = useRouter();
	const [name, setName] = useState(initialName);
	const [saved, setSaved] = useState(initialName);
	const [error, setError] = useState<string | undefined>();
	const [notice, setNotice] = useState<Notice>(null);
	const [pending, startTransition] = useTransition();
	const nameRef = useRef<HTMLInputElement>(null);
	const unchanged = name.trim() === saved.trim();

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setNotice(null);
		const value = name.trim().replace(/\s+/g, " ");
		if (value.length < NAME_MIN || value.length > NAME_MAX) {
			setError(`Indique o nome (${NAME_MIN} a ${NAME_MAX} caracteres).`);
			nameRef.current?.focus();
			return;
		}
		setError(undefined);
		startTransition(async () => {
			const result = await updateOwnProfile({ name: value });
			if (!result.ok) {
				if (result.field === "name") {
					setError(result.error);
					nameRef.current?.focus();
				} else {
					setNotice({ tone: "danger", text: result.error });
				}
				return;
			}
			setName(result.name);
			setSaved(result.name);
			setNotice({ tone: "success", text: "O seu nome foi actualizado." });
			router.refresh();
		});
	}

	return (
		<form className="admin-form-stack" onSubmit={submit} noValidate aria-busy={pending}>
			<div className="admin-form-grid">
				<Field label="Nome" htmlFor="perfil-nome" required error={error} hint="Aparece no backoffice e no registo de actividade.">
					<input
						ref={nameRef}
						id="perfil-nome"
						name="name"
						className="admin-input"
						value={name}
						onChange={(event) => {
							setName(event.target.value);
							setNotice(null);
						}}
						autoComplete="name"
						maxLength={NAME_MAX}
						required
						aria-invalid={error ? true : undefined}
						aria-describedby={describedBy("perfil-nome", error, true)}
					/>
				</Field>
				<Field label="E-mail" htmlFor="perfil-email" hint="Usado para entrar. Para o mudar, peça a um administrador.">
					<input
						id="perfil-email"
						className="admin-input"
						value={email}
						readOnly
						aria-describedby="perfil-email-ajuda"
					/>
				</Field>
				{username ? (
					<Field label="Nome de utilizador" htmlFor="perfil-utilizador">
						<input id="perfil-utilizador" className="admin-input" value={username} readOnly />
					</Field>
				) : null}
			</div>
			<div aria-live="polite">
				{notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
			</div>
			<div className="bo-sistema-form-actions">
				<button aria-busy={pending || undefined} type="submit" className="admin-btn admin-btn-outline" disabled={pending || unchanged}>
					{pending ? "A guardar…" : "Guardar o nome"}
				</button>
			</div>
		</form>
	);
}

type PasswordErrors = Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string>>;

// Mudança da própria palavra-passe: pede a actual, a nova duas vezes e, por omissão,
// termina as sessões abertas noutros dispositivos.
export function OwnPasswordForm() {
	const router = useRouter();
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [revokeOthers, setRevokeOthers] = useState(true);
	const [visible, setVisible] = useState(false);
	const [errors, setErrors] = useState<PasswordErrors>({});
	const [notice, setNotice] = useState<Notice>(null);
	const [pending, startTransition] = useTransition();
	const currentRef = useRef<HTMLInputElement>(null);
	const newRef = useRef<HTMLInputElement>(null);
	const confirmRef = useRef<HTMLInputElement>(null);

	// Foco no primeiro campo com erro.
	function focusFirst(found: PasswordErrors) {
		if (found.currentPassword) currentRef.current?.focus();
		else if (found.newPassword) newRef.current?.focus();
		else if (found.confirmPassword) confirmRef.current?.focus();
	}

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setNotice(null);
		const found: PasswordErrors = {};
		if (!currentPassword) found.currentPassword = "Indique a palavra-passe actual.";
		if (newPassword.length < PASSWORD_MIN || newPassword.length > PASSWORD_MAX) {
			found.newPassword = `A nova palavra-passe deve ter entre ${PASSWORD_MIN} e ${PASSWORD_MAX} caracteres.`;
		} else if (newPassword === currentPassword) {
			found.newPassword = "A nova palavra-passe tem de ser diferente da actual.";
		}
		if (!found.newPassword && confirmPassword !== newPassword) {
			found.confirmPassword = "A confirmação não é igual à nova palavra-passe.";
		}
		setErrors(found);
		if (Object.keys(found).length > 0) {
			focusFirst(found);
			return;
		}

		startTransition(async () => {
			const result = await changeOwnPassword({ currentPassword, newPassword, revokeOtherSessions: revokeOthers });
			if (!result.ok) {
				if (result.field === "currentPassword" || result.field === "newPassword") {
					const next = { [result.field]: result.error } as PasswordErrors;
					setErrors(next);
					focusFirst(next);
				} else {
					setNotice({ tone: "danger", text: result.error });
				}
				return;
			}
			setCurrentPassword("");
			setNewPassword("");
			setConfirmPassword("");
			setErrors({});
			setVisible(false);
			setNotice({
				tone: "success",
				text: revokeOthers
					? "Palavra-passe alterada. As sessões abertas noutros dispositivos foram terminadas; esta continua activa."
					: "Palavra-passe alterada. Use-a da próxima vez que entrar.",
			});
			router.refresh();
		});
	}

	const type = visible ? "text" : "password";
	const tooShort = newPassword.length > 0 && newPassword.length < PASSWORD_MIN;

	return (
		<form className="admin-form-stack" onSubmit={submit} noValidate aria-busy={pending}>
			<Field label="Palavra-passe actual" htmlFor="perfil-pp-actual" required error={errors.currentPassword}>
				<input
					ref={currentRef}
					id="perfil-pp-actual"
					name="currentPassword"
					type={type}
					className="admin-input"
					value={currentPassword}
					onChange={(event) => setCurrentPassword(event.target.value)}
					autoComplete="current-password"
					required
					aria-invalid={errors.currentPassword ? true : undefined}
					aria-describedby={describedBy("perfil-pp-actual", errors.currentPassword)}
				/>
			</Field>
			<div className="admin-form-grid">
				<Field
					label="Nova palavra-passe"
					htmlFor="perfil-pp-nova"
					required
					error={errors.newPassword}
					hint={
						tooShort
							? `Faltam ${PASSWORD_MIN - newPassword.length} caracteres (mínimo ${PASSWORD_MIN}).`
							: `Pelo menos ${PASSWORD_MIN} caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar.`
					}
				>
					<input
						ref={newRef}
						id="perfil-pp-nova"
						name="newPassword"
						type={type}
						className="admin-input"
						value={newPassword}
						onChange={(event) => setNewPassword(event.target.value)}
						autoComplete="new-password"
						minLength={PASSWORD_MIN}
						maxLength={PASSWORD_MAX}
						required
						aria-invalid={errors.newPassword ? true : undefined}
						aria-describedby={describedBy("perfil-pp-nova", errors.newPassword, true)}
					/>
				</Field>
				<Field label="Confirmar a nova palavra-passe" htmlFor="perfil-pp-confirmar" required error={errors.confirmPassword}>
					<input
						ref={confirmRef}
						id="perfil-pp-confirmar"
						name="confirmPassword"
						type={type}
						className="admin-input"
						value={confirmPassword}
						onChange={(event) => setConfirmPassword(event.target.value)}
						autoComplete="new-password"
						maxLength={PASSWORD_MAX}
						required
						aria-invalid={errors.confirmPassword ? true : undefined}
						aria-describedby={describedBy("perfil-pp-confirmar", errors.confirmPassword)}
					/>
				</Field>
			</div>
			<div className="bo-sistema-checks">
				<label className="admin-check-row bo-sistema-check">
					<input type="checkbox" className="form-check-input" checked={visible} onChange={(event) => setVisible(event.target.checked)} />
					<span>Mostrar as palavras-passe</span>
				</label>
				<label className="admin-check-row bo-sistema-check">
					<input
						type="checkbox"
						className="form-check-input"
						checked={revokeOthers}
						onChange={(event) => setRevokeOthers(event.target.checked)}
					/>
					<span>Terminar as sessões abertas noutros dispositivos (esta continua activa)</span>
				</label>
			</div>
			<div aria-live="polite">
				{notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
			</div>
			<div className="bo-sistema-form-actions">
				<button aria-busy={pending || undefined} type="submit" className="admin-btn admin-btn-primary" disabled={pending}>
					{pending ? "A alterar…" : "Alterar a palavra-passe"}
				</button>
			</div>
		</form>
	);
}
