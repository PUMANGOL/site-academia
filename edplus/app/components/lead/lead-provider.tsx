"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useId,
	useRef,
	useState,
	useTransition,
	type FormEvent,
	type ReactNode,
} from "react";
import { submitLead } from "@/app/actions/leads";
import { Arrow } from "@/app/components/ap-icons";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { LeadKind } from "@/db/schema/types";
import { isLeadKind } from "@/lib/leads";

// Pedidos do site: seis acções de captação, cada uma com os seus campos.
// Qualquer botão abre o diálogo com useLead() ou com <LeadButton>.

export type LeadRequest = { kind: LeadKind; programme?: string };

type FieldName =
	| "contactName"
	| "email"
	| "phone"
	| "whatsapp"
	| "companyName"
	| "jobTitle"
	| "profile"
	| "period"
	| "payer"
	| "participants"
	| "subject"
	| "need";

type FieldDef = {
	type?: "email" | "tel";
	autoComplete?: string;
	required?: boolean;
	textarea?: boolean;
	// Chaves de lead.options.*; o valor enviado é o texto visível.
	options?: string[];
	// Opções cujo valor enviado é a própria chave (número de formandos).
	raw?: boolean;
};

const FIELDS: Record<FieldName, FieldDef> = {
	contactName: { autoComplete: "name", required: true },
	email: { type: "email", autoComplete: "email", required: true },
	phone: { type: "tel", autoComplete: "tel", required: true },
	whatsapp: { type: "tel" },
	companyName: { autoComplete: "organization", required: true },
	jobTitle: { autoComplete: "organization-title", required: true },
	profile: { options: ["company", "professional", "individual"] },
	period: { options: ["morning", "afternoon"] },
	payer: { options: ["self", "employer"] },
	participants: { options: ["10", "30", "31"], raw: true },
	subject: { textarea: true },
	need: { textarea: true, required: true },
};

const FORMS: Record<LeadKind, { steps: FieldName[][]; next?: LeadKind }> = {
	brochure: { steps: [["contactName", "email", "companyName", "jobTitle"]], next: "conversation" },
	catalogue: { steps: [["email"]], next: "conversation" },
	conversation: { steps: [["contactName", "email", "phone", "profile", "period", "subject"]] },
	proposal: { steps: [["companyName", "participants", "need"], ["contactName", "email", "phone"]] },
	interest: { steps: [["contactName", "email", "whatsapp"]] },
	enrolment: { steps: [["contactName", "email", "phone", "payer"]] },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LeadContext = createContext<(request: LeadRequest) => void>(() => {});

export function useLead() {
	return useContext(LeadContext);
}

// "lead:proposal" nos links dos blocos abre o diálogo; "/#contacto" e
// "#contacto" são os links antigos do formulário da página inicial.
export function leadFromHref(href: string): LeadKind | null {
	if (href === "/#contacto" || href === "#contacto") return "proposal";
	const kind = href.startsWith("lead:") ? href.slice(5) : "";
	return isLeadKind(kind) ? kind : null;
}

export function LeadProvider({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const [request, setRequest] = useState<LeadRequest | null>(null);
	const open = useCallback((next: LeadRequest) => setRequest(next), []);

	// Links antigos para o formulário da página inicial (/#contacto).
	useEffect(() => {
		const check = () => {
			if (window.location.hash !== "#contacto") return;
			setRequest({ kind: "proposal" });
			window.history.replaceState(null, "", window.location.pathname + window.location.search);
		};
		check();
		window.addEventListener("hashchange", check);
		return () => window.removeEventListener("hashchange", check);
	}, [pathname]);

	return (
		<LeadContext.Provider value={open}>
			{children}
			{request ? (
				<LeadDialog
					key={`${request.kind}:${request.programme ?? ""}`}
					request={request}
					onClose={() => setRequest(null)}
					onNext={setRequest}
				/>
			) : null}
		</LeadContext.Provider>
	);
}

export function LeadButton({
	kind,
	programme,
	className,
	children,
	arrow = false,
}: LeadRequest & { className?: string; children: ReactNode; arrow?: boolean }) {
	const open = useLead();
	return (
		<button type="button" className={className} onClick={() => open({ kind, programme })}>
			{children}
			{arrow ? <Arrow /> : null}
		</button>
	);
}

// Botão de um bloco: abre um pedido ou segue um link, conforme o destino.
export function CtaLink({
	href,
	className,
	children,
	programme,
	arrow = false,
}: {
	href: string;
	className?: string;
	children: ReactNode;
	programme?: string;
	arrow?: boolean;
}) {
	const kind = leadFromHref(href);
	if (kind) {
		return (
			<LeadButton kind={kind} programme={programme} className={className} arrow={arrow}>
				{children}
			</LeadButton>
		);
	}
	return (
		<Link href={href} className={className}>
			{children}
			{arrow ? <Arrow /> : null}
		</Link>
	);
}

function LeadDialog({
	request,
	onClose,
	onNext,
}: {
	request: LeadRequest;
	onClose: () => void;
	onNext: (request: LeadRequest) => void;
}) {
	const { t } = useI18n();
	const pathname = usePathname();
	const id = useId();
	const dialog = useRef<HTMLDialogElement>(null);
	const heading = useRef<HTMLHeadingElement>(null);
	const form = FORMS[request.kind];
	const [step, setStep] = useState(0);
	const [values, setValues] = useState<Partial<Record<FieldName, string>>>({});
	const [errors, setErrors] = useState<Partial<Record<FieldName | "consent", string>>>({});
	const [consent, setConsent] = useState(false);
	const [failure, setFailure] = useState("");
	const [sent, setSent] = useState(false);
	const [pending, startTransition] = useTransition();
	const last = step === form.steps.length - 1;
	const field = (name: string) => `${id}-${name}`;

	useEffect(() => {
		const element = dialog.current;
		if (!element) return;
		if (!element.open) element.showModal();
		return () => element.close();
	}, []);

	// Depois de mudar de passo ou de enviar, o foco vai para o início do diálogo.
	useEffect(() => {
		if (sent) {
			heading.current?.focus();
			return;
		}
		dialog.current?.querySelector<HTMLElement>("[data-first] input, [data-first] select, [data-first] textarea")?.focus();
	}, [step, sent]);

	function optionLabel(name: FieldName, option: string) {
		return t(`lead.options.${name}.${option}`);
	}

	function valueOf(name: FieldName) {
		const def = FIELDS[name];
		if (values[name] !== undefined) return values[name]!;
		if (!def.options) return "";
		return def.raw ? def.options[0] : optionLabel(name, def.options[0]);
	}

	function check(names: FieldName[]) {
		const found: Partial<Record<FieldName, string>> = {};
		for (const name of names) {
			const value = valueOf(name).trim();
			if (!FIELDS[name].required) continue;
			if (!value || (name === "email" && !EMAIL.test(value))) found[name] = t(`lead.errors.${name}`);
		}
		return found;
	}

	function focusFirstError(found: Partial<Record<string, string>>) {
		const first = Object.keys(found)[0];
		if (first) document.getElementById(field(first))?.focus();
	}

	function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const found: Partial<Record<FieldName | "consent", string>> = check(form.steps[step]);
		if (last && !consent) found.consent = t("lead.consentError");
		setErrors(found);
		setFailure("");
		if (Object.keys(found).length) {
			focusFirstError(found);
			return;
		}
		if (!last) {
			setStep(step + 1);
			return;
		}
		const data = new FormData(event.currentTarget);
		const value = (name: FieldName) => (form.steps.flat().includes(name) ? valueOf(name).trim() : "");
		startTransition(async () => {
			const result = await submitLead({
				kind: request.kind,
				contactName: value("contactName"),
				email: value("email"),
				phone: value("phone"),
				whatsapp: value("whatsapp"),
				companyName: value("companyName"),
				jobTitle: value("jobTitle"),
				profile: value("profile"),
				period: value("period"),
				payer: value("payer"),
				participants: value("participants"),
				need: value("need"),
				subject: value("subject"),
				programme: request.programme ?? "",
				origin: pathname ?? "",
				privacyConsent: true,
				website: String(data.get("website") ?? ""),
			});
			if (result.ok) {
				setSent(true);
				return;
			}
			// O servidor recusou um campo: volta ao passo desse campo, com os dados no sítio.
			const name = "field" in result ? (result.field as FieldName | undefined) : undefined;
			const at = name ? form.steps.findIndex((names) => names.includes(name)) : -1;
			if (name && at > -1) {
				setStep(at);
				setErrors({ [name]: result.error });
			} else {
				setFailure(result.error);
			}
		});
	}

	const [consentBefore, consentAfter] = t("lead.consent").split("{link}");

	return (
		<dialog
			ref={dialog}
			className="ap-dlg"
			aria-labelledby={field("title")}
			onClose={onClose}
			onClick={(event) => {
				if (event.target === dialog.current) dialog.current?.close();
			}}
		>
			<div className="ap-dlg-box">
				<h2 id={field("title")} ref={heading} tabIndex={-1}>
					{t(sent ? `lead.${request.kind}.okTitle` : `lead.${request.kind}.title`)}
				</h2>
				<p className="ap-dlg-intro">
					{sent
						? t(`lead.${request.kind}.okText`, { email: valueOf("email") })
						: t(`lead.${request.kind}.intro`)}
				</p>

				{sent ? (
					<div className="ap-acts">
						{form.next ? (
							<button
								type="button"
								className="ap-btn"
								onClick={() => onNext({ kind: form.next!, programme: request.programme })}
							>
								{t(`lead.${form.next}.title`)}
								<Arrow />
							</button>
						) : null}
						<button type="button" className="ap-btn ap-btn-alt" onClick={() => dialog.current?.close()}>
							{t("lead.close")}
						</button>
					</div>
				) : (
					<form onSubmit={onSubmit} noValidate>
						{form.steps.length > 1 ? (
							<>
								<div
									className="ap-dlg-progress"
									role="progressbar"
									aria-valuemin={1}
									aria-valuemax={form.steps.length}
									aria-valuenow={step + 1}
									aria-label={t("lead.progress")}
								>
									<i style={{ ["--p" as string]: (step + 1) / form.steps.length }} />
								</div>
								<p className="ap-dlg-step">{t("lead.step", { n: step + 1, total: form.steps.length })}</p>
							</>
						) : null}

						{request.programme ? (
							<p className="ap-dlg-ctx">
								<span>{t("lead.programme")}</span>
								<strong>{request.programme}</strong>
							</p>
						) : null}

						<div className="company-request-trap" aria-hidden="true">
							<label htmlFor={field("website")}>Website</label>
							<input id={field("website")} name="website" tabIndex={-1} autoComplete="off" />
						</div>

						<div key={step} className="ap-dlg-fields" data-first>
							{form.steps[step].map((name) => {
								const def = FIELDS[name];
								const error = errors[name];
								const common = {
									id: field(name),
									name,
									value: valueOf(name),
									"aria-invalid": error ? true : undefined,
									"aria-describedby": error ? field(`${name}-error`) : undefined,
								};
								const change = (value: string) => {
									setValues((current) => ({ ...current, [name]: value }));
									if (error) setErrors((current) => ({ ...current, [name]: undefined }));
								};
								return (
									<div key={name} className="ap-field">
										<label htmlFor={field(name)}>{t(`lead.fields.${name}`)}</label>
										{def.options ? (
											<select {...common} onChange={(event) => change(event.target.value)}>
												{def.options.map((option) => (
													<option key={option} value={def.raw ? option : optionLabel(name, option)}>
														{optionLabel(name, option)}
													</option>
												))}
											</select>
										) : def.textarea ? (
											<textarea
												{...common}
												rows={3}
												maxLength={2000}
												onChange={(event) => change(event.target.value)}
											/>
										) : (
											<input
												{...common}
												type={def.type ?? "text"}
												autoComplete={def.autoComplete}
												maxLength={name === "email" ? 320 : 180}
												onChange={(event) => change(event.target.value)}
											/>
										)}
										{error ? (
											<p className="ap-error" id={field(`${name}-error`)}>
												{error}
											</p>
										) : null}
									</div>
								);
							})}
						</div>

						{last ? (
							<>
								<label className="ap-check">
									<input
										id={field("consent")}
										type="checkbox"
										checked={consent}
										onChange={(event) => {
											setConsent(event.target.checked);
											setErrors((current) => ({ ...current, consent: undefined }));
										}}
									/>
									<span>
										{consentBefore}
										<Link href="/privacidade" target="_blank">
											{t("lead.consentLink")}
										</Link>
										{consentAfter}
									</span>
								</label>
								{errors.consent ? <p className="ap-error">{errors.consent}</p> : null}
							</>
						) : null}

						{failure ? (
							<p className="ap-error" role="alert">
								{failure}
							</p>
						) : null}

						<div className="ap-acts">
							<button type="submit" className="ap-btn" disabled={pending}>
								{pending ? t("lead.sending") : last ? t(`lead.${request.kind}.submit`) : t("lead.continue")}
								<Arrow />
							</button>
							<button
								type="button"
								className="ap-btn ap-btn-alt"
								onClick={() => (step ? setStep(step - 1) : dialog.current?.close())}
							>
								{step ? t("lead.back") : t("lead.cancel")}
							</button>
						</div>
					</form>
				)}
			</div>
		</dialog>
	);
}
