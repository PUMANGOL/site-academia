"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// Aviso do resultado de uma acção (publicar, eliminar, copiar...). Fica fixo no fundo do ecrã,
// porque a acção pode ter sido lançada a meio de uma lista comprida, e é anunciado aos leitores de ecrã.

type Tone = "success" | "danger";
type Message = { id: number; tone: Tone; text: string };

const FeedbackContext = createContext<(text: string, tone?: Tone) => void>(() => {});

export function useFeedback() {
	return useContext(FeedbackContext);
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
	const [message, setMessage] = useState<Message | null>(null);

	const notify = useCallback((text: string, tone: Tone = "success") => {
		setMessage({ id: Date.now(), tone, text });
	}, []);

	// Os avisos de sucesso saem sozinhos; os de erro ficam até serem fechados.
	useEffect(() => {
		if (!message || message.tone !== "success") return;
		const timer = window.setTimeout(() => setMessage(null), 6000);
		return () => window.clearTimeout(timer);
	}, [message]);

	const value = useMemo(() => notify, [notify]);

	return (
		<FeedbackContext.Provider value={value}>
			{children}
			<div className="bo-conteudos-toast" role={message?.tone === "danger" ? "alert" : "status"} aria-live="polite">
				{message ? (
					<div key={message.id} className={`bo-conteudos-toast-box is-${message.tone}`}>
						<i className={`ph ${message.tone === "danger" ? "ph-warning-circle" : "ph-check-circle"}`} aria-hidden />
						<span>{message.text}</span>
						<button type="button" onClick={() => setMessage(null)} aria-label="Fechar aviso">
							<i className="ph ph-x" aria-hidden />
						</button>
					</div>
				) : null}
			</div>
		</FeedbackContext.Provider>
	);
}
