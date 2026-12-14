"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { setEnrolmentStatus } from "@/app/actions/admin/enrolments";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, Field, usePermissions } from "@/app/backoffice/components/ui";
import type { EnrollmentStatus } from "@/db/schema/orders";
import { ENROLMENT_STATUS_LABEL } from "./meta";

const STATUSES: EnrollmentStatus[] = ["not_started", "in_progress", "completed"];

// Alterar o estado (e o progresso) de uma inscrição, a partir da lista de inscritos de
// um programa. Só aparece a quem tem enrolments.manage; o servidor volta a verificar.
export default function EnrolmentEdit({
	id,
	learner,
	status,
	progress,
}: {
	id: string;
	learner: string;
	status: EnrollmentStatus;
	progress: number;
}) {
	const router = useRouter();
	const { can } = usePermissions();
	const [open, setOpen] = useState(false);
	const [pending, startTransition] = useTransition();
	const [nextStatus, setNextStatus] = useState<EnrollmentStatus>(status);
	const [nextProgress, setNextProgress] = useState(String(Math.min(progress, 99)));
	const [error, setError] = useState<{ text: string; field?: string } | null>(null);
	const [done, setDone] = useState("");

	if (!can("enrolments.manage")) return null;

	function show() {
		setNextStatus(status);
		setNextProgress(String(Math.min(progress, 99)));
		setError(null);
		setDone("");
		setOpen(true);
	}

	function close() {
		if (!pending) setOpen(false);
	}

	function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);

		let value: number | undefined;
		if (nextStatus === "in_progress") {
			const text = nextProgress.trim();
			if (!/^\d{1,2}$/.test(text)) {
				setError({ text: "Indique o progresso com um número inteiro entre 0 e 99.", field: "progress" });
				return;
			}
			value = Number.parseInt(text, 10);
		}

		startTransition(async () => {
			const result = await setEnrolmentStatus(id, nextStatus, value);
			if (!result.ok) {
				setError({ text: result.error, field: result.field });
				return;
			}
			setOpen(false);
			setDone(`Inscrição de ${learner} actualizada: ${ENROLMENT_STATUS_LABEL[result.status]}.`);
			router.refresh();
		});
	}

	const formId = `inscricao-${id}`;
	const statusError = error?.field === "status" ? error.text : undefined;
	const progressError = error?.field === "progress" ? error.text : undefined;

	return (
		// O contentor (relativo) prende a mensagem para leitores de ecrã dentro da tabela.
		<div className="bo-programas-actions is-row">
			<button
				type="button"
				className="admin-btn admin-btn-outline admin-btn-sm"
				onClick={show}
				aria-label={`Alterar a inscrição de ${learner}`}
			>
				Alterar
			</button>
			<span className="sr-only" role="status" aria-live="polite">
				{done}
			</span>

			<AdminModal
				open={open}
				onClose={close}
				title="Alterar a inscrição"
				description={learner}
				size="sm"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-ghost" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button aria-busy={pending || undefined} type="submit" form={formId} className="admin-btn admin-btn-primary" disabled={pending}>
							{pending ? "A guardar…" : "Guardar"}
						</button>
					</>
				}
			>
				<form id={formId} onSubmit={onSubmit} noValidate className="bo-stack-sm">
					<Field label="Estado" htmlFor={`${formId}-estado`} error={statusError}>
						<select
							id={`${formId}-estado`}
							className={`admin-input form-select${statusError ? " admin-input-error" : ""}`}
							value={nextStatus}
							onChange={(event) => {
								setNextStatus(event.target.value as EnrollmentStatus);
								setError(null);
							}}
							aria-invalid={statusError ? true : undefined}
							aria-describedby={statusError ? `${formId}-estado-erro` : undefined}
							data-autofocus
						>
							{STATUSES.map((value) => (
								<option key={value} value={value}>
									{ENROLMENT_STATUS_LABEL[value]}
								</option>
							))}
						</select>
					</Field>

					{nextStatus === "in_progress" ? (
						<Field
							label="Progresso (%)"
							htmlFor={`${formId}-progresso`}
							error={progressError}
							hint="De 0 a 99. Com 100 %, marque a inscrição como concluída."
						>
							<input
								id={`${formId}-progresso`}
								className={`admin-input${progressError ? " admin-input-error" : ""}`}
								inputMode="numeric"
								value={nextProgress}
								onChange={(event) => {
									setNextProgress(event.target.value);
									setError(null);
								}}
								aria-invalid={progressError ? true : undefined}
								aria-describedby={progressError ? `${formId}-progresso-erro` : `${formId}-progresso-ajuda`}
								autoComplete="off"
							/>
						</Field>
					) : (
						<p className="admin-help">
							{nextStatus === "completed"
								? "O progresso passa a 100 % e fica registada a data de conclusão."
								: "O progresso volta a 0 % e a data de conclusão é retirada."}
						</p>
					)}

					{error && !statusError && !progressError ? <Alert tone="danger">{error.text}</Alert> : null}
				</form>
			</AdminModal>
		</div>
	);
}
