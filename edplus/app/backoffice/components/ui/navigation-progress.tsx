"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";

// Barra de progresso no topo da janela enquanto o backoffice muda de ecrã.
//
// Começa com um clique numa ligação interna, com o envio de um formulário GET (os filtros das
// tabelas recarregam a página) ou com startNavigation() antes de um router.push. Acaba quando o
// endereço muda e não há nenhuma página provisória (loading.tsx) à espera dos dados.
// Só aparece se a espera passar de SHOW_DELAY_MS: uma navegação rápida não pisca.

const SHOW_DELAY_MS = 150;
// Entre o fim da navegação e a montagem da página provisória pode haver um instante sem nada
// pendente: esperar um pouco evita que a barra feche e reabra.
const HIDE_DELAY_MS = 80;
// Tempo da animação final (chega ao fim e desaparece).
const FINISH_MS = 450;
// Se nada responder (navegação cancelada, rede em baixo), a barra não fica presa.
const SAFETY_MS = 20_000;

type Snapshot = { navigating: boolean; busy: number };

const IDLE: Snapshot = { navigating: false, busy: 0 };
let snapshot: Snapshot = IDLE;
const listeners = new Set<() => void>();
let safetyTimer: ReturnType<typeof setTimeout> | undefined;

function emit(next: Snapshot) {
	snapshot = next;
	listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => IDLE;

// Chamar antes de router.push, quando a mudança de ecrã não vem de uma ligação.
export function startNavigation() {
	clearTimeout(safetyTimer);
	safetyTimer = setTimeout(finishNavigation, SAFETY_MS);
	if (!snapshot.navigating) emit({ ...snapshot, navigating: true });
}

export function finishNavigation() {
	clearTimeout(safetyTimer);
	if (snapshot.navigating) emit({ ...snapshot, navigating: false });
}

// Uma página provisória montada mantém a barra a correr até os dados chegarem.
export function RouteBusy() {
	useEffect(() => {
		emit({ ...snapshot, busy: snapshot.busy + 1 });
		return () => emit({ ...snapshot, busy: Math.max(0, snapshot.busy - 1) });
	}, []);
	return null;
}

// Ligação ou formulário que leva a outro ecrã deste site. Ficheiros e a API ficam de fora
// (um download não muda de página), tal como uma âncora na própria página (#secção).
function leadsToAnotherScreen(href: string) {
	let url: URL;
	try {
		url = new URL(href, window.location.href);
	} catch {
		return false;
	}
	if (url.origin !== window.location.origin) return false;
	if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/media/")) return false;
	return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

// O endereço mudou: a navegação chegou ao destino.
function RouteWatcher() {
	const pathname = usePathname();
	const search = useSearchParams().toString();
	useEffect(() => {
		finishNavigation();
	}, [pathname, search]);
	return null;
}

export function NavigationProgress() {
	const { navigating, busy } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
	const active = navigating || busy > 0;
	const [phase, setPhase] = useState<"idle" | "running" | "finishing">("idle");

	// Todas as mudanças de fase passam por um temporizador: um atraso antes de aparecer,
	// um intervalo antes de fechar e a animação final.
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		if (active && phase !== "running") {
			timer = setTimeout(() => setPhase("running"), phase === "idle" ? SHOW_DELAY_MS : 0);
		} else if (!active && phase === "running") {
			timer = setTimeout(() => setPhase("finishing"), HIDE_DELAY_MS);
		} else if (!active && phase === "finishing") {
			timer = setTimeout(() => setPhase("idle"), FINISH_MS);
		}
		return () => clearTimeout(timer);
	}, [active, phase]);

	useEffect(() => {
		// Escuta no fim da propagação (window): quem cancelou o clique antes, como o aviso de
		// alterações por guardar, já o parou, e a barra não arranca.
		const onClick = (event: MouseEvent) => {
			if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
			const anchor = (event.target as Element | null)?.closest?.("a[href]");
			if (!(anchor instanceof HTMLAnchorElement)) return;
			if ((anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
			if (leadsToAnotherScreen(anchor.href)) startNavigation();
		};
		// Formulário enviado pelo browser (os filtros GET das tabelas). Os que gravam dados
		// tratam o envio no React e cancelam-no (defaultPrevented): esses mostram o estado no botão.
		const onSubmit = (event: SubmitEvent) => {
			if (event.defaultPrevented || !(event.target instanceof HTMLFormElement)) return;
			const form = event.target;
			const submitter = event.submitter;
			const method = (submitter?.getAttribute("formmethod") || form.getAttribute("method") || "get").toLowerCase();
			const target = submitter?.getAttribute("formtarget") || form.target;
			if (method === "dialog" || (target && target !== "_self")) return;
			const action = submitter?.getAttribute("formaction") || form.action;
			let url: URL;
			try {
				url = new URL(action, window.location.href);
			} catch {
				return;
			}
			if (url.origin === window.location.origin) startNavigation();
		};
		// Voltar atrás para uma página guardada pelo browser (bfcache) traz a barra como estava.
		const onPageShow = (event: PageTransitionEvent) => {
			if (event.persisted) finishNavigation();
		};
		window.addEventListener("click", onClick);
		window.addEventListener("submit", onSubmit);
		window.addEventListener("pageshow", onPageShow);
		return () => {
			window.removeEventListener("click", onClick);
			window.removeEventListener("submit", onSubmit);
			window.removeEventListener("pageshow", onPageShow);
		};
	}, []);

	return (
		<>
			<div className={`bo-route-progress is-${phase}`} aria-hidden="true">
				<span className="bo-route-progress-bar" />
			</div>
			<Suspense fallback={null}>
				<RouteWatcher />
			</Suspense>
		</>
	);
}
