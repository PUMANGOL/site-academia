"use client";

import { useEffect, useRef, useState } from "react";

// Botão "Copiar": põe o texto na área de transferência e confirma em voz e em texto.
// Sem acesso à área de transferência (página sem HTTPS, permissão recusada) diz que
// não conseguiu, para a pessoa copiar à mão.
export function CopyButton({
	text,
	label = "Copiar",
	copiedLabel = "Copiado",
	describedBy,
	className = "admin-btn admin-btn-outline",
	icon = "ph-copy",
}: {
	text: string;
	label?: string;
	copiedLabel?: string;
	// id do elemento que diz o que se copia (para o leitor de ecrã).
	describedBy?: string;
	className?: string;
	icon?: string;
}) {
	const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => () => {
		if (timer.current) clearTimeout(timer.current);
	}, []);

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			setState("copied");
		} catch {
			setState("failed");
		}
		if (timer.current) clearTimeout(timer.current);
		timer.current = setTimeout(() => setState("idle"), 2500);
	}

	return (
		<>
			<button type="button" className={className} onClick={copy} aria-describedby={describedBy}>
				<i className={`ph ${state === "copied" ? "ph-check" : state === "failed" ? "ph-warning" : icon}`} aria-hidden />
				{state === "copied" ? copiedLabel : state === "failed" ? "Copie à mão" : label}
			</button>
			<span className="sr-only" aria-live="polite">
				{state === "copied"
					? `${copiedLabel}.`
					: state === "failed"
						? "Não foi possível copiar automaticamente: seleccione o texto e copie-o."
						: ""}
			</span>
		</>
	);
}
