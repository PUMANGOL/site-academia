"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPost, updatePost, type PostFormInput } from "@/app/actions/admin/posts";
import MediaField from "@/app/backoffice/components/media-field";
import RichTextEditor from "@/app/backoffice/components/rich-text-editor";
import {
	Alert,
	DefinitionList,
	Field,
	Panel,
	startNavigation,
	type DefinitionItem,
} from "@/app/backoffice/components/ui";
import type { ContentStatus, RichTextDoc } from "@/db/schema";
import { SLUG_PATTERN, slugify } from "@/lib/content";

type Values = {
	titlePt: string;
	titleEn: string;
	slug: string;
	excerptPt: string;
	excerptEn: string;
	categoryPt: string;
	categoryEn: string;
	coverImageUrl: string;
	status: ContentStatus;
	isFeatured: boolean;
};

type FieldName = "titlePt" | "slug" | "status" | "body";

const statusOptions: { value: ContentStatus; label: string; help: string }[] = [
	{ value: "draft", label: "Rascunho", help: "Fica guardada no backoffice. Não aparece no site." },
	{ value: "published", label: "Publicada", help: "Fica visível no site assim que guardar." },
	{ value: "archived", label: "Arquivada", help: "Sai do site e fica guardada no arquivo." },
];

const clock = new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Luanda" });

function emptyValues(initial?: Partial<PostFormInput>): Values {
	return {
		titlePt: initial?.titlePt ?? "",
		titleEn: initial?.titleEn ?? "",
		slug: initial?.slug ?? "",
		excerptPt: initial?.excerptPt ?? "",
		excerptEn: initial?.excerptEn ?? "",
		categoryPt: initial?.categoryPt ?? "",
		categoryEn: initial?.categoryEn ?? "",
		coverImageUrl: initial?.coverImageUrl ?? "",
		status: initial?.status ?? "draft",
		isFeatured: initial?.isFeatured ?? false,
	};
}

// Formulário de uma notícia: secções em painéis, erros junto aos campos e barra de guardar sempre à vista.
export default function PostEditor({
	mode,
	postId,
	initial,
	categories = [],
	details = [],
}: {
	mode: "create" | "edit";
	postId?: string;
	initial?: Partial<PostFormInput>;
	// Categorias já usadas noutras notícias, para sugerir ao escrever.
	categories?: readonly string[];
	// Datas e autoria (só na edição), já formatadas pelo servidor.
	details?: readonly DefinitionItem[];
}) {
	const router = useRouter();
	const [values, setValues] = useState<Values>(() => emptyValues(initial));
	const [bodyPt, setBodyPt] = useState<RichTextDoc | null>(initial?.bodyPt ?? null);
	const [bodyEn, setBodyEn] = useState<RichTextDoc | null>(initial?.bodyEn ?? null);
	const [bodyLocale, setBodyLocale] = useState<"pt" | "en">("pt");
	// Enquanto o endereço não for escrito à mão, acompanha o título (só ao criar).
	const [slugTouched, setSlugTouched] = useState(mode === "edit");
	const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
	const [formError, setFormError] = useState("");
	const [pending, setPending] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [savedAt, setSavedAt] = useState<string | null>(null);
	// O que está gravado: decide a ligação "Ver no site" e o aviso de mudança de endereço.
	const [saved, setSaved] = useState({ slug: initial?.slug ?? "", status: initial?.status ?? "draft" });
	const formRef = useRef<HTMLFormElement>(null);

	// A notícia acabada de criar abre com ?criada=1, que faz o servidor mostrar o aviso
	// "Notícia criada.". O parâmetro sai logo do endereço, sem voltar a pedir a página: o aviso
	// fica à vista até à gravação seguinte (o router.refresh já pede o endereço limpo) e
	// recarregar a página não o repete. O primeiro argumento tem de ser null: um estado com as
	// marcas internas do Next não actualizava o endereço que o router guarda.
	useEffect(() => {
		if (mode !== "edit") return;
		const url = new URL(window.location.href);
		if (!url.searchParams.has("criada")) return;
		url.searchParams.delete("criada");
		window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
	}, [mode]);

	// Sair da página com alterações por guardar pede confirmação ao browser.
	useEffect(() => {
		if (!dirty) return;
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [dirty]);

	function set<K extends keyof Values>(key: K, value: Values[K]) {
		setValues((current) => ({ ...current, [key]: value }));
		setDirty(true);
		setSavedAt(null);
		if (key === "titlePt" || key === "slug" || key === "status") {
			setErrors((current) => ({ ...current, [key]: undefined }));
		}
	}

	function focusField(field: FieldName) {
		const id = field === "body" ? "noticia-corpo" : `noticia-${field}`;
		const element = formRef.current?.querySelector<HTMLElement>(`#${id}`);
		element?.scrollIntoView({ block: "center", behavior: "smooth" });
		element?.focus({ preventScroll: true });
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		setFormError("");

		// Validação no browser: as mesmas regras do servidor, com a mensagem junto ao campo.
		const slug = values.slug.trim();
		const found: Partial<Record<FieldName, string>> = {};
		if (!values.titlePt.trim()) found.titlePt = "Indique o título em português.";
		if (!slug) found.slug = "Indique o endereço da notícia.";
		else if (!SLUG_PATTERN.test(slug) || slug.length > 180) {
			found.slug = "Use só letras minúsculas, números e hífens (por exemplo: nova-parceria-2027).";
		}
		setErrors(found);
		const first = (["titlePt", "slug"] as const).find((field) => found[field]);
		if (first) {
			focusField(first);
			return;
		}

		const input: PostFormInput = { ...values, slug, bodyPt, bodyEn };
		setPending(true);
		const result = mode === "create" ? await createPost(input) : await updatePost(postId!, input);
		setPending(false);

		if (!result.ok) {
			const field = result.field as FieldName | undefined;
			if (field === "titlePt" || field === "slug" || field === "status" || field === "body") {
				setErrors({ [field]: result.error });
				if (field === "body") setBodyLocale("pt");
				focusField(field);
			} else {
				setFormError(result.error);
			}
			return;
		}

		setDirty(false);
		if (mode === "create" && "id" in result) {
			// Continua na página de edição da notícia acabada de criar.
			startNavigation();
			router.push(`/backoffice/noticias/${result.id}?criada=1`);
			return;
		}
		setSaved({ slug, status: values.status });
		setValues((current) => ({ ...current, slug }));
		setSavedAt(clock.format(new Date()));
		router.refresh();
	}

	const publicPath = `/noticias/${values.slug.trim() || "..."}`;
	const statusHelp = statusOptions.find((option) => option.value === values.status)?.help;
	const slugChanged = mode === "edit" && saved.status === "published" && values.slug.trim() !== saved.slug;

	return (
		<form ref={formRef} onSubmit={onSubmit} noValidate className="bo-conteudos-form">
			<div className="bo-grid-aside">
				<div className="bo-stack">
					<Panel title="Título e resumo" description="O que aparece nos cartões da listagem e no topo do artigo.">
						<div className="admin-form-grid">
							<Field label="Título (português)" htmlFor="noticia-titlePt" required error={errors.titlePt}>
								<input
									id="noticia-titlePt"
									className={`admin-input${errors.titlePt ? " admin-input-error" : ""}`}
									value={values.titlePt}
									aria-required
									aria-invalid={errors.titlePt ? true : undefined}
									aria-describedby={errors.titlePt ? "noticia-titlePt-erro" : undefined}
									onChange={(event) => {
										set("titlePt", event.target.value);
										if (!slugTouched) {
											setValues((current) => ({ ...current, slug: slugify(event.target.value) }));
											setErrors((current) => ({ ...current, slug: undefined }));
										}
									}}
								/>
							</Field>
							<Field
								label="Título (inglês)"
								htmlFor="noticia-titleEn"
								hint="Sem ele, a versão inglesa do site mostra o título em português."
							>
								<input
									id="noticia-titleEn"
									className="admin-input"
									lang="en"
									value={values.titleEn}
									aria-describedby="noticia-titleEn-ajuda"
									onChange={(event) => set("titleEn", event.target.value)}
								/>
							</Field>
							<Field
								label="Resumo (português)"
								htmlFor="noticia-excerptPt"
								hint="Uma ou duas frases para o cartão da listagem."
							>
								<textarea
									id="noticia-excerptPt"
									className="admin-input"
									rows={3}
									value={values.excerptPt}
									aria-describedby="noticia-excerptPt-ajuda"
									onChange={(event) => set("excerptPt", event.target.value)}
								/>
							</Field>
							<Field label="Resumo (inglês)" htmlFor="noticia-excerptEn">
								<textarea
									id="noticia-excerptEn"
									className="admin-input"
									lang="en"
									rows={3}
									value={values.excerptEn}
									onChange={(event) => set("excerptEn", event.target.value)}
								/>
							</Field>
						</div>
					</Panel>

					<Panel
						title="Texto da notícia"
						description={
							bodyLocale === "pt"
								? "A versão portuguesa é a principal."
								: "Se a versão inglesa ficar vazia, o site mostra o texto em português."
						}
						actions={
							<div className="bo-segmented" role="group" aria-label="Idioma do texto">
								<button
									type="button"
									className={bodyLocale === "pt" ? "is-active" : undefined}
									aria-pressed={bodyLocale === "pt"}
									onClick={() => setBodyLocale("pt")}
								>
									Português
								</button>
								<button
									type="button"
									className={bodyLocale === "en" ? "is-active" : undefined}
									aria-pressed={bodyLocale === "en"}
									onClick={() => setBodyLocale("en")}
								>
									Inglês
								</button>
							</div>
						}
					>
						<div id="noticia-corpo" tabIndex={-1} className="bo-conteudos-rte">
							{errors.body ? (
								<Alert tone="danger" className="bo-conteudos-rte-error">
									{errors.body}
								</Alert>
							) : null}
							{/* Os dois editores ficam montados: mudar de idioma não perde o que foi escrito. */}
							<div hidden={bodyLocale !== "pt"}>
								<RichTextEditor
									value={bodyPt}
									onChange={(doc) => {
										setBodyPt(doc);
										setDirty(true);
										setSavedAt(null);
										setErrors((current) => ({ ...current, body: undefined }));
									}}
									placeholder="Escreva aqui o texto da notícia…"
								/>
							</div>
							<div hidden={bodyLocale !== "en"} lang="en">
								<RichTextEditor
									value={bodyEn}
									onChange={(doc) => {
										setBodyEn(doc);
										setDirty(true);
										setSavedAt(null);
										setErrors((current) => ({ ...current, body: undefined }));
									}}
									placeholder="Write the English version here…"
								/>
							</div>
						</div>
					</Panel>
				</div>

				<div className="bo-stack">
					<Panel title="Publicação">
						<div className="admin-form-stack">
							<Field label="Estado" htmlFor="noticia-status" hint={statusHelp} error={errors.status}>
								<select
									id="noticia-status"
									className={`admin-input form-select${errors.status ? " admin-input-error" : ""}`}
									value={values.status}
									aria-invalid={errors.status ? true : undefined}
									aria-describedby={errors.status ? "noticia-status-erro" : "noticia-status-ajuda"}
									onChange={(event) => set("status", event.target.value as ContentStatus)}
								>
									{statusOptions.map((option) => (
										<option key={option.value} value={option.value}>
											{option.label}
										</option>
									))}
								</select>
							</Field>
							<label className="admin-check-row">
								<input
									className="form-check-input"
									type="checkbox"
									checked={values.isFeatured}
									onChange={(event) => set("isFeatured", event.target.checked)}
								/>
								Em destaque (aparece primeiro na listagem)
							</label>
							{details.length ? <DefinitionList items={details} className="bo-form-section" /> : null}
						</div>
					</Panel>

					<Panel title="Endereço e categoria">
						<div className="admin-form-stack">
							<Field
								label="Endereço"
								htmlFor="noticia-slug"
								required
								error={errors.slug}
								hint={
									slugChanged ? (
										<span className="bo-conteudos-warning-text">
											A notícia está publicada: as ligações para o endereço actual ({`/noticias/${saved.slug}`})
											deixam de funcionar.
										</span>
									) : (
										<>
											No site: <span className="bo-conteudos-path">{publicPath}</span>
										</>
									)
								}
							>
								<input
									id="noticia-slug"
									className={`admin-input${errors.slug ? " admin-input-error" : ""}`}
									value={values.slug}
									maxLength={180}
									spellCheck={false}
									autoCapitalize="none"
									aria-required
									aria-invalid={errors.slug ? true : undefined}
									aria-describedby={errors.slug ? "noticia-slug-erro" : "noticia-slug-ajuda"}
									onChange={(event) => {
										setSlugTouched(true);
										set("slug", event.target.value);
									}}
								/>
							</Field>
							<Field
								label="Categoria (português)"
								htmlFor="noticia-categoryPt"
								hint="Texto livre. Use uma categoria que já exista para as notícias ficarem agrupadas."
							>
								<input
									id="noticia-categoryPt"
									className="admin-input"
									list="noticia-categorias"
									value={values.categoryPt}
									aria-describedby="noticia-categoryPt-ajuda"
									onChange={(event) => set("categoryPt", event.target.value)}
								/>
								<datalist id="noticia-categorias">
									{categories.map((category) => (
										<option key={category} value={category} />
									))}
								</datalist>
							</Field>
							<Field label="Categoria (inglês)" htmlFor="noticia-categoryEn">
								<input
									id="noticia-categoryEn"
									className="admin-input"
									lang="en"
									value={values.categoryEn}
									onChange={(event) => set("categoryEn", event.target.value)}
								/>
							</Field>
						</div>
					</Panel>

					<Panel title="Imagem de capa" description="Aparece no cartão da listagem e no topo do artigo.">
						<MediaField
							label="Imagem"
							value={values.coverImageUrl}
							onChange={(url) => set("coverImageUrl", url)}
						/>
					</Panel>
				</div>
			</div>

			<div className="bo-conteudos-savebar">
				<div className="bo-conteudos-savebar-status" role="status" aria-live="polite">
					{formError ? (
						<span className="is-danger">
							<i className="ph ph-warning-circle" aria-hidden />
							{formError}
						</span>
					) : pending ? (
						<span>A guardar…</span>
					) : savedAt ? (
						<span className="is-success">
							<i className="ph ph-check-circle" aria-hidden />
							Alterações guardadas às {savedAt}.
							{saved.status === "published" ? (
								<>
									{" "}
									<Link href={`/noticias/${saved.slug}`} target="_blank" rel="noopener noreferrer">
										Ver no site
									</Link>
								</>
							) : null}
						</span>
					) : dirty ? (
						<span>
							<i className="ph ph-circle-dashed" aria-hidden />
							Há alterações por guardar.
						</span>
					) : mode === "create" ? (
						<span>Os campos com * são obrigatórios.</span>
					) : (
						<span>Sem alterações por guardar.</span>
					)}
				</div>
				<div className="bo-cluster">
					<Link href="/backoffice/noticias" className="admin-btn admin-btn-ghost">
						{dirty ? "Cancelar" : "Voltar à lista"}
					</Link>
					<button type="submit" className="admin-btn admin-btn-primary" disabled={pending}>
						{pending
							? "A guardar…"
							: mode === "create"
								? values.status === "published"
									? "Criar e publicar"
									: "Criar notícia"
								: values.status === "published" && saved.status !== "published"
									? "Guardar e publicar"
									: "Guardar alterações"}
					</button>
				</div>
			</div>
		</form>
	);
}
