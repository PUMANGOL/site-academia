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
	type CSSProperties,
	type FormEvent,
	type ReactNode,
	type RefObject,
} from "react";
import { submitLead } from "@/app/actions/leads";
import { Arrow } from "@/app/components/ap-icons";
import { markLeadSent, useJourney } from "@/app/components/journey/journey-store";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { LeadKind } from "@/db/schema/types";
import { isLeadKind } from "@/lib/leads";

// Pedidos do site: seis acções de captação, cada uma com os seus campos.
// Qualquer botão abre o diálogo com useLead() ou com <LeadButton>.

// programme: título de um programa, que o visitante vê no diálogo.
// context: etiqueta interna (página, pesquisa, orientador) que segue com o
// pedido sem aparecer ao visitante. O servidor recebe um dos dois em "programme".
export type LeadRequest = { kind: LeadKind; programme?: string; context?: string };

// returnFocus: controlo visível que recebe o foco quando o diálogo fecha, para
// pedidos abertos a partir de um menu que entretanto se fechou.
export type LeadOptions = { returnFocus?: HTMLElement | null };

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
	// O mesmo limite do esquema do servidor (app/actions/leads.ts).
	max?: number;
	// Chaves de lead.options.*; o valor enviado é o texto visível.
	options?: string[];
	// Opções cujo valor enviado é a própria chave (número de formandos).
	raw?: boolean;
};

const FIELDS: Record<FieldName, FieldDef> = {
	contactName: { autoComplete: "name", required: true, max: 180 },
	email: { type: "email", autoComplete: "email", required: true, max: 320 },
	phone: { type: "tel", autoComplete: "tel", required: true, max: 40 },
	whatsapp: { type: "tel", max: 40 },
	companyName: { autoComplete: "organization", required: true, max: 180 },
	jobTitle: { autoComplete: "organization-title", required: true, max: 120 },
	profile: { options: ["company", "professional", "individual"] },
	period: { options: ["morning", "afternoon"] },
	payer: { options: ["self", "employer"] },
	participants: { options: ["10", "30", "31"], raw: true },
	subject: { textarea: true, max: 2000 },
	need: { textarea: true, required: true, max: 2000 },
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

// Códigos de erro de submitLead com tradução em lead.serverErrors.*. Um código
// desconhecido mostra a mensagem (em português) que o servidor enviou.
const SERVER_ERRORS = new Set([
	"invalid_email",
	"invalid_phone",
	"invalid_whatsapp",
	"required",
	"too_long",
	"consent",
	"rate_limited",
	"invalid",
	"failed",
]);

// Campos com mensagem própria em lead.errors.*.
const FIELD_ERRORS = new Set(["contactName", "email", "phone", "companyName", "jobTitle", "need"]);

export type LeadFailure = { field?: string; code?: string; max?: number; error: string };

export function leadFailureMessage(
	t: (key: string, vars?: Record<string, string | number>) => string,
	failure: LeadFailure
) {
	if (!failure.code || !SERVER_ERRORS.has(failure.code)) return failure.error;
	// "required" também chega quando o campo tem texto a menos (um só carácter):
	// a mensagem própria do campo explica o que falta melhor do que "Preencha este campo."
	if (failure.code === "required" && failure.field && FIELD_ERRORS.has(failure.field)) {
		return t(`lead.errors.${failure.field}`);
	}
	return t(`lead.serverErrors.${failure.code}`, failure.max === undefined ? undefined : { max: failure.max });
}

const LeadContext = createContext<(request: LeadRequest, options?: LeadOptions) => void>(() => {});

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
	const returnFocus = useRef<HTMLElement | null>(null);
	// Contentor estável à volta do gatilho (data-lead-return), para quando o próprio
	// gatilho desaparece enquanto o diálogo está aberto (por exemplo, trocado por
	// "Pedido enviado").
	const fallbackFocus = useRef<HTMLElement | null>(null);
	const open = useCallback((next: LeadRequest, options?: LeadOptions) => {
		returnFocus.current = options?.returnFocus ?? null;
		const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		fallbackFocus.current = active?.closest<HTMLElement>("[data-lead-return]") ?? null;
		setRequest(next);
	}, []);
	const close = useCallback(() => {
		const target = returnFocus.current;
		const fallback = fallbackFocus.current;
		returnFocus.current = null;
		fallbackFocus.current = null;
		setRequest(null);
		// Depois de o diálogo sair (enquanto está aberto, o resto da página está inerte).
		window.requestAnimationFrame(() => {
			if (target?.isConnected) {
				target.focus();
				return;
			}
			const active = document.activeElement;
			if ((!active || active === document.body) && fallback?.isConnected) fallback.focus();
		});
	}, []);

	// Mudar de página (também com Voltar/Avançar do navegador) fecha o pedido:
	// o tema e a origem eram os da página anterior.
	const [requestPath, setRequestPath] = useState(pathname);
	if (requestPath !== pathname) {
		setRequestPath(pathname);
		setRequest(null);
	}

	// Links antigos para o formulário da página inicial (/#contacto).
	useEffect(() => {
		const check = () => {
			if (window.location.hash !== "#contacto") return;
			returnFocus.current = null;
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
					key={`${request.kind}:${request.programme ?? ""}:${request.context ?? ""}`}
					request={request}
					onClose={close}
					onNext={setRequest}
				/>
			) : null}
		</LeadContext.Provider>
	);
}

export function LeadButton({
	kind,
	programme,
	context,
	returnFocus,
	children,
	arrow = false,
	...rest
}: LeadRequest & {
	className?: string;
	style?: CSSProperties;
	children: ReactNode;
	arrow?: boolean;
	returnFocus?: RefObject<HTMLElement | null>;
}) {
	const open = useLead();
	return (
		<button
			type="button"
			{...rest}
			onClick={() => open({ kind, programme, context }, { returnFocus: returnFocus?.current })}
		>
			{children}
			{arrow ? <Arrow /> : null}
		</button>
	);
}

// Botão de um bloco: abre um pedido ou segue um link, conforme o destino.
export function CtaLink({
	href,
	children,
	programme,
	context,
	arrow = false,
	...rest
}: {
	href: string;
	className?: string;
	style?: CSSProperties;
	children: ReactNode;
	programme?: string;
	context?: string;
	arrow?: boolean;
}) {
	const kind = leadFromHref(href);
	if (kind) {
		return (
			<LeadButton kind={kind} programme={programme} context={context} arrow={arrow} {...rest}>
				{children}
			</LeadButton>
		);
	}
	return (
		<Link href={href} {...rest}>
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
	const journey = useJourney();
	const id = useId();
	const dialog = useRef<HTMLDialogElement>(null);
	const heading = useRef<HTMLHeadingElement>(null);
	// O clique no fundo só fecha se o botão do rato também desceu no fundo
	// (largar uma selecção de texto fora da caixa não apaga o pedido).
	const downOnBackdrop = useRef(false);
	// Campo (ou "submit") a focar depois da resposta do servidor.
	const focusAfter = useRef<string | null>(null);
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

	// Depois da resposta do servidor: o campo recusado ou o botão de envio. Espera
	// que o botão volte a estar activo, porque enquanto está desactivado o foco perde-se.
	useEffect(() => {
		if (pending || !focusAfter.current) return;
		document.getElementById(field(focusAfter.current))?.focus();
		focusAfter.current = null;
	});

	function optionLabel(name: FieldName, option: string) {
		return t(`lead.options.${name}.${option}`);
	}

	function valueOf(name: FieldName) {
		const def = FIELDS[name];
		if (values[name] !== undefined) return values[name]!;
		if (!def.options) return "";
		// Quem já disse que procura formação para si não volta a responder "em nome de".
		if (name === "profile" && journey.who === "person") return optionLabel(name, "professional");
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
			let result: Awaited<ReturnType<typeof submitLead>>;
			try {
				result = await submitLead({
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
					// O título do programa ou, na falta dele, o contexto interno.
					programme: request.programme || request.context || "",
					origin: pathname ?? "",
					privacyConsent: true,
					website: String(data.get("website") ?? ""),
				});
			} catch {
				// Sem rede, servidor a reiniciar ou versão nova publicada: o diálogo
				// fica aberto, com os dados, para tentar de novo.
				focusAfter.current = "submit";
				setFailure(t("lead.networkError"));
				return;
			}
			if (result.ok) {
				markLeadSent(request.kind);
				setSent(true);
				return;
			}
			const failed: LeadFailure = result;
			const message = leadFailureMessage(t, failed);
			// O servidor recusou um campo: volta ao passo desse campo, com os dados no sítio.
			const name = failed.field as FieldName | undefined;
			const at = name ? form.steps.findIndex((names) => names.includes(name)) : -1;
			if (name && at > -1) {
				focusAfter.current = name;
				setStep(at);
				setErrors({ [name]: message });
			} else {
				focusAfter.current = "submit";
				setFailure(message);
			}
		});
	}

	const [consentBefore, consentAfter] = t("lead.consent").split("{link}");

	return (
		<dialog
			ref={dialog}
			className="ap-dlg"
			aria-labelledby={field("title")}
			onClose={(event) => {
				// Em desenvolvimento (StrictMode) o efeito corre duas vezes: o "close"
				// em fila da primeira limpeza chega com o diálogo já reaberto.
				if (event.currentTarget.open) return;
				onClose();
			}}
			onPointerDown={(event) => {
				downOnBackdrop.current = event.target === event.currentTarget;
			}}
			onClick={(event) => {
				const fromBackdrop = downOnBackdrop.current;
				downOnBackdrop.current = false;
				if (fromBackdrop && event.target === event.currentTarget) event.currentTarget.close();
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
								onClick={() =>
									onNext({ kind: form.next!, programme: request.programme, context: request.context })
								}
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

						{/* Só o título de um programa; o contexto interno segue sem aparecer. */}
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
												maxLength={def.max}
												onChange={(event) => change(event.target.value)}
											/>
										) : (
											<input
												{...common}
												type={def.type ?? "text"}
												autoComplete={def.autoComplete}
												maxLength={def.max}
												onChange={(event) => change(event.target.value)}
											/>
										)}
										{error ? (
											<p className="ap-error" id={field(`${name}-error`)} role="alert">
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
										aria-invalid={errors.consent ? true : undefined}
										aria-describedby={errors.consent ? field("consent-error") : undefined}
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
								{errors.consent ? (
									<p className="ap-error" id={field("consent-error")} role="alert">
										{errors.consent}
									</p>
								) : null}
							</>
						) : null}

						{failure ? (
							<p className="ap-error" role="alert">
								{failure}
							</p>
						) : null}

						<div className="ap-acts">
							<button type="submit" id={field("submit")} className="ap-btn" disabled={pending}>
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
