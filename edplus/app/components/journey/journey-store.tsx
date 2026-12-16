"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { LeadKind } from "@/db/schema/types";
import {
	EMPTY_JOURNEY,
	JOURNEY_COOKIE,
	JOURNEY_MAX_AGE,
	journeys,
	parseJourney,
	sameJourney,
	serializeJourney,
	type Journey,
} from "./journeys";

// Jornada do visitante: para quem procura (empresa ou si próprio), a situação
// que o trouxe, o nível e a área. É partilhada por todo o site: topo, blocos,
// faixa "O seu percurso" e assistente.
//
// Fica num cookie próprio, sem dados pessoais, para o servidor já desenhar a
// página certa (sem saltos quando o JavaScript chega). No navegador é uma loja
// fora do React (useSyncExternalStore); o valor que o servidor leu chega pelo
// JourneyProvider e serve de instantâneo na hidratação.
//
// Na pré-visualização do construtor de páginas (/pre-visualizar) a jornada
// começa vazia e não se grava: quem edita vê a página como um visitante novo.

export type { Journey } from "./journeys";

let current: Journey = EMPTY_JOURNEY;
let loaded = false;
let neutral = false;
const listeners = new Set<() => void>();

function readCookie(): Journey {
	const found = document.cookie.match(new RegExp(`(?:^|;\\s*)${JOURNEY_COOKIE}=([^;]*)`));
	return parseJourney(found ? decodeURIComponent(found[1]) : null);
}

function load() {
	if (loaded) return;
	loaded = true;
	try {
		neutral = window.location.pathname.startsWith("/pre-visualizar");
		current = neutral ? EMPTY_JOURNEY : readCookie();
	} catch {
		// Cookies bloqueados: a jornada vive só nesta página.
	}
}

function persist() {
	if (neutral) return;
	try {
		const value = serializeJourney(current);
		const secure = window.location.protocol === "https:" ? "; Secure" : "";
		document.cookie = value
			? `${JOURNEY_COOKIE}=${value}; Path=/; Max-Age=${JOURNEY_MAX_AGE}; SameSite=Lax${secure}`
			: `${JOURNEY_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
	} catch {
		// Sem cookies: vale só para esta visita.
	}
}

function emit() {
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
	return current;
}

// O que o servidor leu do cookie (app/layout.tsx).
const InitialJourney = createContext<Journey>(EMPTY_JOURNEY);

export function JourneyProvider({ initial, children }: { initial: Journey; children: ReactNode }) {
	return <InitialJourney.Provider value={initial}>{children}</InitialJourney.Provider>;
}

export function useJourney(): Journey {
	const initial = useContext(InitialJourney);
	return useSyncExternalStore(subscribe, getSnapshot, () => initial);
}

// Leitura fora de componentes (por exemplo, ao enviar um pedido).
export function readJourney(): Journey {
	if (typeof window === "undefined") return EMPTY_JOURNEY;
	return getSnapshot();
}

export function setJourney(patch: Partial<Journey>) {
	load();
	const next: Journey = { ...current, ...patch };
	if (patch.intent) next.who = journeys[patch.intent].who;
	// Mudar de perfil larga a situação do outro perfil.
	else if (patch.who && next.intent && journeys[next.intent].who !== patch.who) next.intent = null;
	if (sameJourney(next, current)) return;
	current = sameJourney(next, EMPTY_JOURNEY) ? EMPTY_JOURNEY : next;
	persist();
	emit();
}

export function clearJourney() {
	load();
	if (current === EMPTY_JOURNEY) return;
	current = EMPTY_JOURNEY;
	persist();
	emit();
}

// ---------- Pedidos já enviados nesta visita ----------
// Para a faixa "O seu percurso" e o assistente não voltarem a pedir o que já
// foi enviado. Fica só na sessão do navegador (sessionStorage) e guarda apenas
// o tipo de pedido.
const SENT_KEY = "academia-pedidos";
const NONE: readonly LeadKind[] = [];
let sent: readonly LeadKind[] = NONE;
let sentLoaded = false;
const sentListeners = new Set<() => void>();

function loadSent() {
	if (sentLoaded) return;
	sentLoaded = true;
	try {
		const raw = window.sessionStorage.getItem(SENT_KEY);
		const list = raw ? (JSON.parse(raw) as unknown) : [];
		if (Array.isArray(list) && list.length) sent = list.filter((item): item is LeadKind => typeof item === "string");
	} catch {
		// Sem armazenamento: vale só para esta página.
	}
}

function subscribeSent(listener: () => void) {
	sentListeners.add(listener);
	return () => {
		sentListeners.delete(listener);
	};
}

function getSent() {
	loadSent();
	return sent;
}

const getServerSent = () => NONE;

export function useSentLeads(): readonly LeadKind[] {
	return useSyncExternalStore(subscribeSent, getSent, getServerSent);
}

export function markLeadSent(kind: LeadKind) {
	loadSent();
	if (sent.includes(kind)) return;
	sent = [...sent, kind];
	try {
		window.sessionStorage.setItem(SENT_KEY, JSON.stringify(sent));
	} catch {
		// Nada a guardar.
	}
	for (const listener of sentListeners) listener();
}
