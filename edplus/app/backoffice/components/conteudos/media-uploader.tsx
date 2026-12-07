"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { ProgressBar } from "@/app/backoffice/components/ui";
import { formatBytes } from "./format";

type UploadState = "waiting" | "sending" | "done" | "error";

type Upload = {
	key: string;
	name: string;
	size: number;
	state: UploadState;
	// 0 a 100, enquanto o ficheiro segue para o servidor.
	progress: number;
	error?: string;
};

// Envia um ficheiro para /api/admin/media. Usa XMLHttpRequest porque o fetch não
// dá a conhecer o progresso do envio.
function sendFile(file: File, onProgress: (percent: number) => void): Promise<void> {
	return new Promise((resolve, reject) => {
		const request = new XMLHttpRequest();
		request.open("POST", "/api/admin/media");
		request.responseType = "json";
		request.upload.onprogress = (event) => {
			if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
		};
		request.onload = () => {
			const body = (request.response ?? {}) as { url?: string; error?: string };
			if (request.status >= 200 && request.status < 300 && body.url) {
				resolve();
				return;
			}
			if (request.status === 401) {
				reject(new Error(body.error ?? "A sessão terminou ou o seu perfil não pode carregar ficheiros."));
				return;
			}
			if (request.status === 413) {
				reject(new Error("O servidor recusou o ficheiro por ser demasiado grande."));
				return;
			}
			reject(new Error(body.error ?? "Não foi possível guardar o ficheiro."));
		};
		request.onerror = () => reject(new Error("Sem ligação ao servidor. Verifique a rede e tente de novo."));
		request.onabort = () => reject(new Error("Envio cancelado."));
		const body = new FormData();
		body.append("file", file);
		request.send(body);
	});
}

// Zona de carregamento da biblioteca: escolher ou arrastar vários ficheiros, com o
// progresso e o erro de cada um. Só é desenhada para quem tem content.manage.
export default function MediaUploader({
	maxBytes,
	types,
	typesLabel,
}: {
	// Limite por ficheiro (o mesmo que o servidor aplica).
	maxBytes: number;
	// Tipos MIME aceites pelo servidor.
	types: readonly string[];
	// Os mesmos tipos por extenso: "JPG, PNG, WebP, GIF ou AVIF".
	typesLabel: string;
}) {
	const router = useRouter();
	const inputRef = useRef<HTMLInputElement>(null);
	const [uploads, setUploads] = useState<Upload[]>([]);
	const [dragging, setDragging] = useState(false);
	const queue = useRef<{ key: string; file: File }[]>([]);
	const running = useRef(false);
	const counter = useRef(0);

	const patch = useCallback((key: string, change: Partial<Upload>) => {
		setUploads((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
	}, []);

	// Um ficheiro de cada vez: o progresso de cada um lê-se bem e o servidor não é inundado.
	const drain = useCallback(async () => {
		if (running.current) return;
		running.current = true;
		let uploaded = 0;
		while (queue.current.length) {
			const { key, file } = queue.current.shift()!;
			patch(key, { state: "sending", progress: 0 });
			try {
				await sendFile(file, (progress) => patch(key, { progress }));
				patch(key, { state: "done", progress: 100 });
				uploaded += 1;
			} catch (error) {
				patch(key, {
					state: "error",
					error: error instanceof Error ? error.message : "Não foi possível guardar o ficheiro.",
				});
			}
		}
		running.current = false;
		// A grelha vem do servidor: volta a pedi-la com os ficheiros novos.
		if (uploaded > 0) router.refresh();
	}, [patch, router]);

	const add = useCallback(
		(files: FileList | File[] | null | undefined) => {
			const list = files ? [...files] : [];
			if (!list.length) return;
			const next: Upload[] = [];
			for (const file of list) {
				counter.current += 1;
				const key = `envio-${counter.current}`;
				// Validação imediata, com as regras do servidor (que continua a ser quem decide).
				let error: string | undefined;
				if (!types.includes(file.type)) error = `Formato não suportado. Use ${typesLabel}.`;
				else if (file.size === 0) error = "O ficheiro está vazio.";
				else if (file.size > maxBytes) {
					error = `Tem ${formatBytes(file.size)}: o limite é de ${formatBytes(maxBytes)} por ficheiro.`;
				}
				next.push({
					key,
					name: file.name,
					size: file.size,
					state: error ? "error" : "waiting",
					progress: 0,
					error,
				});
				if (!error) queue.current.push({ key, file });
			}
			setUploads((current) => [...next, ...current]);
			void drain();
		},
		[drain, maxBytes, types, typesLabel]
	);

	// Sair da página a meio de um envio perde os ficheiros em fila.
	const busy = uploads.some((item) => item.state === "waiting" || item.state === "sending");
	useEffect(() => {
		if (!busy) return;
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [busy]);

	function onDrop(event: DragEvent<HTMLDivElement>) {
		event.preventDefault();
		setDragging(false);
		add(event.dataTransfer.files);
	}

	const done = uploads.filter((item) => item.state === "done").length;
	const failed = uploads.filter((item) => item.state === "error").length;
	const summary = busy
		? `A carregar ${uploads.length - done - failed} de ${uploads.length}...`
		: uploads.length
			? [
					done ? `${done} ${done === 1 ? "ficheiro carregado" : "ficheiros carregados"}` : "",
					failed ? `${failed} com erro` : "",
				]
					.filter(Boolean)
					.join(", ") + "."
			: "";

	return (
		<section className="bo-conteudos-upload" aria-label="Carregar ficheiros">
			<div
				className={`bo-conteudos-dropzone${dragging ? " is-dragging" : ""}`}
				onDragOver={(event) => {
					event.preventDefault();
					setDragging(true);
				}}
				onDragLeave={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
				}}
				onDrop={onDrop}
			>
				<span className="bo-conteudos-dropzone-icon" aria-hidden>
					<i className="ph ph-cloud-arrow-up" />
				</span>
				<div className="bo-conteudos-dropzone-text">
					<p className="bo-strong">Arraste imagens para aqui ou escolha-as no computador</p>
					<p className="bo-muted bo-text-13">
						{typesLabel}, até {formatBytes(maxBytes)} cada. Pode carregar várias de uma vez.
					</p>
				</div>
				<button type="button" className="admin-btn admin-btn-secondary" onClick={() => inputRef.current?.click()}>
					<i className="ph ph-upload-simple" aria-hidden />
					Escolher ficheiros
				</button>
				<input
					ref={inputRef}
					type="file"
					accept={types.join(",")}
					multiple
					hidden
					onChange={(event) => {
						add(event.target.files);
						event.target.value = "";
					}}
				/>
			</div>

			<p className="sr-only" role="status" aria-live="polite">
				{summary}
			</p>

			{uploads.length ? (
				<div className="bo-conteudos-uploads">
					<div className="bo-conteudos-uploads-head">
						<span className="bo-text-13 bo-muted" aria-hidden>
							{summary}
						</span>
						{!busy ? (
							<button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setUploads([])}>
								Limpar lista
							</button>
						) : null}
					</div>
					<ul>
						{uploads.map((item) => (
							<li key={item.key} className={`is-${item.state}`}>
								<i
									className={`ph ${
										item.state === "done"
											? "ph-check-circle"
											: item.state === "error"
												? "ph-warning-circle"
												: "ph-image"
									}`}
									aria-hidden
								/>
								<div className="bo-conteudos-upload-main">
									<p className="bo-conteudos-upload-name">
										<span className="bo-truncate" title={item.name}>
											{item.name}
										</span>
										<span className="bo-muted bo-num">{formatBytes(item.size)}</span>
									</p>
									{item.state === "error" ? (
										<p className="bo-conteudos-upload-error" role="alert">
											{item.error}
										</p>
									) : item.state === "done" ? (
										<p className="bo-conteudos-upload-ok">Carregado</p>
									) : (
										<ProgressBar
											value={item.progress}
											size="sm"
											tone="brand"
											label={item.state === "waiting" ? "Em fila" : "A enviar"}
											valueLabel={item.state === "waiting" ? "" : `${item.progress}%`}
										/>
									)}
								</div>
							</li>
						))}
					</ul>
				</div>
			) : null}
		</section>
	);
}
