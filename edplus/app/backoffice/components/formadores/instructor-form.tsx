"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
	createInstructor,
	updateInstructor,
	type InstructorFormInput,
	type InstructorUpdateInput,
} from "@/app/actions/admin/instructors";
import { linkInstructorUser } from "@/app/actions/admin/users";
import AdminModal from "@/app/backoffice/components/admin-modal";
import MediaField from "@/app/backoffice/components/media-field";
import { useFlash } from "@/app/backoffice/components/inscricoes/flash";
import { Alert, Avatar, Field, usePermissions } from "@/app/backoffice/components/ui";
import AccountPicker, { linkEffect } from "./account-picker";
import { useLinkableAccounts, type LinkableUser } from "./context";

// Tudo o que o perfil público de um formador guarda. Na edição o formulário carrega
// TODOS estes campos e só envia os que mudaram: updateInstructor mantém o que não recebe,
// por isso nada se perde (o defeito antigo apagava a biografia e a fotografia).
export type InstructorFormValues = {
	id: string;
	slug: string;
	name: string;
	headlinePt: string;
	headlineEn: string;
	bioPt: string;
	bioEn: string;
	photoUrl: string;
	isFeatured: boolean;
	account: { name: string; email: string } | null;
};

type TextKey = "slug" | "name" | "headlinePt" | "headlineEn" | "bioPt" | "bioEn" | "photoUrl";

const TEXT_KEYS: readonly TextKey[] = ["slug", "name", "headlinePt", "headlineEn", "bioPt", "bioEn", "photoUrl"];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const EMPTY = { slug: "", name: "", headlinePt: "", headlineEn: "", bioPt: "", bioEn: "", photoUrl: "" };

// "Ana Gonçalves" -> "ana-goncalves": o endereço da página pública.
function slugify(value: string): string {
	return value
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 160);
}

// Janela de criação (sem `instructor`) ou de edição de um formador.
// Monta-se só quando abre: o estado inicial vem sempre dos dados actuais.
export default function InstructorForm({
	instructor,
	onClose,
}: {
	instructor?: InstructorFormValues;
	onClose: () => void;
}) {
	const { can } = usePermissions();
	const router = useRouter();
	const flash = useFlash();
	const linkable = useLinkableAccounts();
	const id = useId();
	const editing = Boolean(instructor);
	const initial: Record<TextKey, string> = instructor
		? {
				slug: instructor.slug,
				name: instructor.name,
				headlinePt: instructor.headlinePt,
				headlineEn: instructor.headlineEn,
				bioPt: instructor.bioPt,
				bioEn: instructor.bioEn,
				photoUrl: instructor.photoUrl,
			}
		: EMPTY;

	const [pending, startTransition] = useTransition();
	const [values, setValues] = useState<Record<TextKey, string>>(initial);
	const [featured, setFeatured] = useState(instructor?.isFeatured ?? false);
	// Na criação o endereço acompanha o nome até a pessoa o escrever à mão.
	const [slugTouched, setSlugTouched] = useState(editing);
	const [account, setAccount] = useState<LinkableUser | null>(null);
	const [error, setError] = useState<{ message: string; field?: string } | null>(null);

	// Enviar e escolher imagens da biblioteca exige gerir conteúdos; os outros perfis
	// indicam o endereço de uma imagem já publicada.
	const canUseLibrary = can("content.manage");
	const canLink = !editing && can("users.manage");

	function set(key: TextKey, value: string) {
		setError(null);
		setValues((current) => {
			const next = { ...current, [key]: value };
			if (key === "name" && !slugTouched) next.slug = slugify(value);
			return next;
		});
	}

	function close() {
		if (pending) return;
		onClose();
	}

	const changed =
		!editing ||
		featured !== instructor?.isFeatured ||
		TEXT_KEYS.some((key) => values[key].trim() !== initial[key].trim());

	function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);

		const name = values.name.trim();
		const slug = values.slug.trim();
		if (!name) return setError({ message: "Indique o nome do formador.", field: "name" });
		if (!SLUG.test(slug)) {
			return setError({
				message: "Use só letras minúsculas sem acentos, números e hífens (por exemplo, ana-goncalves).",
				field: "slug",
			});
		}

		startTransition(async () => {
			if (instructor) {
				// Só seguem os campos alterados; os restantes ficam como estão na base de dados.
				const input: InstructorUpdateInput = {};
				for (const key of TEXT_KEYS) {
					if (values[key].trim() !== initial[key].trim()) input[key] = values[key].trim();
				}
				if (featured !== instructor.isFeatured) input.isFeatured = featured;

				const result = await updateInstructor(instructor.id, input);
				if (!result.ok) return setError({ message: result.error, field: result.field });
				flash.show({ tone: "success", message: `Formador «${name}» actualizado.` });
			} else {
				const input: InstructorFormInput = {
					slug,
					name,
					headlinePt: values.headlinePt.trim(),
					headlineEn: values.headlineEn.trim(),
					bioPt: values.bioPt.trim(),
					bioEn: values.bioEn.trim(),
					photoUrl: values.photoUrl.trim(),
					isFeatured: featured,
				};
				const result = await createInstructor(input);
				if (!result.ok) return setError({ message: result.error, field: result.field });

				// A conta liga-se num segundo passo (só administradores). Se falhar, o formador
				// já existe: avisa-se e a ligação pode ser repetida a partir da lista.
				if (canLink && account) {
					const linked = await linkInstructorUser(result.id, account.id);
					if (!linked.ok) {
						flash.show({
							tone: "warning",
							message: `Formador «${name}» criado, mas a conta de ${account.name} não ficou ligada: ${linked.error}`,
							detail: "Pode ligar a conta a partir do menu do formador, em «Conta de acesso».",
						});
					} else {
						flash.show({
							tone: "success",
							message: `Formador «${name}» criado e ligado à conta de ${account.name}.`,
							detail: linked.warning,
						});
					}
				} else {
					flash.show({ tone: "success", message: `Formador «${name}» criado.` });
				}
			}
			onClose();
			router.refresh();
		});
	}

	const fieldError = (field: string) => (error?.field === field ? error.message : undefined);
	const describedBy = (field: string, hasHint = true) =>
		error?.field === field ? `${id}-${field}-erro` : hasHint ? `${id}-${field}-ajuda` : undefined;

	return (
		<AdminModal
			open
			onClose={close}
			title={editing ? "Editar formador" : "Novo formador"}
			description={
				editing
					? "O perfil público do formador: aparece na página de formadores e nas fichas dos programas."
					: "Cria o perfil público do formador. Os programas atribuem-se depois, na ficha de cada programa."
			}
			size="lg"
			closeOnBackdrop={false}
			footer={
				<>
					<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
						Cancelar
					</button>
					<button
						aria-busy={pending || undefined}
						type="submit"
						form={`${id}-form`}
						className="admin-btn admin-btn-primary"
						disabled={pending || !changed}
						title={!changed ? "Ainda não alterou nada." : undefined}
					>
						{pending ? "A guardar…" : editing ? "Guardar alterações" : "Criar formador"}
					</button>
				</>
			}
		>
			<form id={`${id}-form`} className="admin-form-stack" onSubmit={onSubmit} noValidate>
				<div className="admin-form-grid">
					<Field label="Nome" htmlFor={`${id}-name`} error={fieldError("name")} required>
						<input
							id={`${id}-name`}
							value={values.name}
							onChange={(event) => set("name", event.target.value)}
							maxLength={180}
							className="admin-input"
							aria-invalid={error?.field === "name" ? true : undefined}
							aria-describedby={describedBy("name", false)}
							autoComplete="off"
							data-autofocus
							required
						/>
					</Field>
					<Field
						label="Endereço da página pública"
						htmlFor={`${id}-slug`}
						hint={
							<>
								A página fica em <span className="bo-inscricoes-path">/instructors/{values.slug.trim() || "…"}</span>
								{editing ? ". Se o alterar, as ligações antigas para esta página deixam de funcionar." : "."}
							</>
						}
						error={fieldError("slug")}
						required
					>
						<input
							id={`${id}-slug`}
							value={values.slug}
							onChange={(event) => {
								setSlugTouched(true);
								set("slug", event.target.value);
							}}
							maxLength={160}
							className="admin-input"
							aria-invalid={error?.field === "slug" ? true : undefined}
							aria-describedby={describedBy("slug")}
							autoComplete="off"
							spellCheck={false}
							required
						/>
					</Field>
					<Field
						label="Especialidade (português)"
						htmlFor={`${id}-headlinePt`}
						hint="Uma linha por baixo do nome: «Formador de liderança e comunicação»."
					>
						<input
							id={`${id}-headlinePt`}
							value={values.headlinePt}
							onChange={(event) => set("headlinePt", event.target.value)}
							maxLength={300}
							className="admin-input"
							aria-describedby={`${id}-headlinePt-ajuda`}
						/>
					</Field>
					<Field
						label="Especialidade (inglês)"
						htmlFor={`${id}-headlineEn`}
						hint="Para a versão inglesa do site. Pode ficar em branco."
					>
						<input
							id={`${id}-headlineEn`}
							value={values.headlineEn}
							onChange={(event) => set("headlineEn", event.target.value)}
							maxLength={300}
							className="admin-input"
							aria-describedby={`${id}-headlineEn-ajuda`}
							lang="en"
						/>
					</Field>
					<Field label="Biografia (português)" htmlFor={`${id}-bioPt`}>
						<textarea
							id={`${id}-bioPt`}
							value={values.bioPt}
							onChange={(event) => set("bioPt", event.target.value)}
							maxLength={6000}
							rows={6}
							className="admin-input"
						/>
					</Field>
					<Field label="Biografia (inglês)" htmlFor={`${id}-bioEn`}>
						<textarea
							id={`${id}-bioEn`}
							value={values.bioEn}
							onChange={(event) => set("bioEn", event.target.value)}
							maxLength={6000}
							rows={6}
							className="admin-input"
							lang="en"
						/>
					</Field>
				</div>

				<div className="bo-form-section">
					{canUseLibrary ? (
						<MediaField
							label="Fotografia"
							value={values.photoUrl}
							onChange={(url) => set("photoUrl", url)}
							hint="Envie uma imagem, escolha uma da biblioteca ou cole o endereço. Sem fotografia, mostram-se as iniciais do nome."
						/>
					) : (
						<div className="bo-inscricoes-photo">
							<Avatar name={values.name || "?"} src={values.photoUrl.trim() || null} size="xl" />
							<Field
								label="Fotografia (endereço da imagem)"
								htmlFor={`${id}-photoUrl`}
								hint="Cole o endereço de uma imagem já publicada (começa por /media/ ou https://). Para enviar uma fotografia nova, peça a quem gere os conteúdos do site. Sem fotografia, mostram-se as iniciais do nome."
							>
								<input
									id={`${id}-photoUrl`}
									value={values.photoUrl}
									onChange={(event) => set("photoUrl", event.target.value)}
									maxLength={500}
									className="admin-input"
									aria-describedby={`${id}-photoUrl-ajuda`}
									placeholder="/media/… ou https://…"
									spellCheck={false}
									autoComplete="off"
								/>
							</Field>
						</div>
					)}
				</div>

				<div className="bo-form-section">
					<label className="bo-switch">
						<input
							type="checkbox"
							role="switch"
							checked={featured}
							onChange={(event) => {
								setError(null);
								setFeatured(event.target.checked);
							}}
						/>
						<span>
							<span className="bo-strong">Destacar no site</span>
							<span className="bo-cell-sub">Os formadores em destaque aparecem primeiro na página pública de formadores.</span>
						</span>
					</label>
				</div>

				{editing ? (
					<div className="bo-form-section">
						<p className="admin-label">Conta de acesso</p>
						<p className="bo-muted bo-text-13">
							{instructor?.account
								? `${instructor.account.name} (${instructor.account.email}). `
								: "Este formador não tem conta de acesso ao backoffice. "}
							{can("users.manage")
								? "Para ligar, trocar ou desligar a conta, use «Conta de acesso» no menu do formador."
								: "Só um administrador pode ligar ou desligar contas."}
						</p>
					</div>
				) : canLink ? (
					<div className="bo-form-section">
						<AccountPicker
							users={linkable.users}
							complete={linkable.complete}
							value={account}
							onChange={setAccount}
							legend="Conta de acesso (opcional)"
							allowNone
						/>
						{account ? (
							<Alert tone="info" className="bo-inscricoes-gap">
								{linkEffect(account)}
							</Alert>
						) : null}
					</div>
				) : null}

				{error && !["name", "slug"].includes(error.field ?? "") ? <Alert tone="danger">{error.message}</Alert> : null}
			</form>
		</AdminModal>
	);
}
