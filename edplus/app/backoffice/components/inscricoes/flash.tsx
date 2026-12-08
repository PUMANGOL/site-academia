"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert } from "@/app/backoffice/components/ui";

// Avisos de resultado das acções de uma listagem (inscrições, formadores, programas, categorias).
// As linhas da tabela são redesenhadas pelo servidor depois de cada alteração, por isso
// a confirmação não pode viver dentro da linha: fica numa faixa por cima da lista, sempre
// à vista (position: sticky) e anunciada aos leitores de ecrã.
// <FlashProvider> guarda o aviso; <FlashRegion /> desenha-o onde a página o quiser.

export type FlashMessage = {
	tone: "success" | "warning" | "danger";
	message: string;
	// Segunda frase (o aviso devolvido por uma acção, por exemplo): fica até ser fechada.
	detail?: string;
	// Leva o foco para a faixa do aviso. Para quando o controlo que lançou a acção desaparece
	// (a linha eliminada, a página que se deixou): sem isto o foco caía no <body>.
	focus?: boolean;
};

type FlashContextValue = {
	flash: FlashMessage | null;
	show: (flash: FlashMessage) => void;
	clear: () => void;
};

const FlashContext = createContext<FlashContextValue | null>(null);

// Tempo à vista de uma confirmação simples; os avisos ficam até serem fechados.
const SUCCESS_TIMEOUT = 8000;

// Aviso para mostrar na página seguinte (criar e abrir o programa, eliminar e voltar à lista).
// Passa pelo sessionStorage e não pelo endereço: recarregar a página não o repete e as
// ligações construídas a partir do endereço não o levam consigo.
const QUEUE_KEY = "bo-flash";
// Um aviso que não chegou ao destino (a navegação falhou) não aparece mais tarde, fora de contexto.
const QUEUE_TTL = 30_000;

type QueuedFlash = { path: string; at: number; flash: FlashMessage };

export function queueFlash(path: string, flash: FlashMessage) {
	try {
		const queued: QueuedFlash = { path, at: Date.now(), flash };
		window.sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queued));
	} catch {
		// Sem sessionStorage (modo privado restrito): a acção fez-se, só não há aviso.
	}
}

function takeQueuedFlash(path: string): FlashMessage | null {
	try {
		const raw = window.sessionStorage.getItem(QUEUE_KEY);
		if (!raw) return null;
		const queued = JSON.parse(raw) as QueuedFlash;
		if (queued.path !== path) {
			// Fora de prazo: descarta-se; ainda a caminho de outra página: fica para ela.
			if (Date.now() - queued.at > QUEUE_TTL) window.sessionStorage.removeItem(QUEUE_KEY);
			return null;
		}
		window.sessionStorage.removeItem(QUEUE_KEY);
		return Date.now() - queued.at > QUEUE_TTL ? null : queued.flash;
	} catch {
		return null;
	}
}

export function FlashProvider({ children }: { children: ReactNode }) {
	const [flash, setFlash] = useState<FlashMessage | null>(null);

	const clear = useCallback(() => setFlash(null), []);
	const show = useCallback((next: FlashMessage) => setFlash(next), []);

	// A confirmação simples sai sozinha. O temporizador depende do aviso à vista: um aviso
	// novo recomeça a contagem e um aviso fechado à mão já não tem nada para fechar.
	useEffect(() => {
		if (!flash || flash.tone !== "success" || flash.detail) return;
		const timer = window.setTimeout(() => setFlash(null), SUCCESS_TIMEOUT);
		return () => window.clearTimeout(timer);
	}, [flash]);

	// O aviso deixado pela página anterior para esta (ver queueFlash). Lê-se depois de montar
	// (no servidor não há sessionStorage) e mostra-se no fotograma seguinte. O caminho vem do
	// router (o da página que está a montar) e o efeito volta a correr se ele mudar sem a
	// página remontar. O que se tirou do sessionStorage fica na ref, para as duas montagens do
	// modo estrito não o perderem.
	const pathname = usePathname();
	const queued = useRef<{ path: string; flash: FlashMessage | null } | null>(null);
	useEffect(() => {
		if (queued.current?.path !== pathname) queued.current = { path: pathname, flash: takeQueuedFlash(pathname) };
		const taken = queued.current;
		const next = taken.flash;
		if (!next) return;
		const frame = window.requestAnimationFrame(() => {
			taken.flash = null;
			show(next);
		});
		return () => window.cancelAnimationFrame(frame);
	}, [pathname, show]);

	const value = useMemo(() => ({ flash, show, clear }), [flash, show, clear]);

	return <FlashContext.Provider value={value}>{children}</FlashContext.Provider>;
}

// A faixa do aviso. A região existe sempre: só assim o texto que lá entra é anunciado.
// Também é ela que recebe o foco (tabIndex -1, sem anel): continua no documento depois de o
// aviso sair, e o Tab seguinte segue para a lista logo abaixo.
export function FlashRegion() {
	const context = useContext(FlashContext);
	const flash = context?.flash ?? null;
	const region = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (flash?.focus) region.current?.focus();
	}, [flash]);

	return (
		<div
			ref={region}
			tabIndex={-1}
			className={flash ? "bo-inscricoes-flash is-open" : "bo-inscricoes-flash"}
			aria-live="polite"
		>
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
							onClick={() => {
								// O botão desaparece com o aviso: o foco fica na faixa, não cai no <body>.
								region.current?.focus();
								context?.clear();
							}}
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
