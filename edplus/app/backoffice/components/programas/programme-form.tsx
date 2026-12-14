"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createCourse, updateCourse, type CourseFormInput } from "@/app/actions/admin/courses";
import { queueFlash } from "@/app/backoffice/components/inscricoes/flash";
import MediaField from "@/app/backoffice/components/media-field";
import { Alert, Field, Panel, startNavigation, usePermissions } from "@/app/backoffice/components/ui";
import type { AudienceLevel, CourseModality, CourseStatus, OfferType, SkillLevel } from "@/db/schema/types";
import { SLUG_PATTERN, slugify } from "@/lib/content";
import { hasOwnPhoto } from "@/lib/programme-meta";
import {
	AUDIENCE_LEVEL_HINT,
	AUDIENCE_LEVEL_LABEL,
	COURSE_STATUS_LABEL,
	MODALITY_LABEL,
	OFFER_TYPE_LABEL,
	SKILL_LEVEL_LABEL,
	enrolledLabel,
} from "./meta";

type Option = { id: string; label: string };

// Confirmação mostrada na página do programa acabado de criar, conforme o estado escolhido.
const CREATED_TEXT: Record<CourseStatus, string> = {
	// O rascunho já tem a nota "só aparece no site depois de publicado" no Resumo: não se repete.
	draft: "Programa criado como rascunho.",
	published: "Programa criado e publicado: já aparece no catálogo do site.",
	archived: "Programa criado e arquivado: não aparece no site.",
};

// Valores do formulário tal como estão nos campos (números ainda em texto).
type Values = {
	titlePt: string;
	titleEn: string;
	slug: string;
	excerptPt: string;
	excerptEn: string;
	offerType: OfferType;
	audienceLevels: AudienceLevel[];
	skillLevel: SkillLevel;
	categoryIds: string[];
	descriptionPt: string;
	descriptionEn: string;
	objectivesPt: string;
	objectivesEn: string;
	modality: CourseModality;
	durationHours: string;
	startDate: string;
	endDate: string;
	seats: string;
	instructorIds: string[];
	status: CourseStatus;
	isFeatured: boolean;
	price: string;
	isFree: boolean;
	imageUrl: string;
};

type FieldName = keyof Values;
type Errors = Partial<Record<FieldName, string>>;

// Ordem dos campos no ecrã: o primeiro com erro recebe o foco.
const FIELD_ORDER: FieldName[] = [
	"titlePt",
	"titleEn",
	"slug",
	"excerptPt",
	"excerptEn",
	"offerType",
	"audienceLevels",
	"skillLevel",
	"categoryIds",
	"descriptionPt",
	"descriptionEn",
	"objectivesPt",
	"objectivesEn",
	"modality",
	"durationHours",
	"startDate",
	"endDate",
	"seats",
	"instructorIds",
	"status",
	"isFeatured",
	"price",
	"isFree",
	"imageUrl",
];

const AUDIENCE_LEVELS: AudienceLevel[] = ["decide", "manage", "execute"];
const OFFER_TYPES: OfferType[] = ["executive", "technical"];
const SKILL_LEVELS: SkillLevel[] = ["beginner", "intermediate", "advanced"];
const MODALITIES: CourseModality[] = ["in_person", "online"];
const STATUSES: CourseStatus[] = ["draft", "published", "archived"];

// Capa genérica gravada quando o programa não tem fotografia própria: o catálogo
// mostra então a capa gráfica da área (ver hasOwnPhoto em lib/programme-meta.ts).
const GENERIC_COVER = "/assets/img/courses/1.jpg";

const PRICE_PATTERN = /^\d{1,10}([.,]\d{1,2})?$/;
const DURATION_PATTERN = /^\d+([.,]\d+)?$/;

const fieldId = (name: FieldName) => `programa-${name}`;

// "150000.00" -> "150000"; "150000.50" -> "150000,50".
function priceText(price: string | undefined): string {
	if (!price) return "";
	const [whole, cents = ""] = price.split(".");
	const trimmed = cents.replace(/0+$/, "");
	if (!trimmed) return whole === "0" ? "" : whole;
	return `${whole},${cents.padEnd(2, "0").slice(0, 2)}`;
}

function toValues(initial: Partial<CourseFormInput> | undefined): Values {
	return {
		titlePt: initial?.titlePt ?? "",
		titleEn: initial?.titleEn ?? "",
		slug: initial?.slug ?? "",
		excerptPt: initial?.excerptPt ?? "",
		excerptEn: initial?.excerptEn ?? "",
		offerType: initial?.offerType ?? "technical",
		audienceLevels: initial?.audienceLevels ?? [],
		skillLevel: initial?.skillLevel ?? "beginner",
		categoryIds: initial?.categoryIds ?? [],
		descriptionPt: initial?.descriptionPt ?? "",
		descriptionEn: initial?.descriptionEn ?? "",
		objectivesPt: initial?.objectivesPt ?? "",
		objectivesEn: initial?.objectivesEn ?? "",
		modality: initial?.modality ?? "in_person",
		durationHours:
			initial?.durationHours == null ? "" : String(Math.round(initial.durationHours * 100) / 100).replace(".", ","),
		startDate: initial?.startDate ?? "",
		endDate: initial?.endDate ?? "",
		seats: initial?.seats == null ? "" : String(initial.seats),
		instructorIds: initial?.instructorIds ?? [],
		status: initial?.status ?? "draft",
		isFeatured: initial?.isFeatured ?? false,
		price: priceText(initial?.price),
		isFree: initial?.isFree ?? false,
		// Uma capa genérica do modelo não é fotografia do programa: o campo fica vazio.
		imageUrl: hasOwnPhoto(initial?.imageUrl) ? (initial?.imageUrl ?? "") : "",
	};
}

// Validação no browser, com as mesmas regras da acção do servidor (que volta a validar).
function validate(values: Values): Errors {
	const errors: Errors = {};
	if (!values.titlePt.trim()) errors.titlePt = "Indique o título em português.";
	const slug = values.slug.trim();
	if (!slug) errors.slug = "Indique o endereço do programa no site.";
	else if (!SLUG_PATTERN.test(slug) || slug.length > 180) {
		errors.slug = "Use só letras minúsculas sem acentos, números e hífens (ex.: lideranca-de-equipas).";
	}

	const duration = values.durationHours.trim();
	if (duration) {
		const hours = Number(duration.replace(",", "."));
		if (!DURATION_PATTERN.test(duration) || !(hours > 0) || hours > 10000) {
			errors.durationHours = "Indique uma duração em horas maior que zero (ex.: 16 ou 1,5), ou deixe o campo vazio.";
		}
	}

	if (values.endDate && !values.startDate) errors.startDate = "Indique também a data de início.";
	if (values.startDate && values.endDate && values.endDate < values.startDate) {
		errors.endDate = "A data de fim não pode ser anterior à data de início.";
	}

	const seats = values.seats.trim();
	if (seats && !/^\d{1,6}$/.test(seats)) {
		errors.seats = "Indique um número inteiro de vagas, ou deixe o campo vazio.";
	}

	const price = values.price.replace(/\s/g, "");
	if (!values.isFree && price && !PRICE_PATTERN.test(price)) {
		errors.price = "Indique um preço igual ou superior a zero, com duas casas decimais no máximo (ex.: 150000 ou 150000,50).";
	}
	return errors;
}

function toInput(values: Values, storedImage: string | undefined): CourseFormInput {
	const duration = values.durationHours.trim().replace(",", ".");
	const seats = values.seats.trim();
	return {
		slug: values.slug.trim(),
		titlePt: values.titlePt,
		titleEn: values.titleEn,
		excerptPt: values.excerptPt,
		excerptEn: values.excerptEn,
		descriptionPt: values.descriptionPt,
		descriptionEn: values.descriptionEn,
		objectivesPt: values.objectivesPt,
		objectivesEn: values.objectivesEn,
		// Sem fotografia própria mantém-se a capa que já estava (ou a genérica, num programa novo).
		imageUrl: values.imageUrl.trim() || (storedImage && !hasOwnPhoto(storedImage) ? storedImage : GENERIC_COVER),
		// Um programa gratuito guarda o preço que já tinha escrito (não se aplica enquanto for gratuito).
		price: PRICE_PATTERN.test(values.price.replace(/\s/g, "")) ? values.price.replace(/\s/g, "") : "",
		skillLevel: values.skillLevel,
		offerType: values.offerType,
		audienceLevels: values.audienceLevels,
		status: values.status,
		instructorIds: values.instructorIds,
		modality: values.modality,
		durationHours: duration === "" ? null : Number(duration),
		startDate: values.startDate || null,
		endDate: values.endDate || null,
		categoryIds: values.categoryIds,
		isFeatured: values.isFeatured,
		isFree: values.isFree,
		seats: seats === "" ? null : Number.parseInt(seats, 10),
	};
}

function isFieldName(value: string | undefined): value is FieldName {
	return !!value && (FIELD_ORDER as string[]).includes(value);
}

// Formulário de um programa (criar e editar), em secções com título, erros junto aos
// campos, barra de gravação sempre à vista e aviso ao sair com alterações por guardar.
export default function ProgrammeForm({
	mode,
	courseId,
	initial,
	enrolledCount,
	instructors,
	categories,
}: {
	mode: "create" | "edit";
	courseId?: string;
	initial?: Partial<CourseFormInput>;
	enrolledCount?: number;
	instructors: Option[];
	categories: Option[];
}) {
	const router = useRouter();
	const { can } = usePermissions();
	const [values, setValues] = useState<Values>(() => toValues(initial));
	// Último estado gravado: é com ele que se decide se há alterações por guardar.
	const [saved, setSaved] = useState<Values>(() => toValues(initial));
	const [errors, setErrors] = useState<Errors>({});
	const [formError, setFormError] = useState("");
	const [savedAt, setSavedAt] = useState("");
	const [pending, setPending] = useState(false);
	// Num programa novo o endereço acompanha o título até alguém lhe mexer.
	const slugTouched = useRef(mode === "edit");
	const leaving = useRef(false);

	// O estado também muda fora do formulário (publicar ou arquivar noutro sítio, por outra
	// pessoa): quando chega um estado novo do servidor, o campo acompanha-o, para que guardar
	// o formulário não desfaça essa mudança sem ninguém dar por isso.
	const [serverStatus, setServerStatus] = useState(initial?.status);
	if (initial?.status && initial.status !== serverStatus) {
		const status = initial.status;
		setServerStatus(status);
		setValues((current) => ({ ...current, status }));
		setSaved((current) => ({ ...current, status }));
	}

	const dirty = useMemo(() => JSON.stringify(values) !== JSON.stringify(saved), [values, saved]);
	const errorCount = Object.keys(errors).length;
	const cancelHref = mode === "edit" && courseId ? `/backoffice/cursos/${courseId}` : "/backoffice/cursos";

	// Aviso ao sair com alterações por guardar: fechar ou recarregar a página (beforeunload)
	// e ligações dentro do backoffice (clique interceptado antes do router).
	useEffect(() => {
		if (!dirty) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			if (leaving.current) return;
			event.preventDefault();
			event.returnValue = "";
		};
		const onClick = (event: MouseEvent) => {
			if (leaving.current || event.defaultPrevented || event.button !== 0) return;
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
			const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
			if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
			const url = new URL(anchor.href, window.location.href);
			if (url.pathname === window.location.pathname && url.search === window.location.search) return;
			if (window.confirm("Tem alterações por guardar. Quer sair sem as guardar?")) {
				leaving.current = true;
				return;
			}
			event.preventDefault();
			event.stopPropagation();
		};
		window.addEventListener("beforeunload", onBeforeUnload);
		document.addEventListener("click", onClick, true);
		return () => {
			window.removeEventListener("beforeunload", onBeforeUnload);
			document.removeEventListener("click", onClick, true);
		};
	}, [dirty]);

	function set<K extends FieldName>(name: K, value: Values[K]) {
		setValues((current) => ({ ...current, [name]: value }));
		setSavedAt("");
		// O erro de um campo sai assim que o campo muda.
		setErrors((current) => {
			if (!current[name]) return current;
			const next = { ...current };
			delete next[name];
			return next;
		});
	}

	function toggle<K extends "audienceLevels" | "categoryIds" | "instructorIds">(name: K, item: Values[K][number]) {
		const list = values[name] as string[];
		const next = list.includes(item) ? list.filter((value) => value !== item) : [...list, item];
		set(name, next as Values[K]);
	}

	function focusField(name: FieldName) {
		const element = document.getElementById(fieldId(name));
		if (!element) return;
		element.scrollIntoView({ block: "center" });
		const target = element.matches("input, select, textarea")
			? element
			: (element.querySelector<HTMLElement>("input, select, textarea") ?? element);
		target.focus({ preventScroll: true });
	}

	function showErrors(next: Errors) {
		setErrors(next);
		const first = FIELD_ORDER.find((name) => next[name]);
		if (first) requestAnimationFrame(() => focusField(first));
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		setFormError("");
		setSavedAt("");

		const found = validate(values);
		if (Object.keys(found).length) {
			showErrors(found);
			return;
		}

		setPending(true);
		const input = toInput(values, initial?.imageUrl);
		const result = mode === "create" ? await createCourse(input) : await updateCourse(courseId!, input);
		setPending(false);

		if (!result.ok) {
			// A acção diz a que campo o erro pertence (slug repetido, por exemplo).
			if (isFieldName(result.field)) showErrors({ [result.field]: result.error });
			else setFormError(result.error);
			return;
		}

		if (mode === "create" && "id" in result) {
			leaving.current = true;
			// A confirmação segue para a página do programa (o formulário desaparece com a navegação).
			const target = `/backoffice/cursos/${result.id}`;
			queueFlash(target, { tone: "success", message: CREATED_TEXT[values.status], focus: true });
			startNavigation();
			router.push(target);
			return;
		}

		setSaved(values);
		setSavedAt(new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Luanda" }).format(new Date()));
		router.refresh();
	}

	// Atributos comuns de um campo de texto: id, erro e ligação à ajuda ou ao erro.
	const control = (name: FieldName, hasHint = false) => ({
		id: fieldId(name),
		name,
		className: `admin-input${errors[name] ? " admin-input-error" : ""}`,
		"aria-invalid": errors[name] ? true : undefined,
		"aria-describedby": errors[name] ? `${fieldId(name)}-erro` : hasHint ? `${fieldId(name)}-ajuda` : undefined,
	});

	const text = (name: "titlePt" | "titleEn" | "slug" | "durationHours" | "seats" | "price" | "startDate" | "endDate") => ({
		value: values[name],
		onChange: (event: { target: { value: string } }) => set(name, event.target.value),
	});

	const area = (
		name: "excerptPt" | "excerptEn" | "descriptionPt" | "descriptionEn" | "objectivesPt" | "objectivesEn",
		rows: number,
		hasHint = false
	) => ({
		...control(name, hasHint),
		rows,
		value: values[name],
		onChange: (event: { target: { value: string } }) => set(name, event.target.value),
	});

	const seatsNumber = /^\d+$/.test(values.seats.trim()) ? Number.parseInt(values.seats.trim(), 10) : null;
	const seatsHint: ReactNode =
		enrolledCount === undefined
			? "Deixe vazio se não houver limite de vagas."
			: seatsNumber === null
				? `${enrolledLabel(enrolledCount)}. Deixe vazio se não houver limite de vagas.`
				: seatsNumber < enrolledCount
					? `Atenção: já há ${enrolledLabel(enrolledCount)}, mais do que as vagas indicadas.`
					: seatsNumber === enrolledCount
						? `${enrolledLabel(enrolledCount)}: com este número a edição fica esgotada.`
						: `${enrolledLabel(enrolledCount)}; ficam ${seatsNumber - enrolledCount} vagas livres.`;

	const mainInstructor = instructors.find((option) => option.id === values.instructorIds[0]);
	const canUpload = can("content.manage");

	return (
		<form onSubmit={onSubmit} noValidate className="bo-programas-form">
			<div className="bo-grid-aside">
				<div className="bo-stack">
					<Panel
						title="Identificação"
						description="O nome do programa e o texto curto que aparece nos cartões do catálogo."
					>
						<div className="admin-form-grid">
							<Field label="Título (português)" htmlFor={fieldId("titlePt")} error={errors.titlePt} required>
								<input
									{...control("titlePt")}
									{...text("titlePt")}
									onChange={(event) => {
										const title = event.target.value;
										set("titlePt", title);
										if (!slugTouched.current) set("slug", slugify(title));
									}}
									maxLength={200}
									autoComplete="off"
									required
								/>
							</Field>
							<Field
								label="Título (inglês)"
								htmlFor={fieldId("titleEn")}
								error={errors.titleEn}
								hint="Se ficar vazio, a versão inglesa do site mostra o título em português."
							>
								<input {...control("titleEn", true)} {...text("titleEn")} maxLength={200} autoComplete="off" />
							</Field>
							<Field
								label="Endereço no site"
								htmlFor={fieldId("slug")}
								error={errors.slug}
								hint={
									mode === "edit"
										? `A página do programa fica em /courses/${values.slug || "…"}. Mudar o endereço quebra as ligações já partilhadas.`
										: `A página do programa fica em /courses/${values.slug || "…"}.`
								}
								required
								className="admin-form-grid-span-all"
							>
								<input
									{...control("slug", true)}
									value={values.slug}
									onChange={(event) => {
										slugTouched.current = true;
										set("slug", event.target.value);
									}}
									maxLength={180}
									autoComplete="off"
									spellCheck={false}
									required
								/>
							</Field>
							<Field
								label="Resumo (português)"
								htmlFor={fieldId("excerptPt")}
								error={errors.excerptPt}
								hint="Uma ou duas frases para os cartões do catálogo."
							>
								<textarea {...area("excerptPt", 3, true)} />
							</Field>
							<Field label="Resumo (inglês)" htmlFor={fieldId("excerptEn")} error={errors.excerptEn}>
								<textarea {...area("excerptEn", 3)} />
							</Field>
						</div>
					</Panel>

					<Panel
						title="Classificação"
						description="Arruma o programa no catálogo: decide a ficha, os filtros e as áreas em que aparece."
					>
						<div className="admin-form-grid">
							<Field
								label="Tipo de oferta"
								htmlFor={fieldId("offerType")}
								error={errors.offerType}
								hint="Define a ficha e a acção principal no site: brochura ou inscrição."
							>
								<select
									{...control("offerType", true)}
									className={`${control("offerType").className} form-select`}
									value={values.offerType}
									onChange={(event) => set("offerType", event.target.value as OfferType)}
								>
									{OFFER_TYPES.map((value) => (
										<option key={value} value={value}>
											{OFFER_TYPE_LABEL[value]}
										</option>
									))}
								</select>
							</Field>
							<Field label="Nível de conhecimentos" htmlFor={fieldId("skillLevel")} error={errors.skillLevel}>
								<select
									{...control("skillLevel")}
									className={`${control("skillLevel").className} form-select`}
									value={values.skillLevel}
									onChange={(event) => set("skillLevel", event.target.value as SkillLevel)}
								>
									{SKILL_LEVELS.map((value) => (
										<option key={value} value={value}>
											{SKILL_LEVEL_LABEL[value]}
										</option>
									))}
								</select>
							</Field>

							<fieldset
								id={fieldId("audienceLevels")}
								className="bo-programas-group admin-form-grid-span-all"
								tabIndex={-1}
								aria-describedby={
									errors.audienceLevels ? `${fieldId("audienceLevels")}-erro` : `${fieldId("audienceLevels")}-ajuda`
								}
							>
								<legend className="admin-label">Para quem é (nível de responsabilidade)</legend>
								<div className="bo-programas-options">
									{AUDIENCE_LEVELS.map((level) => (
										<label key={level} className="bo-programas-option">
											<input
												type="checkbox"
												className="form-check-input"
												checked={values.audienceLevels.includes(level)}
												onChange={() => toggle("audienceLevels", level)}
											/>
											<span>
												<strong>{AUDIENCE_LEVEL_LABEL[level]}</strong>
												<span>{AUDIENCE_LEVEL_HINT[level]}</span>
											</span>
										</label>
									))}
								</div>
								<GroupNote
									id={fieldId("audienceLevels")}
									error={errors.audienceLevels}
									hint="Usado nos filtros do catálogo e na página inicial. Pode escolher mais de um."
								/>
							</fieldset>

							<fieldset
								id={fieldId("categoryIds")}
								className="bo-programas-group admin-form-grid-span-all"
								tabIndex={-1}
								aria-describedby={
									errors.categoryIds ? `${fieldId("categoryIds")}-erro` : `${fieldId("categoryIds")}-ajuda`
								}
							>
								<legend className="admin-label">Áreas (categorias)</legend>
								{categories.length === 0 ? (
									<p className="admin-help">
										Ainda não há categorias activas. Crie-as em{" "}
										<Link href="/backoffice/categorias">Categorias</Link>.
									</p>
								) : (
									<div className="admin-check-list">
										{categories.map((category) => (
											<label key={category.id} className="admin-check-chip">
												<input
													type="checkbox"
													className="form-check-input"
													checked={values.categoryIds.includes(category.id)}
													onChange={() => toggle("categoryIds", category.id)}
												/>
												{category.label}
											</label>
										))}
									</div>
								)}
								<GroupNote
									id={fieldId("categoryIds")}
									error={errors.categoryIds}
									hint="A área decide o filtro do catálogo e a capa gráfica do programa."
								/>
							</fieldset>
						</div>
					</Panel>

					<Panel
						title="Descrição e objectivos"
						description="O texto da página do programa. Separe os parágrafos com uma linha em branco."
					>
						<div className="admin-form-grid">
							<Field label="Descrição (português)" htmlFor={fieldId("descriptionPt")} error={errors.descriptionPt}>
								<textarea {...area("descriptionPt", 8)} />
							</Field>
							<Field label="Descrição (inglês)" htmlFor={fieldId("descriptionEn")} error={errors.descriptionEn}>
								<textarea {...area("descriptionEn", 8)} />
							</Field>
							<Field
								label="Objectivos (português)"
								htmlFor={fieldId("objectivesPt")}
								error={errors.objectivesPt}
								hint="Um objectivo por linha."
							>
								<textarea {...area("objectivesPt", 5, true)} />
							</Field>
							<Field
								label="Objectivos (inglês)"
								htmlFor={fieldId("objectivesEn")}
								error={errors.objectivesEn}
								hint="Um objectivo por linha."
							>
								<textarea {...area("objectivesEn", 5, true)} />
							</Field>
						</div>
					</Panel>

					<Panel
						id="edicao"
						title="Edição"
						description="Datas, modalidade e vagas. Cada programa tem uma edição de cada vez: quando esta terminar, marque aqui a seguinte."
					>
						<div className="admin-form-grid">
							<Field
								label="Data de início"
								htmlFor={fieldId("startDate")}
								error={errors.startDate}
								hint="Sem data, o programa não aparece no calendário do site."
							>
								<input {...control("startDate", true)} {...text("startDate")} type="date" max={values.endDate || undefined} />
							</Field>
							<Field
								label="Data de fim"
								htmlFor={fieldId("endDate")}
								error={errors.endDate}
								hint="Deixe vazio numa edição de um só dia."
							>
								<input {...control("endDate", true)} {...text("endDate")} type="date" min={values.startDate || undefined} />
							</Field>
							<Field label="Modalidade" htmlFor={fieldId("modality")} error={errors.modality}>
								<select
									{...control("modality")}
									className={`${control("modality").className} form-select`}
									value={values.modality}
									onChange={(event) => set("modality", event.target.value as CourseModality)}
								>
									{MODALITIES.map((value) => (
										<option key={value} value={value}>
											{MODALITY_LABEL[value]}
										</option>
									))}
								</select>
							</Field>
							<Field
								label="Duração (horas)"
								htmlFor={fieldId("durationHours")}
								error={errors.durationHours}
								hint="Deixe vazio se ainda não estiver definida."
							>
								<input
									{...control("durationHours", true)}
									{...text("durationHours")}
									inputMode="decimal"
									placeholder="Ex.: 16"
									autoComplete="off"
								/>
							</Field>
							<Field label="Vagas" htmlFor={fieldId("seats")} error={errors.seats} hint={seatsHint}>
								<input
									{...control("seats", true)}
									{...text("seats")}
									inputMode="numeric"
									placeholder="Sem limite"
									autoComplete="off"
								/>
							</Field>
						</div>
					</Panel>

					<Panel title="Formadores" description="Quem lecciona o programa. O formador vê-o na sua área do backoffice.">
						<fieldset
							id={fieldId("instructorIds")}
							className="bo-programas-group"
							tabIndex={-1}
							aria-describedby={
								errors.instructorIds ? `${fieldId("instructorIds")}-erro` : `${fieldId("instructorIds")}-ajuda`
							}
						>
							<legend className="sr-only">Formadores do programa</legend>
							{instructors.length === 0 ? (
								<p className="admin-help">
									Ainda não há formadores. Adicione-os em <Link href="/backoffice/instrutores">Formadores</Link>.
								</p>
							) : (
								<div className="admin-check-list">
									{instructors.map((instructor) => (
										<label key={instructor.id} className="admin-check-chip">
											<input
												type="checkbox"
												className="form-check-input"
												checked={values.instructorIds.includes(instructor.id)}
												onChange={() => toggle("instructorIds", instructor.id)}
											/>
											{instructor.label}
										</label>
									))}
								</div>
							)}
							<GroupNote
								id={fieldId("instructorIds")}
								error={errors.instructorIds}
								hint={
									mainInstructor
										? `Formador principal: ${mainInstructor.label} (o primeiro a ser escolhido).`
										: "O primeiro formador que escolher fica como formador principal."
								}
							/>
						</fieldset>
					</Panel>
				</div>

				<div className="bo-stack">
					<Panel title="Publicação" description="Só os programas publicados aparecem no site.">
						<div className="bo-stack-sm">
							<Field label="Estado" htmlFor={fieldId("status")} error={errors.status}>
								<select
									{...control("status")}
									className={`${control("status").className} form-select`}
									value={values.status}
									onChange={(event) => set("status", event.target.value as CourseStatus)}
								>
									{STATUSES.map((value) => (
										<option key={value} value={value}>
											{COURSE_STATUS_LABEL[value]}
										</option>
									))}
								</select>
							</Field>
							<label className="admin-check-row">
								<input
									id={fieldId("isFeatured")}
									type="checkbox"
									className="form-check-input"
									checked={values.isFeatured}
									onChange={(event) => set("isFeatured", event.target.checked)}
								/>
								Em destaque na página inicial
							</label>
						</div>
					</Panel>

					<Panel title="Preço">
						<div className="bo-stack-sm">
							<label className="admin-check-row">
								<input
									id={fieldId("isFree")}
									type="checkbox"
									className="form-check-input"
									checked={values.isFree}
									onChange={(event) => set("isFree", event.target.checked)}
								/>
								Programa gratuito
							</label>
							<Field
								label="Preço (Kz)"
								htmlFor={fieldId("price")}
								error={errors.price}
								hint={
									values.isFree
										? "Não se aplica a um programa gratuito."
										: "Com o preço a 0 ou vazio, o site mostra «Sob consulta»."
								}
							>
								<input
									{...control("price", true)}
									{...text("price")}
									inputMode="decimal"
									placeholder="0"
									autoComplete="off"
									disabled={values.isFree}
								/>
							</Field>
						</div>
					</Panel>

					<Panel title="Fotografia">
						{canUpload ? (
							<MediaField
								label="Fotografia do programa"
								name="imageUrl"
								value={values.imageUrl}
								onChange={(url) => set("imageUrl", url)}
								hint="Opcional. Sem fotografia própria, o catálogo mostra a capa gráfica da área do programa."
							/>
						) : (
							<Field
								label="Endereço da fotografia"
								htmlFor={fieldId("imageUrl")}
								error={errors.imageUrl}
								hint="Opcional: o endereço de uma imagem já enviada para a biblioteca (/media/…) ou externa (https://…). Sem fotografia própria, o catálogo mostra a capa gráfica da área."
							>
								<input
									{...control("imageUrl", true)}
									value={values.imageUrl}
									onChange={(event) => set("imageUrl", event.target.value)}
									placeholder="/media/… ou https://…"
									autoComplete="off"
									spellCheck={false}
								/>
							</Field>
						)}
					</Panel>
				</div>
			</div>

			<div className="bo-programas-savebar">
				<div className="bo-programas-savebar-state" role="status" aria-live="polite">
					{formError ? null : errorCount > 0 ? (
						<span className="is-danger">
							<i className="ph ph-warning-circle" aria-hidden />
							{errorCount === 1 ? "Há 1 campo por corrigir." : `Há ${errorCount} campos por corrigir.`}
						</span>
					) : savedAt ? (
						<span className="is-success">
							<i className="ph ph-check-circle" aria-hidden />
							Alterações guardadas às {savedAt}.
						</span>
					) : dirty ? (
						<span>
							<i className="ph ph-circle-dashed" aria-hidden />
							{mode === "create" ? "Programa por guardar." : "Tem alterações por guardar."}
						</span>
					) : mode === "edit" ? (
						<span>
							<i className="ph ph-check" aria-hidden />
							Sem alterações por guardar.
						</span>
					) : (
						<span>Os campos com * são obrigatórios.</span>
					)}
				</div>
				{formError ? (
					<Alert tone="danger" className="bo-programas-savebar-error">
						{formError}
					</Alert>
				) : null}
				<div className="bo-cluster">
					<Link href={cancelHref} className="admin-btn admin-btn-ghost">
						{dirty ? "Cancelar" : "Voltar"}
					</Link>
					<button aria-busy={pending || undefined} type="submit" className="admin-btn admin-btn-primary" disabled={pending || (mode === "edit" && !dirty)}>
						{pending ? "A guardar…" : mode === "create" ? "Criar programa" : "Guardar alterações"}
					</button>
				</div>
			</div>
		</form>
	);
}

// Ajuda ou erro de um grupo de caixas (o erro substitui a ajuda, como nos campos).
function GroupNote({ id, error, hint }: { id: string; error?: string; hint: string }) {
	return error ? (
		<p className="bo-field-error" id={`${id}-erro`} role="alert">
			<i className="ph ph-warning-circle" aria-hidden />
			{error}
		</p>
	) : (
		<p className="admin-help" id={`${id}-ajuda`}>
			{hint}
		</p>
	);
}
