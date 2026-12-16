"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { Icon } from "@/app/components/ap-icons";
import { fabCopy } from "@/app/components/assistant/fab-copy";
import {
	assistantAllowed,
	closeAssistant,
	currentOpener,
	markTipSeen,
	openAssistant,
	takeOpener,
	tipSeen,
	useAssistant,
} from "@/app/components/assistant/store";
import Foto from "@/app/components/foto";
import { useLead } from "@/app/components/lead/lead-provider";
import { assistente } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";

// Botão "Falar connosco": o retrato do assistente virtual, um balão que aparece
// uma vez por sessão e o painel da conversa. O botão vive no layout raiz; o
// código da conversa e os seus textos (app/components/assistant/panel.tsx e
// copy.ts) só carregam ao primeiro toque. Até lá, o painel mostra uma casca
// estática com o retrato e o contacto de um consultor.
//
// Telemóvel: <dialog> modal a toda a altura. Ecrã largo: <dialog> não modal junto
// ao botão, que fica aberto enquanto o visitante navega no site.

const WIDE = "(min-width: 48rem) and (min-height: 34rem)";

const loadPanel = () => import("@/app/components/assistant/panel");

// Se a importação falhar (sem rede, versão nova publicada), a casca oferece o
// pedido de contacto.
const AssistantPanel = dynamic(() => loadPanel().then((module) => module.default).catch(() => PanelFailed), {
	ssr: false,
	loading: () => <PanelShell />,
});

export default function TalkFab() {
	const pathname = usePathname();
	const { t, locale } = useI18n();
	const copy = fabCopy[locale];
	const state = useAssistant();
	const allowed = assistantAllowed(pathname);
	const button = useRef<HTMLButtonElement>(null);
	const dialog = useRef<HTMLDialogElement>(null);
	const title = useRef<HTMLHeadingElement>(null);
	const tipBox = useRef<HTMLDivElement>(null);
	const ids = useId();
	const panelId = `${ids}-painel`;
	const titleId = `${ids}-titulo`;
	const tipId = `${ids}-balao`;
	// O balão pertence à página em que apareceu: ao navegar, desaparece.
	const [tipAt, setTipAt] = useState<string | null>(null);
	const tip = tipAt !== null && tipAt === pathname && !state.open;

	// Abre e fecha o <dialog> com o estado partilhado (botão, barra inferior, conversa).
	useEffect(() => {
		const element = dialog.current;
		if (!element) return;
		if (state.open && !element.open) {
			if (window.matchMedia(WIDE).matches) element.show();
			else element.showModal();
			title.current?.focus();
		} else if (!state.open && element.open) {
			element.close();
		}
	}, [state.open, allowed]);

	// Mudar a largura com o painel aberto: passa a modal ou a não modal.
	useEffect(() => {
		const query = window.matchMedia(WIDE);
		const onChange = () => {
			const element = dialog.current;
			if (!element?.open) return;
			const modal = !query.matches;
			if (modal === element.matches(":modal")) return;
			element.close();
			if (modal) element.showModal();
			else element.show();
		};
		query.addEventListener("change", onChange);
		return () => query.removeEventListener("change", onChange);
	}, []);

	// Ao mudar de página: no telemóvel a folha fecha (o botão oferece "Continuar
	// a conversa"); no ecrã largo o painel fica aberto. Fora do site público, fecha.
	useEffect(() => {
		if (!assistantAllowed(pathname)) {
			closeAssistant();
			return;
		}
		if (dialog.current?.open && dialog.current.matches(":modal")) closeAssistant("navigation");
	}, [pathname]);

	// O balão aparece uma vez por sessão, quando o visitante acaba o primeiro
	// scroll para lá do topo; nunca com um diálogo aberto nem com a barra inferior.
	useEffect(() => {
		if (!allowed || tipAt !== null || state.open || state.conversation || tipSeen()) return;
		let settle = 0;
		const check = () => {
			if (window.scrollY < Math.min(window.innerHeight * 0.5, 480)) return;
			if (document.querySelector("dialog[open]") || document.body.dataset.apBarOn) return;
			if (!button.current?.getClientRects().length || tipSeen()) return;
			markTipSeen();
			setTipAt(window.location.pathname);
		};
		const onScroll = () => {
			window.clearTimeout(settle);
			settle = window.setTimeout(check, 250);
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			window.clearTimeout(settle);
			window.removeEventListener("scroll", onScroll);
		};
	}, [allowed, tipAt, state.open, state.conversation]);

	// Fecha o balão: botão de fechar, Escape, toque fora, o scroll seguinte ou um diálogo que abre.
	useEffect(() => {
		if (!tip) return;
		const from = window.scrollY;
		const hide = () => setTipAt("");
		const onScroll = () => {
			if (Math.abs(window.scrollY - from) > 48) hide();
		};
		const onKey = (event: globalThis.KeyboardEvent) => {
			if (event.key === "Escape") hide();
		};
		const onPointer = (event: PointerEvent) => {
			if (!tipBox.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) hide();
		};
		const onFocus = (event: FocusEvent) => {
			if (event.target instanceof Element && event.target.closest("dialog")) hide();
		};
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("keydown", onKey);
		window.addEventListener("pointerdown", onPointer);
		document.addEventListener("focusin", onFocus);
		return () => {
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("pointerdown", onPointer);
			document.removeEventListener("focusin", onFocus);
		};
	}, [tip]);

	if (!allowed) return null;

	const resume = state.conversation && !state.open;

	const toggle = () => {
		if (state.open) {
			closeAssistant();
			return;
		}
		const origin = tip ? "balao" : "botao";
		setTipAt("");
		openAssistant(origin, button.current);
	};

	const onClose = (event: SyntheticEvent<HTMLDialogElement>) => {
		// Reaberto entretanto (mudança de largura; StrictMode em desenvolvimento).
		if (event.currentTarget.open) return;
		closeAssistant();
		takeOpener(button.current)?.focus();
	};

	// No painel não modal, Escape também fecha (no modal, o navegador trata disso).
	const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
		if (event.key !== "Escape" || event.defaultPrevented || event.currentTarget.matches(":modal")) return;
		event.preventDefault();
		closeAssistant();
	};

	return (
		<>
			<div className="ap-fab ap-fab-as">
				{tip ? (
					<div ref={tipBox} className="ap-fab-tip">
						<p id={tipId}>{copy.teaser}</p>
						<button type="button" className="ap-fab-tip-close" aria-label={copy.teaserClose} onClick={() => setTipAt("")}>
							<CloseIcon />
						</button>
					</div>
				) : null}
				<button
					ref={button}
					type="button"
					className="ap-fab-talk"
					data-resume={state.resume ? "" : undefined}
					aria-label={resume ? copy.resumeLabel : copy.open}
					aria-expanded={state.open}
					aria-controls={panelId}
					aria-describedby={tip ? tipId : undefined}
					onClick={toggle}
					onPointerEnter={() => void loadPanel().catch(() => undefined)}
				>
					<span className="ap-fab-text">{resume ? copy.resume : t("talk.label")}</span>
					<span className="ap-fab-face">
						<Foto picture={assistente.rosto} sizes="60px" decorative tag={false} />
						<span className="ap-fab-badge">
							<Icon name="chat" />
						</span>
					</span>
				</button>
			</div>

			<dialog
				ref={dialog}
				id={panelId}
				className="ap-as-panel"
				aria-labelledby={titleId}
				onClose={onClose}
				onKeyDown={onKeyDown}
			>
				<div className="ap-as-head">
					<span className="ap-as-head-face">
						<Foto picture={assistente.rosto} sizes="44px" decorative tag={false} />
					</span>
					<div className="ap-as-head-text">
						<h2 id={titleId} ref={title} tabIndex={-1}>
							{copy.title}
						</h2>
						<p>{copy.disclaimer}</p>
					</div>
					<button type="button" className="ap-as-close" aria-label={copy.close} onClick={() => closeAssistant()}>
						<CloseIcon />
					</button>
				</div>
				{state.started ? <AssistantPanel /> : null}
			</dialog>
		</>
	);
}

function CloseIcon() {
	return (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
			<path d="M6 6l12 12M18 6L6 18" />
		</svg>
	);
}

// Casca do painel enquanto o código da conversa chega: o retrato, a função e o
// contacto de um consultor (pelo diálogo de pedidos, que já está carregado).
function PanelShell({ failed = false }: { failed?: boolean }) {
	const { locale } = useI18n();
	const copy = fabCopy[locale];
	const openLead = useLead();
	const askConsultant = () => {
		const back = currentOpener();
		closeAssistant();
		// O contexto segue com o pedido, sempre em português.
		openLead({ kind: "conversation", context: fabCopy.pt.context }, { returnFocus: back });
	};
	return (
		<div className="ap-as-body ap-as-shell">
			<div className="ap-as-scroll">
				<div className="ap-as-id">
					<Foto picture={assistente.retrato} sizes="112px" ratio="4 / 5" tag={false} focus="30% 20%" className="ap-as-id-face" />
					<p className="ap-as-id-role">{copy.title}</p>
				</div>
				{failed ? (
					<p className="ap-as-alert" role="alert">
						{copy.failed}
					</p>
				) : (
					<p className="ap-as-status" role="status">
						{copy.loading}
					</p>
				)}
			</div>
			<div className="ap-as-foot">
				<div className="ap-as-tools">
					<button type="button" className={failed ? "ap-btn ap-btn-sm" : "ap-link"} onClick={askConsultant}>
						{copy.consultant}
					</button>
				</div>
			</div>
		</div>
	);
}

function PanelFailed() {
	return <PanelShell failed />;
}
