"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setEnrolmentStatus } from "@/app/actions/admin/enrolments";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, Field, ProgressBar, usePermissions } from "@/app/backoffice/components/ui";
import { formatDate } from "@/lib/backoffice-period";
import { useFlash } from "./flash";

type Status = "not_started" | "in_progress" | "completed";

export type EnrolmentActionTarget = {
	id: string;
	status: Status;
	progress: number;
	completedAt: string | null;
	studentName: string;
	courseTitle: string;
};

const OPTIONS: { value: Status; label: string; help: string }[] = [
	{ value: "not_started", label: "Não iniciado", help: "O formando ainda não começou. O progresso fica em 0%." },
	{ value: "in_progress", label: "Em curso", help: "A formação está a decorrer. Indique o progresso, de 0 a 99%." },
	{ value: "completed", label: "Concluído", help: "A formação terminou. O progresso fica em 100% e guarda-se a data de conclusão." },
];

const LABELS: Record<Status, string> = {
	not_started: "Não iniciado",
	in_progress: "Em curso",
	completed: "Concluído",
};

// Alteração do estado e do progresso de uma inscrição (só com enrolments.manage).
// Repor uma inscrição (voltar a "Não iniciado" ou reabrir uma concluída) apaga dados:
// pede uma segunda confirmação na mesma janela.
export default function EnrolmentActions({ enrolment }: { enrolment: EnrolmentActionTarget }) {
	const { can } = usePermissions();
	const router = useRouter();
	const flash = useFlash();
	const formId = useId();
	const [pending, startTransition] = useTransition();
	const [open, setOpen] = useState(false);
	const [step, setStep] = useState<"edit" | "confirm">("edit");
	const [status, setStatus] = useState<Status>(enrolment.status);
	const [progressText, setProgressText] = useState(String(Math.min(enrolment.progress, 99)));
	const [error, setError] = useState<{ message: string; field?: string } | null>(null);

	if (!can("enrolments.manage")) return null;

	const whose = `${enrolment.studentName} em «${enrolment.courseTitle}»`;

	function openModal() {
		setStatus(enrolment.status);
		setProgressText(String(Math.min(enrolment.progress, 99)));
		setStep("edit");
		setError(null);
		setOpen(true);
	}

	function close() {
		if (pending) return;
		setOpen(false);
	}

	// Progresso que vai ser gravado, conforme o estado escolhido.
	const typed = Number(progressText);
	const progressValid = progressText.trim() !== "" && Number.isInteger(typed) && typed >= 0 && typed <= 99;
	const nextProgress = status === "completed" ? 100 : status === "not_started" ? 0 : progressValid ? typed : null;
	const unchanged = status === enrolment.status && nextProgress === enrolment.progress;

	// O que se perde com a alteração (lista vazia = nada a confirmar).
	const losses: string[] = [];
	if (enrolment.status === "completed" && status !== "completed") {
		losses.push(
			enrolment.completedAt
				? `A inscrição deixa de contar como concluída e a data de conclusão (${formatDate(enrolment.completedAt)}) é apagada.`
				: "A inscrição deixa de contar como concluída."
		);
	}
	if (status === "not_started" && enrolment.progress > 0) {
		losses.push(`O progresso registado (${enrolment.progress}%) volta a 0%.`);
	}

	function save() {
		setError(null);
		if (nextProgress === null) {
			setError({ message: "Indique o progresso com um número inteiro entre 0 e 99.", field: "progress" });
			setStep("edit");
			return;
		}
		if (losses.length > 0 && step === "edit") {
			setStep("confirm");
			return;
		}
		startTransition(async () => {
			const result = await setEnrolmentStatus(enrolment.id, status, status === "in_progress" ? nextProgress : undefined);
			if (!result.ok) {
				setError({ message: result.error, field: result.field });
				setStep("edit");
				return;
			}
			setOpen(false);
			flash.show({
				tone: "success",
				message:
					enrolment.status === result.status
						? `Progresso de ${whose} actualizado para ${result.progress}%.`
						: `Inscrição de ${whose}: estado alterado de «${LABELS[enrolment.status]}» para «${LABELS[result.status]}».`,
			});
			router.refresh();
		});
	}

	return (
		<>
			<button
				type="button"
				className="admin-btn admin-btn-outline admin-btn-sm"
				onClick={openModal}
				aria-label={`Alterar a inscrição de ${whose}`}
			>
				<i className="ph ph-pencil-simple" aria-hidden />
				Alterar
			</button>

			<AdminModal
				open={open}
				onClose={close}
				title={step === "confirm" ? "Confirmar a alteração?" : "Alterar a inscrição"}
				description={`${enrolment.studentName} · ${enrolment.courseTitle}`}
				closeOnBackdrop={false}
				footer={
					step === "confirm" ? (
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={() => setStep("edit")} disabled={pending}>
								Voltar
							</button>
							<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-danger" onClick={save} disabled={pending}>
								{pending ? "A guardar…" : status === "not_started" ? "Repor a inscrição" : "Reabrir a inscrição"}
							</button>
						</>
					) : (
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
								Cancelar
							</button>
							<button
								aria-busy={pending || undefined}
								type="submit"
								form={formId}
								className="admin-btn admin-btn-primary"
								disabled={pending || unchanged}
								title={unchanged ? "Ainda não alterou nada." : undefined}
							>
								{pending ? "A guardar…" : "Guardar"}
							</button>
						</>
					)
				}
			>
				{step === "confirm" ? (
					<div className="bo-stack-sm">
						<p>
							Vai passar a inscrição de <strong>{enrolment.studentName}</strong> de «{LABELS[enrolment.status]}» para «
							{LABELS[status]}».
						</p>
						<Alert tone="warning" title="O que se perde">
							<ul className="bo-inscricoes-losses">
								{losses.map((loss) => (
									<li key={loss}>{loss}</li>
								))}
							</ul>
						</Alert>
						<p className="bo-muted bo-text-13">A alteração fica registada na actividade do backoffice.</p>
					</div>
				) : (
					<form
						id={formId}
						className="admin-form-stack"
						// A validação é feita aqui, com a mensagem junto do campo (não o balão do browser).
						noValidate
						onSubmit={(event) => {
							event.preventDefault();
							save();
						}}
					>
						<fieldset className="bo-inscricoes-states">
							<legend className="admin-label">Estado</legend>
							{OPTIONS.map((option) => (
								<label key={option.value} className={`bo-inscricoes-state${status === option.value ? " is-checked" : ""}`}>
									<input
										type="radio"
										className="form-check-input"
										name={`${formId}-estado`}
										value={option.value}
										checked={status === option.value}
										onChange={() => {
											setStatus(option.value);
											setError(null);
										}}
										data-autofocus={status === option.value ? "" : undefined}
									/>
									<span>
										<span className="bo-strong">{option.label}</span>
										{option.value === enrolment.status ? <span className="bo-muted"> (actual)</span> : null}
										<span className="bo-cell-sub">{option.help}</span>
									</span>
								</label>
							))}
						</fieldset>

						{status === "in_progress" ? (
							<Field
								label="Progresso (%)"
								htmlFor={`${formId}-progresso`}
								hint="Número inteiro de 0 a 99. Com 100%, marque a inscrição como concluída."
								error={error?.field === "progress" ? error.message : undefined}
								required
							>
								<input
									id={`${formId}-progresso`}
									type="number"
									inputMode="numeric"
									min={0}
									max={99}
									step={1}
									value={progressText}
									onChange={(event) => {
										setProgressText(event.target.value);
										setError(null);
									}}
									className={`admin-input bo-inscricoes-progress-input${error?.field === "progress" ? " admin-input-error" : ""}`}
									aria-describedby={`${formId}-progresso-${error?.field === "progress" ? "erro" : "ajuda"}`}
									aria-invalid={error?.field === "progress" ? true : undefined}
								/>
							</Field>
						) : null}

						<ProgressBar
							label="Como fica o progresso"
							value={nextProgress ?? 0}
							tone={status === "completed" ? "success" : "brand"}
							valueLabel={nextProgress === null ? "—" : `${nextProgress}%`}
						/>

						{error && error.field !== "progress" ? <Alert tone="danger">{error.message}</Alert> : null}
					</form>
				)}
			</AdminModal>
		</>
	);
}
