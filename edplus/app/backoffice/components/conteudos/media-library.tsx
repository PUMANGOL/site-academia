"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteMedia } from "@/app/actions/admin/media";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, DefinitionList } from "@/app/backoffice/components/ui";
import { formatDateTime } from "@/lib/backoffice-period";
import { useFeedback } from "./feedback";
import { formatBytes, isImageType, mimeIcon, mimeLabel } from "./format";

// Linha de listMedia (db/queries/backoffice), já serializável.
export type MediaItem = {
	id: string;
	url: string;
	originalName: string;
	mimeType: string;
	size: number;
	alt: string;
	uploadedBy: { id: string; name: string } | null;
	createdAt: string;
};

// Copia texto para a área de transferência. navigator.clipboard só existe em contexto
// seguro (https ou localhost); o backoffice também é aberto por IP, daí a alternativa.
async function copyText(text: string): Promise<boolean> {
	try {
		if (navigator.clipboard && window.isSecureContext) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		// Segue para a alternativa.
	}
	try {
		const area = document.createElement("textarea");
		area.value = text;
		area.setAttribute("readonly", "");
		area.style.position = "fixed";
		area.style.opacity = "0";
		document.body.appendChild(area);
		area.select();
		const ok = document.execCommand("copy");
		area.remove();
		return ok;
	} catch {
		return false;
	}
}

// Miniatura: a própria imagem; o ícone do tipo quando não é imagem ou quando o ficheiro falha.
function Thumbnail({ item, large = false }: { item: MediaItem; large?: boolean }) {
	const [failed, setFailed] = useState(false);
	const [size, setSize] = useState<{ width: number; height: number } | null>(null);

	if (!isImageType(item.mimeType) || failed) {
		return (
			<span className="bo-conteudos-media-fallback">
				<i className={`ph ${failed ? "ph-image-broken" : mimeIcon(item.mimeType)}`} aria-hidden />
				<span>{failed ? "Ficheiro em falta" : mimeLabel(item.mimeType)}</span>
			</span>
		);
	}

	return (
		<>
			{/* eslint-disable-next-line @next/next/no-img-element -- ficheiros enviados, servidos por /media */}
			<img
				src={item.url}
				alt={large ? item.alt : ""}
				loading={large ? undefined : "lazy"}
				onError={() => setFailed(true)}
				onLoad={(event) =>
					setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
				}
			/>
			{large && size ? (
				<span className="bo-conteudos-media-size">
					{size.width} × {size.height} px
				</span>
			) : null}
		</>
	);
}

// Grelha da biblioteca de ficheiros: miniatura, dados, copiar endereço, detalhes e eliminar.
export default function MediaLibrary({ items, canManage }: { items: readonly MediaItem[]; canManage: boolean }) {
	const router = useRouter();
	const notify = useFeedback();
	const [detail, setDetail] = useState<MediaItem | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
	const [error, setError] = useState("");
	const [pending, startTransition] = useTransition();

	async function copy(item: MediaItem, absolute = false) {
		const text = absolute ? new URL(item.url, window.location.origin).toString() : item.url;
		const ok = await copyText(text);
		if (ok) notify(absolute ? "Ligação completa copiada." : `Endereço copiado: ${item.url}`);
		else notify("Não foi possível copiar. Seleccione o endereço nos detalhes do ficheiro e copie-o à mão.", "danger");
	}

	function askDelete(item: MediaItem) {
		setError("");
		setDetail(null);
		setDeleteTarget(item);
	}

	function closeDelete() {
		if (pending) return;
		setDeleteTarget(null);
		setError("");
	}

	function confirmDelete() {
		if (!deleteTarget) return;
		const target = deleteTarget;
		setError("");
		startTransition(async () => {
			const result = await deleteMedia(target.id);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setDeleteTarget(null);
			notify(`Ficheiro «${target.originalName}» eliminado.`);
			router.refresh();
		});
	}

	return (
		<>
			<ul className="bo-conteudos-media-grid">
				{items.map((item) => (
					<li key={item.id} className="bo-conteudos-media-card">
						<button
							type="button"
							className="bo-conteudos-media-thumb"
							onClick={() => setDetail(item)}
							aria-label={`Ver detalhes de ${item.originalName}`}
						>
							<Thumbnail item={item} />
						</button>
						<div className="bo-conteudos-media-body">
							<p className="bo-conteudos-media-name" title={item.originalName}>
								{item.originalName}
							</p>
							<p className="bo-conteudos-media-meta">
								<span className="bo-conteudos-media-type">{mimeLabel(item.mimeType)}</span>
								<span className="bo-num">{formatBytes(item.size)}</span>
							</p>
							<p className="bo-conteudos-media-meta">
								<time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
							</p>
							<p className="bo-conteudos-media-meta bo-truncate">
								{item.uploadedBy ? `Por ${item.uploadedBy.name}` : "Conta removida"}
							</p>
						</div>
						<div className="bo-conteudos-media-actions">
							{/* Botões de tamanho normal: são alvos de toque de 40 px no telemóvel. */}
							<button
								type="button"
								className="admin-btn admin-btn-outline bo-conteudos-media-copy"
								onClick={() => copy(item)}
								aria-label={`Copiar endereço de ${item.originalName}`}
							>
								<i className="ph ph-copy" aria-hidden />
								{/* Um só bloco de texto: a palavra que se esconde em ecrãs estreitos não leva o espaço do botão. */}
								<span>
									Copiar<span className="bo-conteudos-wide-only"> endereço</span>
								</span>
							</button>
							<AdminDropdown
								label={`Mais acções para ${item.originalName}`}
								trigger={
									<button type="button" className="admin-btn admin-btn-ghost admin-btn-icon">
										<i className="ph ph-dots-three-outline" aria-hidden />
										<span className="sr-only">Mais acções para {item.originalName}</span>
									</button>
								}
							>
								<AdminDropdownItem onSelect={() => setDetail(item)}>
									<i className="ph ph-info" aria-hidden />
									Ver detalhes
								</AdminDropdownItem>
								<AdminDropdownItem href={item.url} target="_blank">
									<i className="ph ph-arrow-square-out" aria-hidden />
									Abrir num novo separador
								</AdminDropdownItem>
								<AdminDropdownItem onSelect={() => copy(item, true)}>
									<i className="ph ph-link" aria-hidden />
									Copiar ligação completa
								</AdminDropdownItem>
								{canManage ? (
									<>
										<AdminDropdownSeparator />
										<AdminDropdownItem danger onSelect={() => askDelete(item)}>
											<i className="ph ph-trash" aria-hidden />
											Eliminar
										</AdminDropdownItem>
									</>
								) : null}
							</AdminDropdown>
						</div>
					</li>
				))}
			</ul>

			<AdminModal
				open={detail !== null}
				onClose={() => setDetail(null)}
				title={detail?.originalName ?? ""}
				description="Detalhes do ficheiro"
				size="lg"
				footer={
					detail ? (
						<>
							{canManage ? (
								<button
									type="button"
									className="admin-btn admin-btn-danger-outline bo-conteudos-modal-start"
									onClick={() => askDelete(detail)}
								>
									<i className="ph ph-trash" aria-hidden />
									Eliminar
								</button>
							) : null}
							<a href={detail.url} target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn-outline">
								<i className="ph ph-arrow-square-out" aria-hidden />
								Abrir
							</a>
							<button type="button" className="admin-btn admin-btn-primary" onClick={() => copy(detail)}>
								<i className="ph ph-copy" aria-hidden />
								Copiar endereço
							</button>
						</>
					) : null
				}
			>
				{detail ? (
					<div className="bo-conteudos-media-detail">
						<div className="bo-conteudos-media-preview">
							<Thumbnail key={detail.id} item={detail} large />
						</div>
						<DefinitionList
							items={[
								{ label: "Tipo", value: mimeLabel(detail.mimeType) },
								{ label: "Tamanho", value: formatBytes(detail.size) },
								{ label: "Carregado em", value: formatDateTime(detail.createdAt) },
								{ label: "Carregado por", value: detail.uploadedBy?.name ?? "Conta removida" },
								{
									label: "Endereço",
									value: (
										<input
											className="admin-input admin-input-sm bo-conteudos-url"
											value={detail.url}
											readOnly
											aria-label="Endereço do ficheiro"
											onFocus={(event) => event.currentTarget.select()}
										/>
									),
								},
							]}
						/>
						<p className="admin-help">
							Cole este endereço nos campos de imagem das notícias, das páginas, dos programas e dos formadores.
						</p>
					</div>
				) : null}
			</AdminModal>

			<AdminModal
				open={deleteTarget !== null}
				onClose={closeDelete}
				title="Eliminar o ficheiro?"
				description={deleteTarget ? `«${deleteTarget.originalName}» · ${formatBytes(deleteTarget.size)}` : undefined}
				size="sm"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={closeDelete} disabled={pending}>
							Cancelar
						</button>
						<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-danger" onClick={confirmDelete} disabled={pending}>
							{pending ? "A eliminar…" : "Eliminar mesmo assim"}
						</button>
					</>
				}
			>
				<div className="bo-stack-sm">
					<Alert tone="warning" title="O sistema não sabe se este ficheiro ainda está a ser usado.">
						Se alguma página, notícia, programa ou formador o mostrar, essa imagem deixa de aparecer no site.
					</Alert>
					<p>O ficheiro é apagado de vez. Esta acção não pode ser desfeita.</p>
					{error ? <Alert tone="danger">{error}</Alert> : null}
				</div>
			</AdminModal>
		</>
	);
}
