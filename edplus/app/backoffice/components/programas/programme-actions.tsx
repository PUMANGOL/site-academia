"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { deleteCourse, updateCourseStatus } from "@/app/actions/admin/courses";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { queueFlash, useFlash } from "@/app/backoffice/components/inscricoes/flash";
import { Alert, startNavigation, usePermissions } from "@/app/backoffice/components/ui";
import type { CourseStatus } from "@/db/schema/types";
import { enrolledLabel } from "./meta";

type Confirm = "unpublish" | "archive" | "delete" | null;

type Feedback = { tone: "success" | "danger"; text: string } | null;

const DONE_TEXT: Record<CourseStatus, string> = {
	published: "Programa publicado.",
	draft: "Programa em rascunho: já não aparece no site.",
	archived: "Programa arquivado.",
};

// Acções rápidas de um programa: publicar, despublicar, arquivar e eliminar.
// "row" para a linha da lista; "header" para o cabeçalho da página do programa.
// Só aparecem a quem tem courses.manage; a acção no servidor volta a verificar.
export default function ProgrammeActions({
	id,
	title,
	slug,
	status,
	enrolled,
	variant = "row",
	canSeeEnrolees = false,
}: {
	id: string;
	title: string;
	slug: string;
	status: CourseStatus;
	enrolled: number;
	variant?: "row" | "header";
	// Mostra a ligação para os inscritos (enrolments.view ou enrolments.own).
	canSeeEnrolees?: boolean;
}) {
	const router = useRouter();
	const { can } = usePermissions();
	const flash = useFlash();
	const [pending, startTransition] = useTransition();
	const [confirm, setConfirm] = useState<Confirm>(null);
	const [modalError, setModalError] = useState("");
	const [feedback, setFeedback] = useState<Feedback>(null);

	// A confirmação de sucesso sai sozinha; um erro fica até à acção seguinte.
	useEffect(() => {
		if (feedback?.tone !== "success") return;
		const timer = window.setTimeout(() => setFeedback(null), 6000);
		return () => window.clearTimeout(timer);
	}, [feedback]);

	const base = `/backoffice/cursos/${id}`;
	const isRow = variant === "row";

	if (!can("courses.manage")) {
		return isRow ? (
			<Link href={base} className="admin-btn admin-btn-ghost admin-btn-icon admin-btn-sm" aria-label={`Abrir ${title}`}>
				<i className="ph ph-caret-right" aria-hidden />
			</Link>
		) : null;
	}

	function closeConfirm() {
		if (pending) return;
		setConfirm(null);
		setModalError("");
	}

	function changeStatus(next: CourseStatus, fromModal: boolean) {
		setFeedback(null);
		setModalError("");
		startTransition(async () => {
			const result = await updateCourseStatus(id, next);
			if (!result.ok) {
				if (fromModal) setModalError(result.error);
				else setFeedback({ tone: "danger", text: result.error });
				return;
			}
			setConfirm(null);
			setFeedback({ tone: "success", text: DONE_TEXT[next] });
			router.refresh();
		});
	}

	function remove() {
		setModalError("");
		startTransition(async () => {
			const result = await deleteCourse(id);
			// O servidor recusa quando há inscrições ou encomendas: a razão fica à vista.
			if (!result.ok) {
				setModalError(result.error);
				return;
			}
			setConfirm(null);
			// A linha (ou a página do programa) deixa de existir: a confirmação fica na faixa por
			// cima da lista, que recebe o foco. Do cabeçalho, segue para a lista com a navegação.
			const done = { tone: "success" as const, message: `Programa «${title}» eliminado.`, focus: true };
			if (isRow) {
				flash.show(done);
				router.refresh();
			} else {
				queueFlash("/backoffice/cursos", done);
				startNavigation();
				router.push("/backoffice/cursos");
			}
		});
	}

	const blockedByEnrolees = enrolled > 0;

	return (
		<div className={`bo-programas-actions${isRow ? " is-row" : ""}`}>
			<div className="bo-programas-actions-buttons">
				{isRow ? null : status === "published" ? (
					<button
						type="button"
						className="admin-btn admin-btn-outline"
						onClick={() => setConfirm("unpublish")}
						disabled={pending}
					>
						Despublicar
					</button>
				) : (
					<button
						type="button"
						className="admin-btn admin-btn-primary"
						onClick={() => changeStatus("published", false)}
						disabled={pending}
					>
						<i className="ph ph-paper-plane-tilt" aria-hidden />
						{pending && !confirm ? "A publicar…" : "Publicar"}
					</button>
				)}

				<AdminDropdown
					label={`Acções para ${title}`}
					trigger={
						<button
							type="button"
							className={`admin-btn admin-btn-icon ${isRow ? "admin-btn-ghost admin-btn-sm" : "admin-btn-outline"}`}
							aria-label={`Acções para ${title}`}
							aria-busy={pending || undefined}
						>
							<i className={`ph ${pending && isRow ? "ph-circle-notch bo-programas-spin" : "ph-dots-three-outline"}`} aria-hidden />
						</button>
					}
				>
					{isRow ? (
						<>
							<AdminDropdownItem href={base}>
								<i className="ph ph-chart-bar" aria-hidden />
								Abrir resumo
							</AdminDropdownItem>
							<AdminDropdownItem href={`${base}?separador=editar`}>
								<i className="ph ph-pencil-simple" aria-hidden />
								Editar
							</AdminDropdownItem>
							{canSeeEnrolees ? (
								<AdminDropdownItem href={`${base}?separador=inscritos`}>
									<i className="ph ph-users" aria-hidden />
									Ver inscritos
								</AdminDropdownItem>
							) : null}
						</>
					) : null}
					{status === "published" ? (
						<AdminDropdownItem href={`/courses/${slug}`} target="_blank">
							<i className="ph ph-arrow-square-out" aria-hidden />
							Ver no site
						</AdminDropdownItem>
					) : null}
					{isRow ? <AdminDropdownSeparator /> : null}
					{!isRow ? null : status === "published" ? (
						<AdminDropdownItem onSelect={() => setConfirm("unpublish")} disabled={pending}>
							<i className="ph ph-eye-slash" aria-hidden />
							Despublicar
						</AdminDropdownItem>
					) : (
						<AdminDropdownItem onSelect={() => changeStatus("published", false)} disabled={pending}>
							<i className="ph ph-paper-plane-tilt" aria-hidden />
							Publicar
						</AdminDropdownItem>
					)}
					{status === "archived" ? (
						<AdminDropdownItem onSelect={() => changeStatus("draft", false)} disabled={pending}>
							<i className="ph ph-arrow-counter-clockwise" aria-hidden />
							Repor como rascunho
						</AdminDropdownItem>
					) : (
						<AdminDropdownItem onSelect={() => setConfirm("archive")} disabled={pending}>
							<i className="ph ph-archive" aria-hidden />
							Arquivar
						</AdminDropdownItem>
					)}
					<AdminDropdownSeparator />
					<AdminDropdownItem danger onSelect={() => setConfirm("delete")} disabled={pending}>
						<i className="ph ph-trash" aria-hidden />
						Eliminar
					</AdminDropdownItem>
				</AdminDropdown>
			</div>

			<p
				// Numa linha da lista o sucesso vê-se na etiqueta de estado: a frase fica só para
				// leitores de ecrã, para a coluna não mudar de largura. Um erro fica sempre à vista.
				className={`bo-programas-actions-feedback${feedback ? ` is-${feedback.tone}` : ""}${
					isRow && feedback?.tone !== "danger" ? " sr-only" : ""
				}`}
				role={feedback?.tone === "danger" ? "alert" : "status"}
				aria-live={feedback?.tone === "danger" ? "assertive" : "polite"}
			>
				{feedback ? (
					<>
						<i className={`ph ${feedback.tone === "danger" ? "ph-warning-circle" : "ph-check-circle"}`} aria-hidden />
						{feedback.text}
					</>
				) : null}
			</p>

			<AdminModal
				open={confirm === "unpublish"}
				onClose={closeConfirm}
				title="Despublicar o programa?"
				description={title}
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
							onClick={() => changeStatus("draft", true)}
							disabled={pending}
						>
							{pending ? "A despublicar…" : "Despublicar"}
						</button>
					</>
				}
			>
				<p>
					O programa volta a rascunho e deixa de aparecer no catálogo e no calendário do site. Os pedidos e as
					inscrições mantêm-se.
				</p>
				{modalError ? <Alert tone="danger">{modalError}</Alert> : null}
			</AdminModal>

			<AdminModal
				open={confirm === "archive"}
				onClose={closeConfirm}
				title="Arquivar o programa?"
				description={title}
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
							onClick={() => changeStatus("archived", true)}
							disabled={pending}
						>
							{pending ? "A arquivar…" : "Arquivar"}
						</button>
					</>
				}
			>
				<p>
					O programa sai do site, mas fica guardado com os seus pedidos e inscrições. Pode repô-lo como rascunho
					mais tarde.
				</p>
				{modalError ? <Alert tone="danger">{modalError}</Alert> : null}
			</AdminModal>

			<AdminModal
				open={confirm === "delete"}
				onClose={closeConfirm}
				title={blockedByEnrolees ? "Este programa não pode ser eliminado" : "Eliminar o programa?"}
				description={title}
				size="sm"
				footer={
					blockedByEnrolees ? (
						<>
							<button type="button" className="admin-btn admin-btn-ghost" onClick={closeConfirm} disabled={pending}>
								Fechar
							</button>
							{status !== "archived" ? (
								<button
									aria-busy={pending || undefined}
									type="button"
									className="admin-btn admin-btn-primary"
									onClick={() => changeStatus("archived", true)}
									disabled={pending}
								>
									{pending ? "A arquivar…" : "Arquivar em vez disso"}
								</button>
							) : null}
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
				{blockedByEnrolees ? (
					<p>
						Tem {enrolledLabel(enrolled)}: eliminar o programa apagaria o historial dessas pessoas.
						{status !== "archived"
							? " Arquive-o para o retirar do site sem perder nada."
							: " Já está arquivado, por isso não aparece no site."}
					</p>
				) : (
					<p>
						O programa, as suas ligações a formadores e categorias e a página no site deixam de existir. Esta
						acção não pode ser desfeita.
					</p>
				)}
				{modalError ? <Alert tone="danger">{modalError}</Alert> : null}
			</AdminModal>
		</div>
	);
}
