"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { requestReport } from "@/app/actions/admin/reports";
import { Field, Panel } from "@/app/backoffice/components/ui";
import type { ReportDefinition, ReportFilters } from "@/lib/reports";

export type ExportOption = { value: string; label: string };

// Opções dos filtros que dependem dos dados (programas, responsáveis…), preparadas no servidor.
export type ExportOptions = {
	courses?: readonly ExportOption[];
	kinds?: readonly ExportOption[];
	outcomes?: readonly ExportOption[];
	assignees?: readonly ExportOption[];
	roles?: readonly ExportOption[];
};

// `id` muda a cada resposta: o mesmo aviso repetido volta a entrar na região e é anunciado.
type Feedback = { id: number; tone: "success" | "danger"; title?: string; text: string } | null;

// Um relatório em Excel: o que traz, os filtros que aceita (com o período da página por
// omissão) e o pedido. O ficheiro não se descarrega aqui: o pedido entra na fila e o
// worker envia-o para o e-mail de quem o pediu.
export function ExportForm({
	definition,
	options,
	defaults,
	email,
	className,
	primary = true,
}: {
	definition: ReportDefinition;
	options: ExportOptions;
	// Datas do período escolhido na página ("" = sem limite) e o nome dele.
	defaults: { from: string; to: string; label: string };
	email: string;
	// Coluna da grelha (bo-col-6…).
	className?: string;
	// Botão principal só quando é o único relatório do ecrã (um botão principal por ecrã).
	primary?: boolean;
}) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [feedback, setFeedback] = useState<Feedback>(null);
	const { type, filters } = definition;
	const id = (name: string) => `relatorio-${type}-${name}`;
	const accepts = (key: ReportDefinition["filters"][number]) => filters.includes(key);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const value = (name: keyof ReportFilters) => {
			const raw = form.get(name);
			return typeof raw === "string" && raw.trim() ? raw.trim() : undefined;
		};
		const chosen: ReportFilters = {
			from: value("from"),
			to: value("to"),
			courseId: value("courseId"),
			status: value("status"),
			role: value("role"),
			kind: value("kind"),
			outcome: value("outcome"),
			assignee: value("assignee"),
		};
		setFeedback(null);
		startTransition(async () => {
			const result = await requestReport(type, chosen);
			if (!result.ok) {
				setFeedback({ id: Date.now(), tone: "danger", text: result.error });
				return;
			}
			setFeedback(
				result.duplicate
					? {
							id: Date.now(),
							tone: "success",
							title: "Este ficheiro já tinha sido pedido",
							text: `Pediu o mesmo relatório há instantes: chega a ${result.email} num só e-mail.`,
						}
					: {
							id: Date.now(),
							tone: "success",
							title: "Pedido registado",
							text: `O Excel segue para ${result.email} dentro de alguns minutos. O envio aparece em «Os meus pedidos de relatório», no fim da página.`,
						}
			);
			// Actualiza a lista dos pedidos de relatório.
			router.refresh();
		});
	}

	const select = (
		name: keyof ReportFilters,
		label: string,
		items: readonly ExportOption[] | undefined,
		allLabel: string,
		hint?: string
	) => (
		<Field label={label} htmlFor={id(name)} hint={hint}>
			<select
				id={id(name)}
				name={name}
				className="admin-input form-select"
				defaultValue=""
				aria-describedby={hint ? `${id(name)}-ajuda` : undefined}
				disabled={pending}
			>
				<option value="">{allLabel}</option>
				{(items ?? []).map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</Field>
	);

	return (
		<Panel
			headingLevel={3}
			className={className ? `bo-relatorios-export ${className}` : "bo-relatorios-export"}
			title={
				<span className="bo-relatorios-export-title">
					<i className={`ph ${definition.icon}`} aria-hidden />
					{definition.label}
				</span>
			}
			description={definition.description}
		>
			<div className="bo-relatorios-export-body">
				<div className="bo-relatorios-export-contents">
					<p className="bo-kicker">O ficheiro traz</p>
					<p className="bo-strong bo-text-14">{definition.rowLabel}, com:</p>
					<ul className="bo-relatorios-checklist">
						{definition.contents.map((line) => (
							<li key={line}>
								<i className="ph ph-check" aria-hidden />
								{line}
							</li>
						))}
						<li>
							<i className="ph ph-check" aria-hidden />
							Folha «Resumo» com os totais
						</li>
					</ul>
				</div>

				<form className="bo-relatorios-export-form" onSubmit={submit} aria-label={`Pedir o relatório ${definition.label}`}>
					<p className="bo-kicker">Filtros</p>
					{accepts("period") ? (
						<fieldset className="bo-relatorios-dates">
							<legend className="admin-label">{definition.periodLabel}</legend>
							<div className="bo-relatorios-dates-row">
								<div>
									<label className="bo-text-13 bo-muted" htmlFor={id("from")}>
										De
									</label>
									<input
										id={id("from")}
										name="from"
										type="date"
										className="admin-input"
										defaultValue={defaults.from}
										aria-describedby={id("period-ajuda")}
										disabled={pending}
									/>
								</div>
								<div>
									<label className="bo-text-13 bo-muted" htmlFor={id("to")}>
										Até
									</label>
									<input
										id={id("to")}
										name="to"
										type="date"
										className="admin-input"
										defaultValue={defaults.to}
										aria-describedby={id("period-ajuda")}
										disabled={pending}
									/>
								</div>
							</div>
							<p id={id("period-ajuda")} className="admin-help">
								{defaults.from || defaults.to
									? `Vem preenchido com o período da página (${defaults.label.toLowerCase()}). Apague as datas para exportar tudo.`
									: "Sem datas, o ficheiro traz todos os registos."}
							</p>
						</fieldset>
					) : null}

					<div className="bo-relatorios-export-fields">
						{accepts("course") ? select("courseId", "Programa", options.courses, "Todos os programas") : null}
						{accepts("kind") ? select("kind", "Tipo de pedido", options.kinds, "Todos os tipos") : null}
						{accepts("status") ? select("status", "Estado", definition.statusOptions, "Todos os estados") : null}
						{accepts("outcome") ? select("outcome", "Resultado", options.outcomes, "Todos os resultados") : null}
						{accepts("assignee") ? select("assignee", "Responsável", options.assignees, "Todos os responsáveis") : null}
						{accepts("role") ? select("role", "Perfil", options.roles, "Todos os perfis") : null}
					</div>

					<div className="bo-relatorios-export-submit">
						<div className="bo-relatorios-export-actions">
							<button aria-busy={pending || undefined} type="submit" className={`admin-btn ${primary ? "admin-btn-primary" : "admin-btn-outline"}`} disabled={pending}>
								<i className="ph ph-paper-plane-tilt" aria-hidden />
								{pending ? "A pedir…" : "Enviar para o meu e-mail"}
							</button>
							<span className="bo-text-13 bo-muted">Segue para {email}.</span>
						</div>
						{/* A região existe sempre: os leitores de ecrã só anunciam o que entra numa região
						    já presente (um aviso montado já com o texto passava em silêncio). */}
						<div className="bo-relatorios-export-feedback" aria-live="polite" aria-atomic="true">
							{feedback ? (
								<div
									key={feedback.id}
									className={`bo-alert bo-alert-${feedback.tone}`}
									role={feedback.tone === "danger" ? "alert" : undefined}
								>
									<i className={`ph ${feedback.tone === "success" ? "ph-check-circle" : "ph-warning-circle"}`} aria-hidden />
									<div className="bo-alert-body">
										{feedback.title ? <strong className="bo-alert-title">{feedback.title}</strong> : null}
										{feedback.text}
									</div>
								</div>
							) : null}
						</div>
					</div>
				</form>
			</div>
		</Panel>
	);
}
