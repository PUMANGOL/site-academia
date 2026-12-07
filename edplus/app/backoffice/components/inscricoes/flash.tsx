"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/app/backoffice/components/ui";

// Avisos de resultado das acções de uma listagem (inscrições, formadores).
// As linhas da tabela são redesenhadas pelo servidor depois de cada alteração, por isso
// a confirmação não pode viver dentro da linha: fica numa faixa por cima da lista, sempre
// à vista (position: sticky) e anunciada aos leitores de ecrã.
// <FlashProvider> guarda o aviso; <FlashRegion /> desenha-o onde a página o quiser.

export type FlashMessage = {
	tone: "success" | "warning" | "danger";
	message: string;
	// Segunda frase (o aviso devolvido por uma acção, por exemplo): fica até ser fechada.
	detail?: string;
};

type FlashContextValue = {
	flash: FlashMessage | null;
	show: (flash: FlashMessage) => void;
	clear: () => void;
};

const FlashContext = createContext<FlashContextValue | null>(null);

// Tempo à vista de uma confirmação simples; os avisos ficam até serem fechados.
const SUCCESS_TIMEOUT = 8000;

export function FlashProvider({ children }: { children: ReactNode }) {
	const [flash, setFlash] = useState<FlashMessage | null>(null);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const clear = useCallback(() => {
		if (timer.current) clearTimeout(timer.current);
		timer.current = null;
		setFlash(null);
	}, []);

	const show = useCallback((next: FlashMessage) => {
		if (timer.current) clearTimeout(timer.current);
		timer.current = null;
		setFlash(next);
		if (next.tone === "success" && !next.detail) {
			timer.current = setTimeout(() => setFlash(null), SUCCESS_TIMEOUT);
		}
	}, []);

	useEffect(
		() => () => {
			if (timer.current) clearTimeout(timer.current);
		},
		[]
	);

	const value = useMemo(() => ({ flash, show, clear }), [flash, show, clear]);

	return <FlashContext.Provider value={value}>{children}</FlashContext.Provider>;
}

// A faixa do aviso. A região existe sempre: só assim o texto que lá entra é anunciado.
export function FlashRegion() {
	const context = useContext(FlashContext);
	const flash = context?.flash ?? null;

	return (
		<div className={flash ? "bo-inscricoes-flash is-open" : "bo-inscricoes-flash"} aria-live="polite">
			{flash ? (
				// Uma confirmação que traz um aviso (a acção fez-se, mas há algo a tratar) mostra-se como aviso.
				<Alert tone={flash.detail && flash.tone === "success" ? "warning" : flash.tone}>
					<div className="bo-inscricoes-flash-row">
						<div>
							<p>{flash.message}</p>
							{flash.detail ? (
								<p>
									<strong>Atenção:</strong> {flash.detail}
								</p>
							) : null}
						</div>
						<button
							type="button"
							className="bo-inscricoes-flash-close"
							onClick={context?.clear}
							aria-label="Fechar o aviso"
						>
							<i className="ph ph-x" aria-hidden />
						</button>
					</div>
				</Alert>
			) : null}
		</div>
	);
}

// Fora de um FlashProvider não faz nada (o componente continua a funcionar).
const NOOP = { show: () => {}, clear: () => {} };

export function useFlash(): Pick<FlashContextValue, "show" | "clear"> {
	return useContext(FlashContext) ?? NOOP;
}
