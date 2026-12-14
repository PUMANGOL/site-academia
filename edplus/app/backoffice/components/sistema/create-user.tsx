"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createUser } from "@/app/actions/admin/users";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, DefinitionList, Field } from "@/app/backoffice/components/ui";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/permissions";
import { isUserRole, type UserRole } from "@/lib/roles";
import { CopyButton } from "./copy-button";

// Perfis que se podem dar ao criar a conta. "Formador" fica de fora: precisa da ficha
// pública de formador, criada com «Promover a formador» (regra da acção createUser).
const STAFF_CHOICES: readonly UserRole[] = ["admin", "commercial", "training", "editor", "viewer"];

// Sem caracteres que se confundem ao ditar ou ao ler (0/O, 1/l/I).
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*+-?";
const PASSWORD_LENGTH = 14;

function randomIndex(max: number): number {
	const buffer = new Uint32Array(1);
	crypto.getRandomValues(buffer);
	return buffer[0] % max;
}

// Palavra-passe temporária com letras, algarismos e um símbolo, gerada no browser.
function generatePassword(): string {
	const all = LOWER + UPPER + DIGITS + SYMBOLS;
	const chars = [
		LOWER[randomIndex(LOWER.length)],
		UPPER[randomIndex(UPPER.length)],
		DIGITS[randomIndex(DIGITS.length)],
		SYMBOLS[randomIndex(SYMBOLS.length)],
	];
	while (chars.length < PASSWORD_LENGTH) chars.push(all[randomIndex(all.length)]);
	// Baralha (Fisher-Yates) para os quatro obrigatórios não ficarem sempre no início.
	for (let i = chars.length - 1; i > 0; i -= 1) {
		const j = randomIndex(i + 1);
		[chars[i], chars[j]] = [chars[j], chars[i]];
	}
	return chars.join("");
}

type Errors = Partial<Record<"name" | "email" | "role" | "password", string>>;
type Created = { name: string; email: string; role: UserRole; password: string };

export function CreateUserButton() {
	const router = useRouter();
	const uid = useId();
	const formId = `${uid}-form`;
	const [open, setOpen] = useState(false);
	const [pending, startTransition] = useTransition();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<UserRole | "">("");
	const [password, setPassword] = useState("");
	const [errors, setErrors] = useState<Errors>({});
	const [error, setError] = useState<string | null>(null);
	const [created, setCreated] = useState<Created | null>(null);

	function reset() {
		setName("");
		setEmail("");
		setRole("");
		setPassword(generatePassword());
		setErrors({});
		setError(null);
		setCreated(null);
	}

	function openModal() {
		reset();
		setOpen(true);
	}

	const close = () => {
		if (!pending) setOpen(false);
	};

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const next: Errors = {};
		if (name.trim().length < 2) next.name = "Indique o nome (2 a 120 caracteres).";
		if (!email.trim()) next.email = "Indique o e-mail.";
		if (!role) next.role = "Escolha o perfil de acesso.";
		if (password.length < 8) next.password = "A palavra-passe deve ter pelo menos 8 caracteres.";
		setErrors(next);
		setError(null);
		if (Object.keys(next).length > 0 || !isUserRole(role)) return;

		startTransition(async () => {
			const result = await createUser({ name, email, role, password });
			if (!result.ok) {
				const field = result.field as keyof Errors | undefined;
				if (field && ["name", "email", "role", "password"].includes(field)) {
					setErrors({ [field]: result.error });
				} else {
					setError(result.error);
				}
				return;
			}
			setCreated({ name: name.trim(), email: email.trim().toLowerCase(), role, password });
			router.refresh();
		});
	}

	const staff = created ? created.role !== "student" : role !== "student";
	const origin = typeof window === "undefined" ? "" : window.location.origin;
	const signInUrl = `${origin}${created && created.role === "student" ? "/login" : "/backoffice/login"}`;
	const access = created
		? [
				`Nome: ${created.name}`,
				`E-mail: ${created.email}`,
				`Palavra-passe temporária: ${created.password}`,
				`Entrar em: ${signInUrl}`,
			].join("\n")
		: "";

	const fieldProps = (key: keyof Errors, id: string, hint: boolean) => ({
		"aria-invalid": errors[key] ? true : undefined,
		"aria-describedby": errors[key] ? `${id}-erro` : hint ? `${id}-ajuda` : undefined,
	});

	return (
		<>
			<button type="button" className="admin-btn admin-btn-primary" onClick={openModal}>
				<i className="ph ph-user-plus" aria-hidden />
				Criar utilizador
			</button>
			<AdminModal
				open={open}
				onClose={close}
				title={created ? "Conta criada" : "Criar utilizador"}
				description={
					created
						? "Entregue os dados de acesso à pessoa por um canal seguro."
						: "A conta fica activa de imediato, com a palavra-passe temporária indicada aqui."
				}
				size="md"
				closeOnBackdrop={false}
				footer={
					created ? (
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={reset}>
								<i className="ph ph-user-plus" aria-hidden />
								Criar outra conta
							</button>
							<button type="button" className="admin-btn admin-btn-primary" onClick={close} data-autofocus>
								Concluir
							</button>
						</>
					) : (
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
								Cancelar
							</button>
							<button aria-busy={pending || undefined} type="submit" form={formId} className="admin-btn admin-btn-primary" disabled={pending}>
								{pending ? "A criar…" : "Criar conta"}
							</button>
						</>
					)
				}
			>
				{created ? (
					<div className="admin-form-stack">
						<Alert tone="success" title={`A conta de ${created.name} está criada.`}>
							Perfil {ROLE_LABELS[created.role]}.{" "}
							{created.role === "student"
								? "Entra pela área do aluno do site."
								: "Entra pelo endereço do backoffice."}
						</Alert>
						<DefinitionList
							items={[
								{ label: "E-mail", value: created.email },
								{ label: "Palavra-passe temporária", value: <code className="bo-sistema-secret">{created.password}</code> },
								{ label: "Endereço para entrar", value: <span className="bo-sistema-break">{signInUrl}</span> },
							]}
						/>
						<p className="bo-muted bo-text-13 mb-0" id={`${uid}-copiar`}>
							Esta palavra-passe não volta a ser mostrada. Nada obriga a pessoa a mudá-la: peça-lhe que a altere
							logo na primeira entrada, em{" "}
							{created.role === "student" ? "«Perfil», na área do aluno" : "«O meu perfil», no backoffice"}.
						</p>
						<div className="bo-cluster">
							<CopyButton text={access} label="Copiar os dados de acesso" describedBy={`${uid}-copiar`} />
						</div>
					</div>
				) : (
					<form id={formId} onSubmit={submit} className="admin-form-stack" noValidate>
						{error ? <Alert tone="danger">{error}</Alert> : null}
						<Field label="Nome completo" htmlFor={`${uid}-nome`} required error={errors.name}>
							<input
								id={`${uid}-nome`}
								className={`admin-input${errors.name ? " admin-input-error" : ""}`}
								value={name}
								onChange={(event) => setName(event.target.value)}
								autoComplete="off"
								maxLength={120}
								required
								data-autofocus
								{...fieldProps("name", `${uid}-nome`, false)}
							/>
						</Field>
						<Field
							label="E-mail"
							htmlFor={`${uid}-email`}
							required
							error={errors.email}
							hint="É com este e-mail que a pessoa entra."
						>
							<input
								id={`${uid}-email`}
								type="email"
								className={`admin-input${errors.email ? " admin-input-error" : ""}`}
								value={email}
								onChange={(event) => setEmail(event.target.value)}
								autoComplete="off"
								maxLength={320}
								required
								{...fieldProps("email", `${uid}-email`, true)}
							/>
						</Field>
						<Field
							label="Perfil de acesso"
							htmlFor={`${uid}-perfil`}
							required
							error={errors.role}
							hint={
								role
									? ROLE_DESCRIPTIONS[role]
									: "Para um formador, crie a conta como Estudante e use depois «Promover a formador» na lista."
							}
						>
							<select
								id={`${uid}-perfil`}
								className={`admin-input form-select${errors.role ? " admin-input-error" : ""}`}
								value={role}
								onChange={(event) => setRole(isUserRole(event.target.value) ? event.target.value : "")}
								required
								{...fieldProps("role", `${uid}-perfil`, true)}
							>
								<option value="">Escolha o perfil</option>
								<optgroup label="Equipa (entra no backoffice)">
									{STAFF_CHOICES.map((value) => (
										<option key={value} value={value}>
											{ROLE_LABELS[value]}
										</option>
									))}
								</optgroup>
								<optgroup label="Site (sem acesso ao backoffice)">
									<option value="student">{ROLE_LABELS.student}</option>
								</optgroup>
							</select>
						</Field>
						<Field
							label="Palavra-passe temporária"
							htmlFor={`${uid}-senha`}
							required
							error={errors.password}
							hint={`Gerada ao acaso; pode escrever outra (8 a 128 caracteres). Depois de entrar, a pessoa deve alterá-la ${
								staff ? "em «O meu perfil»" : "na área do aluno"
							}: nada a obriga a fazê-lo.`}
						>
							<div className="bo-sistema-password">
								<input
									id={`${uid}-senha`}
									className={`admin-input bo-sistema-secret${errors.password ? " admin-input-error" : ""}`}
									value={password}
									onChange={(event) => setPassword(event.target.value)}
									autoComplete="new-password"
									spellCheck={false}
									autoCapitalize="off"
									minLength={8}
									maxLength={128}
									required
									{...fieldProps("password", `${uid}-senha`, true)}
								/>
								<div className="bo-cluster">
									<button
										type="button"
										className="admin-btn admin-btn-outline"
										onClick={() => setPassword(generatePassword())}
									>
										<i className="ph ph-shuffle" aria-hidden />
										Gerar outra
									</button>
									<CopyButton text={password} label="Copiar" />
								</div>
							</div>
						</Field>
					</form>
				)}
			</AdminModal>
		</>
	);
}
