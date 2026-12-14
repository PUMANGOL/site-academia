"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import {
	createCategory,
	deleteCategory,
	toggleCategoryActive,
	updateCategory,
	type CategoryFormInput,
} from "@/app/actions/admin/categories";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { useFlash } from "@/app/backoffice/components/inscricoes/flash";
import { Alert, Field } from "@/app/backoffice/components/ui";
import { SLUG_PATTERN, slugify } from "@/lib/content";

// Uma categoria com todos os campos guardados: o formulário de edição parte deles e só
// envia os que mudaram (um campo que não vai na acção mantém o valor guardado).
export type CategoryData = {
	id: string;
	slug: string;
	namePt: string;
	nameEn: string;
	descriptionPt: string;
	descriptionEn: string;
	iconUrl: string;
	imageUrl: string;
	sortOrder: number;
	isActive: boolean;
	// Programas ligados (todos e publicados).
	courses: number;
	published: number;
	// Uma das cinco áreas do catálogo do site (reconhecidas pelo slug).
	isArea: boolean;
};

type FormValues = {
	namePt: string;
	nameEn: string;
	slug: string;
	descriptionPt: string;
	descriptionEn: string;
	iconUrl: string;
	imageUrl: string;
	sortOrder: string;
	isActive: boolean;
};

type FieldName = "namePt" | "slug" | "sortOrder";

const programmes = (count: number) => (count === 1 ? "1 programa" : `${count} programas`);

function initialValues(category: CategoryData | null, nextSortOrder: number): FormValues {
	return {
		namePt: category?.namePt ?? "",
		nameEn: category?.nameEn ?? "",
		slug: category?.slug ?? "",
		descriptionPt: category?.descriptionPt ?? "",
		descriptionEn: category?.descriptionEn ?? "",
		iconUrl: category?.iconUrl ?? "",
		imageUrl: category?.imageUrl ?? "",
		sortOrder: String(category?.sortOrder ?? nextSortOrder),
		isActive: category?.isActive ?? true,
	};
}

// Janela de criar ou editar uma categoria.
function CategoryDialog({
	category,
	nextSortOrder = 0,
	onClose,
}: {
	// null = categoria nova.
	category: CategoryData | null;
	nextSortOrder?: number;
	onClose: () => void;
}) {
	const router = useRouter();
	const flash = useFlash();
	const [pending, startTransition] = useTransition();
	const [values, setValues] = useState<FormValues>(() => initialValues(category, nextSortOrder));
	const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
	const [formError, setFormError] = useState("");
	// Numa categoria nova o slug acompanha o nome até alguém lhe mexer.
	const slugTouched = useRef(category !== null);
	const formId = category ? `categoria-${category.id}` : "categoria-nova";
	const slugLocked = category?.isArea ?? false;

	function set<K extends keyof FormValues>(name: K, value: FormValues[K]) {
		setValues((current) => ({ ...current, [name]: value }));
		if (name === "namePt" || name === "slug" || name === "sortOrder") {
			setErrors((current) => ({ ...current, [name]: undefined }));
		}
	}

	function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setFormError("");

		const found: Partial<Record<FieldName, string>> = {};
		if (!values.namePt.trim()) found.namePt = "Indique o nome em português.";
		const slug = values.slug.trim();
		if (!slug) found.slug = "Indique o identificador.";
		else if (!SLUG_PATTERN.test(slug)) found.slug = "Use só letras minúsculas sem acentos, números e hífens.";
		if (!/^\d{1,6}$/.test(values.sortOrder.trim())) found.sortOrder = "Indique a ordem com um número inteiro (0 ou mais).";
		if (Object.keys(found).length) {
			setErrors(found);
			const first = (["namePt", "slug", "sortOrder"] as const).find((name) => found[name]);
			if (first) document.getElementById(`${formId}-${first}`)?.focus();
			return;
		}

		const sortOrder = Number.parseInt(values.sortOrder.trim(), 10);
		let input: Partial<CategoryFormInput>;
		if (category) {
			// Edição: só seguem os campos que mudaram; os outros ficam como estão guardados.
			input = {};
			const texts = ["namePt", "nameEn", "slug", "descriptionPt", "descriptionEn", "iconUrl", "imageUrl"] as const;
			for (const name of texts) {
				if (values[name].trim() !== category[name]) input[name] = values[name].trim();
			}
			if (sortOrder !== category.sortOrder) input.sortOrder = sortOrder;
			if (values.isActive !== category.isActive) input.isActive = values.isActive;
			if (Object.keys(input).length === 0) {
				onClose();
				flash.show({ tone: "success", message: `Não havia alterações a guardar em «${category.namePt}».` });
				return;
			}
		} else {
			input = {
				slug,
				namePt: values.namePt.trim(),
				nameEn: values.nameEn.trim(),
				descriptionPt: values.descriptionPt.trim(),
				descriptionEn: values.descriptionEn.trim(),
				iconUrl: values.iconUrl.trim(),
				imageUrl: values.imageUrl.trim(),
				sortOrder,
				isActive: values.isActive,
			};
		}

		startTransition(async () => {
			const result = category
				? await updateCategory(category.id, input)
				: await createCategory(input as CategoryFormInput);
			if (!result.ok) {
				if (result.field === "namePt" || result.field === "slug" || result.field === "sortOrder") {
					setErrors({ [result.field]: result.error });
					document.getElementById(`${formId}-${result.field}`)?.focus();
				} else {
					setFormError(result.error);
				}
				return;
			}
			onClose();
			// O nome mostrado é o que ficou gravado (pode ter mudado nesta edição).
			const name = values.namePt.trim();
			flash.show({
				tone: "success",
				message: category ? `Alterações à categoria «${name}» guardadas.` : `Categoria «${name}» criada.`,
			});
			router.refresh();
		});
	}

	const control = (name: FieldName, hasHint = false) => ({
		id: `${formId}-${name}`,
		className: `admin-input${errors[name] ? " admin-input-error" : ""}`,
		"aria-invalid": errors[name] ? true : undefined,
		"aria-describedby": errors[name] ? `${formId}-${name}-erro` : hasHint ? `${formId}-${name}-ajuda` : undefined,
	});

	return (
		<AdminModal
			open
			onClose={() => {
				if (!pending) onClose();
			}}
			title={category ? "Editar categoria" : "Nova categoria"}
			description={category ? category.namePt : "As categorias são as áreas em que os programas se arrumam."}
			size="lg"
			closeOnBackdrop={false}
			footer={
				<>
					<button type="button" className="admin-btn admin-btn-ghost" onClick={onClose} disabled={pending}>
						Cancelar
					</button>
					<button aria-busy={pending || undefined} type="submit" form={formId} className="admin-btn admin-btn-primary" disabled={pending}>
						{pending ? "A guardar…" : category ? "Guardar alterações" : "Criar categoria"}
					</button>
				</>
			}
		>
			<form id={formId} onSubmit={onSubmit} noValidate className="bo-stack-sm">
				<div className="admin-form-grid">
					<Field label="Nome (português)" htmlFor={`${formId}-namePt`} error={errors.namePt} required>
						<input
							{...control("namePt")}
							value={values.namePt}
							onChange={(event) => {
								set("namePt", event.target.value);
								if (!slugTouched.current) set("slug", slugify(event.target.value).slice(0, 120));
							}}
							maxLength={160}
							autoComplete="off"
							required
							data-autofocus
						/>
					</Field>
					<Field
						label="Nome (inglês)"
						htmlFor={`${formId}-nameEn`}
						hint={category ? undefined : "Se ficar vazio, usa-se o nome em português."}
					>
						<input
							id={`${formId}-nameEn`}
							className="admin-input"
							value={values.nameEn}
							onChange={(event) => set("nameEn", event.target.value)}
							maxLength={160}
							autoComplete="off"
							aria-describedby={category ? undefined : `${formId}-nameEn-ajuda`}
						/>
					</Field>
					<Field
						label="Identificador nos endereços"
						htmlFor={`${formId}-slug`}
						error={errors.slug}
						hint={
							slugLocked
								? "É uma das áreas do catálogo do site, reconhecida por este identificador: não pode ser alterado."
								: "Identificador da categoria nos endereços: letras minúsculas, números e hífens."
						}
						required
					>
						<input
							{...control("slug", true)}
							value={values.slug}
							onChange={(event) => {
								slugTouched.current = true;
								set("slug", event.target.value);
							}}
							maxLength={120}
							autoComplete="off"
							spellCheck={false}
							required
							disabled={slugLocked}
						/>
					</Field>
					<Field
						label="Ordem"
						htmlFor={`${formId}-sortOrder`}
						error={errors.sortOrder}
						hint="As categorias aparecem por esta ordem, da menor para a maior."
					>
						<input
							{...control("sortOrder", true)}
							value={values.sortOrder}
							onChange={(event) => set("sortOrder", event.target.value)}
							inputMode="numeric"
							autoComplete="off"
						/>
					</Field>
					<Field label="Descrição (português)" htmlFor={`${formId}-descriptionPt`}>
						<textarea
							id={`${formId}-descriptionPt`}
							className="admin-input"
							rows={3}
							value={values.descriptionPt}
							onChange={(event) => set("descriptionPt", event.target.value)}
							maxLength={2000}
						/>
					</Field>
					<Field label="Descrição (inglês)" htmlFor={`${formId}-descriptionEn`}>
						<textarea
							id={`${formId}-descriptionEn`}
							className="admin-input"
							rows={3}
							value={values.descriptionEn}
							onChange={(event) => set("descriptionEn", event.target.value)}
							maxLength={2000}
						/>
					</Field>
					<Field label="Endereço do ícone" htmlFor={`${formId}-iconUrl`} hint="Opcional.">
						<input
							id={`${formId}-iconUrl`}
							className="admin-input"
							value={values.iconUrl}
							onChange={(event) => set("iconUrl", event.target.value)}
							placeholder="/media/… ou https://…"
							maxLength={500}
							autoComplete="off"
							spellCheck={false}
							aria-describedby={`${formId}-iconUrl-ajuda`}
						/>
					</Field>
					<Field label="Endereço da imagem" htmlFor={`${formId}-imageUrl`} hint="Opcional.">
						<input
							id={`${formId}-imageUrl`}
							className="admin-input"
							value={values.imageUrl}
							onChange={(event) => set("imageUrl", event.target.value)}
							placeholder="/media/… ou https://…"
							maxLength={500}
							autoComplete="off"
							spellCheck={false}
							aria-describedby={`${formId}-imageUrl-ajuda`}
						/>
					</Field>
				</div>

				<label className="bo-switch">
					<input
						type="checkbox"
						role="switch"
						checked={values.isActive}
						onChange={(event) => set("isActive", event.target.checked)}
					/>
					Activa: pode ser escolhida ao criar ou editar programas
				</label>

				{formError ? <Alert tone="danger">{formError}</Alert> : null}
			</form>
		</AdminModal>
	);
}

// Botão "Nova categoria" do cabeçalho da página.
export function CategoryCreateButton({ nextSortOrder }: { nextSortOrder: number }) {
	const [open, setOpen] = useState(false);

	return (
		<>
			<button type="button" className="admin-btn admin-btn-primary" onClick={() => setOpen(true)}>
				<i className="ph ph-plus" aria-hidden />
				Nova categoria
			</button>
			{open ? <CategoryDialog category={null} nextSortOrder={nextSortOrder} onClose={() => setOpen(false)} /> : null}
		</>
	);
}

type Confirm = "deactivate" | "delete" | null;

// Acções de uma linha: editar, activar ou desactivar e eliminar (só quando é seguro).
export function CategoryActions({ category }: { category: CategoryData }) {
	const router = useRouter();
	const flash = useFlash();
	const [pending, startTransition] = useTransition();
	const [editing, setEditing] = useState(false);
	const [confirm, setConfirm] = useState<Confirm>(null);
	const [modalError, setModalError] = useState("");
	const [rowError, setRowError] = useState("");

	function closeConfirm() {
		if (pending) return;
		setConfirm(null);
		setModalError("");
	}

	function setActive(active: boolean, fromModal: boolean) {
		setRowError("");
		setModalError("");
		startTransition(async () => {
			const result = await toggleCategoryActive(category.id, active);
			if (!result.ok) {
				if (fromModal) setModalError(result.error);
				else setRowError(result.error);
				return;
			}
			setConfirm(null);
			flash.show({
				tone: "success",
				message: active ? `Categoria «${category.namePt}» activada.` : `Categoria «${category.namePt}» desactivada.`,
			});
			router.refresh();
		});
	}

	function remove() {
		setModalError("");
		startTransition(async () => {
			const result = await deleteCategory(category.id);
			if (!result.ok) {
				setModalError(result.error);
				return;
			}
			setConfirm(null);
			// A linha (e o botão que abriu a confirmação) desaparece: o foco vai para o aviso.
			flash.show({ tone: "success", message: `Categoria «${category.namePt}» eliminada.`, focus: true });
			router.refresh();
		});
	}

	// Eliminar só é seguro numa categoria sem programas e que não seja uma área do catálogo.
	const deleteBlocked = category.isArea
		? "É uma das cinco áreas do catálogo do site: o filtro por área e as capas gráficas dos programas dependem dela."
		: category.courses > 0
			? `Tem ${programmes(category.courses)} (${category.published === 1 ? "1 publicado" : `${category.published} publicados`}). Eliminá-la deixava esses programas sem esta área.`
			: null;

	return (
		<div className="bo-programas-actions is-row">
			<div className="bo-programas-actions-buttons">
				<button
					type="button"
					className="admin-btn admin-btn-outline admin-btn-sm"
					onClick={() => setEditing(true)}
					aria-label={`Editar ${category.namePt}`}
				>
					Editar
				</button>
				<AdminDropdown
					label={`Mais acções para ${category.namePt}`}
					trigger={
						<button
							type="button"
							className="admin-btn admin-btn-ghost admin-btn-icon admin-btn-sm"
							aria-label={`Mais acções para ${category.namePt}`}
							aria-busy={pending || undefined}
						>
							<i className="ph ph-dots-three-outline" aria-hidden />
						</button>
					}
				>
					<AdminDropdownItem href={`/backoffice/cursos?area=${category.slug}`}>
						<i className="ph ph-graduation-cap" aria-hidden />
						Ver programas
					</AdminDropdownItem>
					{category.isActive ? (
						<AdminDropdownItem onSelect={() => setConfirm("deactivate")} disabled={pending}>
							<i className="ph ph-eye-slash" aria-hidden />
							Desactivar
						</AdminDropdownItem>
					) : (
						<AdminDropdownItem onSelect={() => setActive(true, false)} disabled={pending}>
							<i className="ph ph-eye" aria-hidden />
							Activar
						</AdminDropdownItem>
					)}
					<AdminDropdownSeparator />
					<AdminDropdownItem danger onSelect={() => setConfirm("delete")} disabled={pending}>
						<i className="ph ph-trash" aria-hidden />
						Eliminar
					</AdminDropdownItem>
				</AdminDropdown>
			</div>

			{rowError ? (
				<p className="bo-programas-actions-feedback is-danger" role="alert">
					<i className="ph ph-warning-circle" aria-hidden />
					{rowError}
				</p>
			) : null}

			{editing ? <CategoryDialog category={category} onClose={() => setEditing(false)} /> : null}

			<AdminModal
				open={confirm === "deactivate"}
				onClose={closeConfirm}
				title="Desactivar a categoria?"
				description={category.namePt}
				size="sm"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-ghost" onClick={closeConfirm} disabled={pending}>
							Cancelar
						</button>
						<button
							aria-busy={pending || undefined}
							type="button"
							className="admin-btn admin-btn-primary"
							onClick={() => setActive(false, true)}
							disabled={pending}
						>
							{pending ? "A desactivar…" : "Desactivar"}
						</button>
					</>
				}
			>
				<p>
					A categoria deixa de poder ser escolhida ao criar ou editar programas.
					{category.courses > 0
						? ` ${category.courses === 1 ? "O programa que já a tem mantém-na" : `Os ${category.courses} programas que já a têm mantêm-na`}.`
						: ""}{" "}
					Pode voltar a activá-la quando quiser.
				</p>
				{modalError ? <Alert tone="danger">{modalError}</Alert> : null}
			</AdminModal>

			<AdminModal
				open={confirm === "delete"}
				onClose={closeConfirm}
				title={deleteBlocked ? "Esta categoria não pode ser eliminada" : "Eliminar a categoria?"}
				description={category.namePt}
				size="sm"
				footer={
					deleteBlocked ? (
						<>
							{category.courses > 0 ? (
								<Link href={`/backoffice/cursos?area=${category.slug}`} className="admin-btn admin-btn-ghost">
									Ver os programas
								</Link>
							) : null}
							<button type="button" className="admin-btn admin-btn-primary" onClick={closeConfirm}>
								Fechar
							</button>
						</>
					) : (
						<>
							<button type="button" className="admin-btn admin-btn-ghost" onClick={closeConfirm} disabled={pending}>
								Cancelar
							</button>
							<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>
								{pending ? "A eliminar…" : "Eliminar"}
							</button>
						</>
					)
				}
			>
				{deleteBlocked ? (
					<p>
						{deleteBlocked}
						{category.isActive ? " Se já não a quer usar, desactive-a." : ""}
					</p>
				) : (
					<p>A categoria não tem programas ligados. Esta acção não pode ser desfeita.</p>
				)}
				{modalError ? <Alert tone="danger">{modalError}</Alert> : null}
			</AdminModal>
		</div>
	);
}
