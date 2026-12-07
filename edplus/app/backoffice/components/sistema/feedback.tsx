"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

// Aviso do resultado das acções feitas nas linhas de uma lista (mudar perfil, bloquear,
// tentar de novo...). Fica acima da lista porque, depois da acção, a linha pode mudar de
// lugar ou sair da lista filtrada, e a mensagem perdia-se com ela.

type Notice = { id: number; tone: "success" | "danger"; text: string };

type FeedbackValue = {
	success: (text: string) => void;
	error: (text: string) => void;
	clear: () => void;
};

const FeedbackContext = createContext<FeedbackValue | null>(null);

const NOOP: FeedbackValue = { success: () => {}, error: () => {}, clear: () => {} };

export function useSistemaFeedback(): FeedbackValue {
	return useContext(FeedbackContext) ?? NOOP;
}

export function SistemaFeedback({ children }: { children: ReactNode }) {
	const [notice, setNotice] = useState<Notice | null>(null);

	const success = useCallback((text: string) => setNotice({ id: Date.now(), tone: "success", text }), []);
	const error = useCallback((text: string) => setNotice({ id: Date.now(), tone: "danger", text }), []);
	const clear = useCallback(() => setNotice(null), []);
	const value = useMemo(() => ({ success, error, clear }), [success, error, clear]);

	return (
		<FeedbackContext.Provider value={value}>
			{/* A região existe sempre: os leitores de ecrã só anunciam o que entra numa região já presente. */}
			<div className="bo-sistema-feedback" aria-live="polite" aria-atomic="true">
				{notice ? (
					<div
						key={notice.id}
						className={`bo-alert bo-alert-${notice.tone} bo-sistema-notice`}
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
