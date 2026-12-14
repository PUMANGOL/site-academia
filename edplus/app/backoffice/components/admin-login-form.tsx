"use client";

import Link from "next/link";
import { type FormEvent, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AdminLogo from "./admin-logo";
import { checkBackofficeAccess } from "@/app/backoffice/(auth)/login/actions";
import { safeBackofficeRedirect } from "@/app/backoffice/(auth)/login/redirect";
import ThemeSwitcher from "@/app/components/theme-switcher";
import { authClient } from "@/lib/auth-client";
import {
	createLoginSchema,
	fieldErrors,
	firstError,
} from "@/lib/validations/auth";

// O backoffice é só em português: as mensagens de validação ficam aqui.
const validationMessages: Record<string, string> = {
	"auth.validation.identifierRequired": "Indique o e-mail ou o nome de utilizador.",
	"auth.validation.emailInvalid": "Indique um e-mail válido.",
	"auth.validation.usernameMin": "O nome de utilizador tem pelo menos 3 caracteres.",
	"auth.validation.passwordRequired": "Indique a palavra-passe.",
	"auth.validation.passwordMin": "A palavra-passe tem pelo menos 8 caracteres.",
};

const NO_ACCESS_MESSAGE =
	"Esta conta não tem acesso ao backoffice. Se precisa de entrar, peça a um administrador que lhe atribua um perfil.";

type SignInError = { message?: string; code?: string; status?: number };

function signInMessage(error: SignInError) {
	// Conta suspensa: o servidor já responde em português.
	if (error.status === 403 && error.message) return error.message;
	if (error.status === 401 || error.code?.startsWith("INVALID_")) {
		return "E-mail, nome de utilizador ou palavra-passe incorrectos.";
	}
	if (error.status === 429) return "Demasiadas tentativas. Aguarde um momento e tente de novo.";
	return "Não foi possível iniciar sessão. Tente de novo.";
}

// Linha do trajecto: sobe em três patamares, com o degradé das capas do site só no traço.
function TrajectoLine() {
	const gradientId = useId();

	return (
		<svg className="admin-login-line" viewBox="0 0 360 96" aria-hidden focusable="false">
			<defs>
				<linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="360" y2="0">
					<stop offset="0" stopColor="#CCD341" />
					<stop offset="0.2" stopColor="#75A63D" />
					<stop offset="0.42" stopColor="#2C8A55" />
					<stop offset="0.7" stopColor="#891625" />
					<stop offset="1" stopColor="#D20523" />
				</linearGradient>
			</defs>
			<path
				d="M6 80 H86 L126 48 H206 L246 16 H354"
				fill="none"
				stroke={`url(#${gradientId})`}
				strokeWidth="3"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<circle cx="6" cy="80" r="5" fill="#ffffff" />
			<circle cx="126" cy="48" r="5" fill="#ffffff" />
			<circle cx="246" cy="16" r="5" fill="#ffffff" />
		</svg>
	);
}

export default function AdminLoginForm({
	redirectTo = "/backoffice",
	signedInWithoutAccess = null,
}: {
	// Destino depois de entrar (a página valida-o; aqui valida-se outra vez).
	redirectTo?: string;
	// E-mail de uma sessão já iniciada no site com uma conta sem acesso ao backoffice.
	signedInWithoutAccess?: string | null;
}) {
	const router = useRouter();
	const target = safeBackofficeRedirect(redirectTo);

	const schema = useMemo(() => createLoginSchema((key) => validationMessages[key] ?? "Valor inválido."), []);
	const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
	const [formError, setFormError] = useState("");
	const [pending, setPending] = useState(false);
	const [showPassword, setShowPassword] = useState(false);

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setFormError("");
		setErrors({});

		const form = new FormData(event.currentTarget);
		const parsed = schema.safeParse({
			identifier: String(form.get("identifier") ?? ""),
			password: String(form.get("password") ?? ""),
			rememberMe: form.get("remember") === "1",
		});

		if (!parsed.success) {
			const issues = fieldErrors(parsed.error);
			setErrors(issues);
			// O foco vai para o primeiro campo com erro.
			const first = issues.identifier?.length ? "identifier" : "password";
			event.currentTarget.querySelector<HTMLInputElement>(`#${first}`)?.focus();
			return;
		}

		setPending(true);
		const { identifier, password, rememberMe } = parsed.data;

		try {
			const result = identifier.includes("@")
				? await authClient.signIn.email({ email: identifier, password, rememberMe })
				: await authClient.signIn.username({ username: identifier, password, rememberMe });

			if (result.error) {
				setPending(false);
				setFormError(signInMessage(result.error));
				return;
			}

			const access = await checkBackofficeAccess();

			if (!access.ok) {
				// Estudantes (e perfis sem permissões) não entram: a sessão acabada de abrir é fechada.
				await authClient.signOut();
				setPending(false);
				setFormError(access.reason === "no-access" ? NO_ACCESS_MESSAGE : "Não foi possível iniciar sessão. Tente de novo.");
				return;
			}

			router.push(target);
			router.refresh();
		} catch {
			setPending(false);
			setFormError("Sem ligação ao servidor. Verifique a rede e tente de novo.");
		}
	}

	const identifierError = firstError(errors, "identifier");
	const passwordError = firstError(errors, "password");

	return (
		<div className="admin-login-wrap">
			<section className="admin-login-brand" aria-label="Academia Pumangol">
				<AdminLogo href="/" />
				<div className="admin-login-brand-copy">
					<p className="admin-login-kicker">Backoffice</p>
					<p className="admin-login-brand-title">Gerir a Academia, do pedido à formação.</p>
					<p className="admin-login-brand-text">
						Pedidos do site, programas, inscrições e conteúdos num só sítio, com o acesso de cada perfil.
					</p>
					<TrajectoLine />
					<ol className="admin-login-steps">
						<li>
							<strong>Pedidos</strong>
							O que chega do site
						</li>
						<li>
							<strong>Programas</strong>
							Edições e inscrições
						</li>
						<li>
							<strong>Conteúdos</strong>
							Páginas e notícias
						</li>
					</ol>
				</div>
				<p className="admin-login-brand-foot">Academia Pumangol · Acesso reservado à equipa</p>
			</section>

			<main className="admin-login-panel">
				<div className="admin-login-card">
					<div className="admin-login-mobile-brand">
						<AdminLogo href="/" compact />
					</div>
					<div className="admin-login-head">
						<h1 className="admin-login-title">Iniciar sessão</h1>
						<p className="admin-login-subtitle">Entre com a conta que a Academia lhe atribuiu.</p>
					</div>

					{signedInWithoutAccess && !formError ? (
						<div className="bo-alert bo-alert-warning" role="status" style={{ marginBottom: "1rem" }}>
							<i className="ph ph-warning" aria-hidden />
							<div className="bo-alert-body">
								A conta <strong>{signedInWithoutAccess}</strong> não tem acesso ao backoffice. Entre com uma conta
								da equipa.
							</div>
						</div>
					) : null}

					{/* method="post": se o formulário for enviado antes de o React carregar, o browser faria um GET
					    com a palavra-passe no endereço (histórico, registos do servidor). */}
					<form method="post" onSubmit={onSubmit} noValidate className="admin-form-stack">
						<div>
							<label htmlFor="identifier" className="admin-label">
								E-mail ou nome de utilizador
							</label>
							<input
								id="identifier"
								name="identifier"
								type="text"
								autoComplete="username"
								autoCapitalize="none"
								spellCheck={false}
								className={`admin-input${identifierError ? " admin-input-error" : ""}`}
								aria-invalid={identifierError ? true : undefined}
								aria-describedby={identifierError ? "identifier-erro" : undefined}
							/>
							{identifierError ? (
								<p className="bo-field-error" id="identifier-erro" role="alert">
									<i className="ph ph-warning-circle" aria-hidden />
									{identifierError}
								</p>
							) : null}
						</div>

						<div>
							<label htmlFor="password" className="admin-label">
								Palavra-passe
							</label>
							<div className="bo-password">
								<input
									id="password"
									name="password"
									type={showPassword ? "text" : "password"}
									autoComplete="current-password"
									className={`admin-input${passwordError ? " admin-input-error" : ""}`}
									aria-invalid={passwordError ? true : undefined}
									aria-describedby={passwordError ? "password-erro" : undefined}
								/>
								<button
									type="button"
									className="bo-password-toggle"
									onClick={() => setShowPassword((value) => !value)}
									aria-label={showPassword ? "Esconder a palavra-passe" : "Mostrar a palavra-passe"}
									aria-pressed={showPassword}
								>
									<i className={`ph ${showPassword ? "ph-eye-slash" : "ph-eye"}`} aria-hidden />
								</button>
							</div>
							{passwordError ? (
								<p className="bo-field-error" id="password-erro" role="alert">
									<i className="ph ph-warning-circle" aria-hidden />
									{passwordError}
								</p>
							) : null}
						</div>

						<label className="admin-check-row">
							<input className="form-check-input" type="checkbox" name="remember" value="1" />
							Manter sessão iniciada
						</label>

						{formError ? (
							<div className="bo-alert bo-alert-danger" role="alert">
								<i className="ph ph-warning-circle" aria-hidden />
								<div className="bo-alert-body">{formError}</div>
							</div>
						) : null}

						<button aria-busy={pending || undefined} type="submit" className="admin-btn admin-btn-primary admin-btn-lg admin-btn-block" disabled={pending}>
							{pending ? "A entrar…" : "Entrar"}
						</button>
					</form>
				</div>

				<div className="admin-login-foot">
					<Link href="/">
						<i className="ph ph-arrow-left" aria-hidden />
						Voltar ao site
					</Link>
					<ThemeSwitcher />
				</div>
			</main>
		</div>
	);
}
