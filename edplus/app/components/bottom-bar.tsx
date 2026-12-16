"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { fabCopy } from "@/app/components/assistant/fab-copy";
import { assistantAllowed, openAssistant } from "@/app/components/assistant/store";
import Foto from "@/app/components/foto";
import { assistente } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";

// Barra inferior do telemóvel com a acção principal da página (fichas,
// "Para empresas"). Aparece quando o elemento `anchor` (onde essa acção já está)
// sai do ecrã. À esquerda leva a entrada compacta do assistente virtual; à
// direita, a acção principal. Enquanto a barra está visível, o botão "Falar
// connosco" esconde-se (body[data-ap-bar-on], imersao/assistant.css); enquanto
// está escondida, mostra-se o botão normal.
export default function BottomBar({
	anchor,
	children,
}: {
	anchor: RefObject<HTMLElement | null>;
	children: ReactNode;
}) {
	const [visible, setVisible] = useState(false);
	const entry = useRef<HTMLButtonElement>(null);
	const pathname = usePathname();
	const { locale } = useI18n();

	useEffect(() => {
		const element = anchor.current;
		if (!element || typeof IntersectionObserver === "undefined") return;
		const io = new IntersectionObserver((entries) => setVisible(!entries[0]?.isIntersecting));
		io.observe(element);
		document.body.dataset.apBar = "1";
		return () => {
			io.disconnect();
			delete document.body.dataset.apBar;
			delete document.body.dataset.apBarOn;
		};
	}, [anchor]);

	useEffect(() => {
		if (visible) document.body.dataset.apBarOn = "1";
		else delete document.body.dataset.apBarOn;
	}, [visible]);

	const assistant = assistantAllowed(pathname);

	return (
		<div className={assistant ? "ap-bar ap-bar-as" : "ap-bar"} hidden={!visible}>
			{assistant ? (
				<button
					ref={entry}
					type="button"
					className="ap-bar-face"
					aria-label={fabCopy[locale].bar}
					onClick={() => openAssistant("barra", entry.current)}
				>
					<Foto picture={assistente.rosto} sizes="36px" decorative tag={false} />
				</button>
			) : null}
			<div className="ap-bar-main">{children}</div>
		</div>
	);
}
