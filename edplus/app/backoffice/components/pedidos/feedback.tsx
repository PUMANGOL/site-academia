"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

// Aviso do resultado das acções rápidas (lista e quadro). Vive acima dos cartões porque,
// depois de uma acção, o cartão muda de coluna ou de linha e perdia a sua própria mensagem.

type Notice = { id: number; tone: "success" | "danger"; text: string };

type FeedbackValue = {
	success: (text: string) => void;
	error: (text: string) => void;
	clear: () => void;
};

const FeedbackContext = createContext<FeedbackValue | null>(null);

const NOOP: FeedbackValue = { success: () => {}, error: () => {}, clear: () => {} };

export function useLeadFeedback(): FeedbackValue {
	return useContext(FeedbackContext) ?? NOOP;
}

export function LeadFeedback({ children }: { children: ReactNode }) {
	const [notice, setNotice] = useState<Notice | null>(null);

	const success = useCallback((text: string) => setNotice({ id: Date.now(), tone: "success", text }), []);
	const error = useCallback((text: string) => setNotice({ id: Date.now(), tone: "danger", text }), []);
	const clear = useCallback(() => setNotice(null), []);
	const value = useMemo(() => ({ success, error, clear }), [success, error, clear]);

	return (
		<FeedbackContext.Provider value={value}>
			{/* A região existe sempre: os leitores de ecrã só anunciam o que entra numa região já presente. */}
			<div className="bo-pedidos-feedback" aria-live="polite" aria-atomic="true">
				{notice ? (
					<div
						key={notice.id}
						className={`bo-alert bo-alert-${notice.tone} bo-pedidos-notice`}
						role={notice.tone === "danger" ? "alert" : undefined}
					>
						<i className={`ph ${notice.tone === "success" ? "ph-check-circle" : "ph-warning-circle"}`} aria-hidden />
						<div className="bo-alert-body">{notice.text}</div>
						<button type="button" className="admin-btn admin-btn-ghost admin-btn-sm admin-btn-icon" onClick={clear}>
							<i className="ph ph-x" aria-hidden />
							<span className="sr-only">Fechar o aviso</span>
						</button>
					</div>
				) : null}
			</div>
			{children}
		</FeedbackContext.Provider>
	);
}
