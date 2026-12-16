"use client";

import { useSyncExternalStore } from "react";
import { isAuthPath } from "@/lib/auth-paths";
import { track } from "@/lib/track";

// Estado do assistente virtual partilhado pelo botão "Falar connosco"
// (app/layouts/talk-fab.tsx) e pela entrada da barra inferior
// (app/components/bottom-bar.tsx): se o painel está aberto, se já abriu alguma
// vez (o código do painel só carrega nessa altura) e se há uma conversa a
// retomar. Loja fora do React, lida com useSyncExternalStore.

// Páginas onde o assistente não aparece: backoffice, área do aluno,
// autenticação e pré-visualização do construtor de páginas.
export function assistantAllowed(pathname: string | null) {
	if (!pathname) return true;
	if (isAuthPath(pathname)) return false;
	return !["/backoffice", "/aluno", "/area-aluno", "/pre-visualizar"].some(
		(prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
	);
}

// Conversa guardada na sessão do navegador (sem nome, e-mail nem telefone).
export const CONVERSATION_KEY = "academia-assistente";
// O balão aparece uma só vez por sessão.
const TIP_KEY = "academia-assistente-balao";

export type AssistantOrigin = "botao" | "barra" | "balao";

export type AssistantState = {
	open: boolean;
	// O painel já abriu nesta página: o código da conversa fica carregado.
	started: boolean;
	// A folha do telemóvel fechou ao mudar de página com uma conversa a meio:
	// o botão oferece "Continuar a conversa".
	resume: boolean;
	// Há uma conversa guardada (pelo menos uma pergunta ou escolha do visitante).
	conversation: boolean;
};

const INITIAL: AssistantState = { open: false, started: false, resume: false, conversation: false };

let state: AssistantState = INITIAL;
let loaded = false;
// Controlo que abriu o painel: recebe o foco quando o painel fecha.
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();

function load() {
	if (loaded) return;
	loaded = true;
	try {
		const raw = window.sessionStorage.getItem(CONVERSATION_KEY);
		const saved = raw ? (JSON.parse(raw) as { active?: unknown }) : null;
		if (saved?.active === true) state = { ...state, conversation: true };
	} catch {
		// Sem armazenamento: a conversa vale só para esta página.
	}
}

function set(patch: Partial<AssistantState>) {
	load();
	const next = { ...state, ...patch };
	if (
		next.open === state.open &&
		next.started === state.started &&
		next.resume === state.resume &&
		next.conversation === state.conversation
	) {
		return;
	}
	state = next;
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

function getSnapshot() {
	load();
	return state;
}

const getServerSnapshot = () => INITIAL;

export function useAssistant(): AssistantState {
	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function openAssistant(origin: AssistantOrigin, from?: HTMLElement | null) {
	load();
	if (state.open) return;
	opener = from ?? null;
	track("assistente_aberto", { origem: origin, retoma: state.conversation });
	set({ open: true, started: true, resume: false });
}

// "navigation": a folha do telemóvel fecha ao mudar de página; com uma
// conversa a meio, o botão passa a oferecer a continuação.
export function closeAssistant(reason: "user" | "navigation" = "user") {
	if (!state.open) return;
	set({ open: false, resume: reason === "navigation" && state.conversation });
}

// Controlo que abriu o painel, sem o largar (para devolver o foco depois de
// um diálogo de pedidos aberto a partir da conversa).
export function currentOpener() {
	return opener && opener.isConnected ? opener : null;
}

// O controlo a focar depois de fechar: o que abriu o painel, se ainda estiver
// visível; senão, o que a chamada indicar (o botão "Falar connosco").
export function takeOpener(fallback: HTMLElement | null) {
	const target = opener;
	opener = null;
	if (target && target.isConnected && target.getClientRects().length > 0) return target;
	return fallback;
}

export function setConversation(active: boolean) {
	set(active ? { conversation: true } : { conversation: false, resume: false });
}

export function tipSeen() {
	try {
		return window.sessionStorage.getItem(TIP_KEY) === "1";
	} catch {
		return false;
	}
}

export function markTipSeen() {
	try {
		window.sessionStorage.setItem(TIP_KEY, "1");
	} catch {
		// Sem armazenamento: o balão pode voltar numa página nova.
	}
}
