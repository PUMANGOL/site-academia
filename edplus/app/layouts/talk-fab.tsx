"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/app/components/ap-icons";
import { useLead } from "@/app/components/lead/lead-provider";
import { contacts, whatsappHref } from "@/app/data/contacts";
import { useI18n } from "@/app/i18n/I18nProvider";
import { isAuthPath } from "@/lib/auth-paths";

// Botão fixo "Falar connosco": substitui o assistente automático por
// aconselhamento humano. Abre o pedido de contacto ou o pedido de proposta.
export default function TalkFab() {
	const pathname = usePathname();
	const { t } = useI18n();
	const openLead = useLead();
	// O menu fica associado à página em que foi aberto: ao navegar, fecha-se.
	const [openAt, setOpenAt] = useState<string | null>(null);
	const open = openAt !== null && openAt === pathname;
	const setOpen = (value: boolean) => setOpenAt(value ? pathname : null);
	const box = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!open) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			setOpenAt(null);
			button.current?.focus();
		};
		const onClick = (event: MouseEvent) => {
			if (box.current && !box.current.contains(event.target as Node)) setOpenAt(null);
		};
		window.addEventListener("keydown", onKey);
		window.addEventListener("mousedown", onClick);
		return () => {
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("mousedown", onClick);
		};
	}, [open]);

	if (pathname?.startsWith("/backoffice") || pathname?.startsWith("/aluno") || isAuthPath(pathname)) {
		return null;
	}

	// O menu fecha-se ao abrir o pedido; quando o pedido fecha, o foco volta ao
	// botão "Falar connosco". O contexto segue com o pedido sem aparecer.
	const ask = (kind: "conversation" | "proposal") => {
		setOpen(false);
		openLead({ kind, context: t("talk.context") }, { returnFocus: button.current });
	};

	return (
		<div className="ap-fab" ref={box}>
			{open ? (
				<div className="ap-fab-menu" id="ap-fab-menu">
					<button type="button" onClick={() => ask("conversation")}>
						<Icon name="phone" />
						<span>
							{t("talk.consultant")}
							<small>{t("talk.consultantHint")}</small>
						</span>
					</button>
					<button type="button" onClick={() => ask("proposal")}>
						<Icon name="doc" />
						<span>
							{t("talk.proposal")}
							<small>{t("talk.proposalHint")}</small>
						</span>
					</button>
					{whatsappHref ? (
						<a href={whatsappHref} target="_blank" rel="noreferrer">
							<Icon name="chat" />
							<span>
								WhatsApp
								<small>{contacts.phone || t("talk.whatsappHint")}</small>
							</span>
						</a>
					) : null}
				</div>
			) : null}
			<button
				ref={button}
				type="button"
				className="ap-fab-btn"
				aria-expanded={open}
				aria-controls="ap-fab-menu"
				aria-label={t("talk.label")}
				onClick={() => setOpen(!open)}
			>
				<Icon name="chat" />
				<span>{t("talk.label")}</span>
			</button>
		</div>
	);
}
