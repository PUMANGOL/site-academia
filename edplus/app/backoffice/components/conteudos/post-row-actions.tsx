"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deletePost, updatePostStatus } from "@/app/actions/admin/posts";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert } from "@/app/backoffice/components/ui";
import type { ContentStatus } from "@/db/schema";
import { useFeedback } from "./feedback";

type Intent = "publish" | "unpublish" | "archive" | "delete";

type PostRef = { id: string; slug: string; title: string; status: ContentStatus };

// O que cada confirmação diz e faz. As frases explicam o efeito no site, não o nome técnico do estado.
function describe(intent: Intent, post: PostRef) {
	const path = `/noticias/${post.slug}`;
	switch (intent) {
		case "publish":
			return {
				title: "Publicar a notícia?",
				body: `A notícia fica visível no site, em ${path}.`,
				confirm: "Publicar",
				pending: "A publicar...",
				done: "Notícia publicada.",
				danger: false,
			};
		case "unpublish":
			return {
				title: "Retirar a notícia do site?",
				body:
					post.status === "published"
						? `A notícia volta a rascunho e deixa de aparecer no site. Quem abrir ${path} encontra uma página não encontrada.`
						: "A notícia volta a rascunho. Continua fora do site até ser publicada.",
				confirm: "Passar a rascunho",
				pending: "A guardar...",
				done: "A notícia passou a rascunho.",
				danger: false,
			};
		case "archive":
			return {
				title: "Arquivar a notícia?",
				body:
					post.status === "published"
						? "A notícia deixa de aparecer no site e fica guardada no arquivo. Pode voltar a publicá-la mais tarde."
						: "A notícia fica guardada no arquivo, fora do site. Pode voltar a publicá-la mais tarde.",
				confirm: "Arquivar",
				pending: "A arquivar...",
				done: "Notícia arquivada.",
				danger: false,
			};
		case "delete":
			return {
				title: "Eliminar a notícia?",
				body:
					post.status === "published"
						? "A notícia sai do site e é apagada de vez, com o texto e as traduções. Esta acção não pode ser desfeita."
						: "A notícia é apagada de vez, com o texto e as traduções. Esta acção não pode ser desfeita.",
				confirm: "Eliminar",
				pending: "A eliminar...",
				done: "Notícia eliminada.",
				danger: true,
			};
	}
}

// Menu de acções de uma linha da lista de notícias (só para quem tem content.manage).
export default function PostRowActions({ post }: { post: PostRef }) {
	const router = useRouter();
	const notify = useFeedback();
	const [intent, setIntent] = useState<Intent | null>(null);
	const [error, setError] = useState("");
	const [pending, startTransition] = useTransition();

	function open(next: Intent) {
		setError("");
		setIntent(next);
	}

	function close() {
		if (pending) return;
		setIntent(null);
		setError("");
	}

	function confirm() {
		if (!intent) return;
		const copy = describe(intent, post);
		setError("");
		startTransition(async () => {
			const result =
				intent === "delete"
					? await deletePost(post.id)
					: await updatePostStatus(
							post.id,
							intent === "publish" ? "published" : intent === "archive" ? "archived" : "draft"
						);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setIntent(null);
			notify(copy.done);
			router.refresh();
		});
	}

	const copy = intent ? describe(intent, post) : null;

	return (
		<>
			<AdminDropdown
				label={`Acções da notícia ${post.title}`}
				trigger={
					<button type="button" className="admin-btn admin-btn-ghost admin-btn-icon" disabled={pending}>
						<i className="ph ph-dots-three-outline" aria-hidden />
						<span className="sr-only">Acções da notícia {post.title}</span>
					</button>
				}
			>
				<AdminDropdownItem href={`/backoffice/noticias/${post.id}`}>
					<i className="ph ph-pencil-simple" aria-hidden />
					Editar
				</AdminDropdownItem>
				{post.status === "published" ? (
					<AdminDropdownItem href={`/noticias/${post.slug}`} target="_blank">
						<i className="ph ph-arrow-square-out" aria-hidden />
						Ver no site
					</AdminDropdownItem>
				) : (
					<AdminDropdownItem onSelect={() => open("publish")}>
						<i className="ph ph-paper-plane-tilt" aria-hidden />
						Publicar
					</AdminDropdownItem>
				)}
				{post.status !== "draft" ? (
					<AdminDropdownItem onSelect={() => open("unpublish")}>
						<i className="ph ph-arrow-u-up-left" aria-hidden />
						{post.status === "published" ? "Retirar do site" : "Passar a rascunho"}
					</AdminDropdownItem>
				) : null}
				{post.status !== "archived" ? (
					<AdminDropdownItem onSelect={() => open("archive")}>
						<i className="ph ph-archive" aria-hidden />
						Arquivar
					</AdminDropdownItem>
				) : null}
				<AdminDropdownSeparator />
				<AdminDropdownItem danger onSelect={() => open("delete")}>
					<i className="ph ph-trash" aria-hidden />
					Eliminar
				</AdminDropdownItem>
			</AdminDropdown>

			<AdminModal
				open={intent !== null}
				onClose={close}
				title={copy?.title ?? ""}
				description={`«${post.title}»`}
				size="sm"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button
							type="button"
							className={`admin-btn ${copy?.danger ? "admin-btn-danger" : "admin-btn-primary"}`}
							onClick={confirm}
							disabled={pending}
						>
							{pending ? copy?.pending : copy?.confirm}
						</button>
					</>
				}
			>
				<div className="bo-stack-sm">
					<p>{copy?.body}</p>
					{error ? <Alert tone="danger">{error}</Alert> : null}
				</div>
			</AdminModal>
		</>
	);
}
