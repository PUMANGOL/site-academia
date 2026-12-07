"use client";

// A casca .admin-shell (backoffice e área do aluno) lê os estilos de um só ficheiro.
// O backoffice importa-o no seu layout; a área do aluno recebe-o por aqui.
import "@/app/backoffice/backoffice.css";

import { SIDEBAR_COOKIE } from "@/app/backoffice/components/ui/nav";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
	type ReactNode,
	type RefObject,
} from "react";

// Abaixo desta largura a barra lateral passa a gaveta (igual ao CSS).
const MOBILE_QUERY = "(max-width: 991.98px)";
export const SIDEBAR_ID = "bo-sidebar";

type SidebarContextValue = {
	// Gaveta aberta (telemóvel e tablet).
	open: boolean;
	toggle: () => void;
	close: () => void;
	// Barra reduzida a ícones (computador).
	collapsed: boolean;
	toggleCollapsed: () => void;
	isMobile: boolean;
	toggleRef: RefObject<HTMLButtonElement | null>;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

function subscribeToViewport(callback: () => void) {
	const query = window.matchMedia(MOBILE_QUERY);
	query.addEventListener("change", callback);
	return () => query.removeEventListener("change", callback);
}

function useIsMobile() {
	return useSyncExternalStore(
		subscribeToViewport,
		() => window.matchMedia(MOBILE_QUERY).matches,
		() => false
	);
}

export function SidebarShellProvider({
	children,
	initialCollapsed = false,
}: {
	children: ReactNode;
	initialCollapsed?: boolean;
}) {
	const [drawerOpen, setDrawerOpen] = useState(false);
	const [collapsed, setCollapsed] = useState(initialCollapsed);
	const isMobile = useIsMobile();
	const toggleRef = useRef<HTMLButtonElement | null>(null);
	// A gaveta só existe em ecrãs estreitos: ao alargar a janela deixa de contar.
	const open = drawerOpen && isMobile;

	const close = useCallback(() => setDrawerOpen(false), []);
	const toggle = useCallback(() => setDrawerOpen((value) => !value), []);
	const toggleCollapsed = useCallback(() => {
		setCollapsed((value) => {
			const next = !value;
			try {
				document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
			} catch {
				// Sem cookies a preferência vale só até recarregar.
			}
			return next;
		});
	}, []);

	// Escape fecha a gaveta e devolve o foco ao botão que a abriu.
	useEffect(() => {
		if (!open) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			setDrawerOpen(false);
			toggleRef.current?.focus();
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [open]);

	const value = useMemo(
		() => ({ open, toggle, close, collapsed, toggleCollapsed, isMobile, toggleRef }),
		[open, toggle, close, collapsed, toggleCollapsed, isMobile]
	);

	return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebarShell() {
	const context = useContext(SidebarContext);
	if (!context) {
		throw new Error("useSidebarShell must be used within SidebarShellProvider");
	}
	return context;
}

// Um só botão: abre a gaveta no telemóvel e recolhe a barra no computador
// (o CSS só o mostra no computador quando a casca tem a classe has-collapse).
export function SidebarMenuToggle() {
	const { open, toggle, collapsed, toggleCollapsed, isMobile, toggleRef } = useSidebarShell();
	const expanded = isMobile ? open : !collapsed;
	const label = isMobile
		? open
			? "Fechar menu"
			: "Abrir menu"
		: collapsed
			? "Expandir menu lateral"
			: "Recolher menu lateral";

	return (
		<button
			ref={toggleRef}
			type="button"
			className="admin-menu-toggle"
			onClick={isMobile ? toggle : toggleCollapsed}
			aria-label={label}
			aria-expanded={expanded}
			aria-controls={SIDEBAR_ID}
			title={label}
		>
			<i className={`ph ${isMobile ? "ph-list" : "ph-sidebar-simple"}`} aria-hidden />
		</button>
	);
}

export function SidebarBackdrop() {
	const { open, close } = useSidebarShell();
	if (!open) return null;
	return <div className="admin-sidebar-backdrop" onClick={close} aria-hidden />;
}
