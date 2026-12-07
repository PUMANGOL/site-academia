"use client";

import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

type AdminModalProps = {
	open: boolean;
	onClose: () => void;
	title: string;
	// Frase de apoio por baixo do título.
	description?: ReactNode;
	children: ReactNode;
	footer?: ReactNode;
	size?: "sm" | "md" | "lg" | "xl";
	// Clicar fora fecha a janela (por omissão). Desligar em formulários longos.
	closeOnBackdrop?: boolean;
};

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

// Janelas abertas, da mais antiga para a mais recente: só a de cima responde ao teclado.
const openModals: symbol[] = [];

function focusables(root: HTMLElement | null) {
	if (!root) return [];
	return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
		(element) => element.getClientRects().length > 0 && !element.closest("[hidden]")
	);
}

export default function AdminModal({
	open,
	onClose,
	title,
	description,
	children,
	footer,
	size = "md",
	closeOnBackdrop = true,
}: AdminModalProps) {
	const titleId = useId();
	const descriptionId = useId();
	const contentRef = useRef<HTMLDivElement>(null);
	const onCloseRef = useRef(onClose);
	const pressedOutside = useRef(false);

	useEffect(() => {
		onCloseRef.current = onClose;
	}, [onClose]);

	useEffect(() => {
		if (!open) return;
		const content = contentRef.current;
		const token = Symbol("modal");
		openModals.push(token);
		const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

		// Foco inicial: o campo marcado com data-autofocus, senão o primeiro controlo do corpo,
		// senão o primeiro botão do rodapé (em confirmações é "Cancelar").
		const marked = content?.querySelector<HTMLElement>("[data-autofocus]");
		const inBody = focusables(content?.querySelector<HTMLElement>(".admin-modal-body") ?? null)[0];
		const inFooter = focusables(content?.querySelector<HTMLElement>(".admin-modal-footer") ?? null)[0];
		(marked ?? inBody ?? inFooter ?? content)?.focus({ preventScroll: true });

		const onKeyDown = (event: KeyboardEvent) => {
			if (openModals[openModals.length - 1] !== token) return;

			if (event.key === "Escape") {
				// Um menu aberto dentro da janela trata primeiro do seu Escape.
				if (event.defaultPrevented) return;
				event.preventDefault();
				onCloseRef.current();
				return;
			}

			if (event.key !== "Tab" || !content) return;
			const active = document.activeElement as HTMLElement | null;
			// Os menus da janela vivem fora dela (portal): tratam do seu próprio teclado.
			if (active?.closest(".admin-dropdown-menu")) return;
			const items = focusables(content);
			if (items.length === 0) {
				event.preventDefault();
				content.focus();
				return;
			}
			const first = items[0];
			const last = items[items.length - 1];
			if (!active || !content.contains(active)) {
				event.preventDefault();
				first.focus();
			} else if (event.shiftKey && (active === first || active === content)) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && active === last) {
				event.preventDefault();
				first.focus();
			}
		};

		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("keydown", onKeyDown);
			const index = openModals.indexOf(token);
			if (index >= 0) openModals.splice(index, 1);
			// O foco volta a quem abriu a janela, se ainda existir.
			if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
		};
	}, [open]);

	if (!open || typeof document === "undefined") return null;

	// Só fecha quando o clique começa e acaba fora da janela (arrastar uma selecção de texto
	// para fora não conta).
	const onMouseDown = (event: MouseEvent<HTMLDivElement>) => {
		pressedOutside.current = event.target === event.currentTarget;
	};
	const onClick = (event: MouseEvent<HTMLDivElement>) => {
		if (closeOnBackdrop && pressedOutside.current && event.target === event.currentTarget) onClose();
		pressedOutside.current = false;
	};

	return createPortal(
		<>
			<div className="admin-modal-backdrop" aria-hidden />
			<div className="admin-modal" onMouseDown={onMouseDown} onClick={onClick}>
				<div className={`admin-modal-dialog${size !== "md" ? ` admin-modal-dialog-${size}` : ""}`}>
					<div
						ref={contentRef}
						className="admin-modal-content"
						role="dialog"
						aria-modal="true"
						aria-labelledby={titleId}
						aria-describedby={description ? descriptionId : undefined}
						tabIndex={-1}
					>
						<div className="admin-modal-header">
							<div className="admin-modal-heading">
								<h2 id={titleId} className="admin-modal-title">
									{title}
								</h2>
								{description ? (
									<p id={descriptionId} className="admin-modal-description">
										{description}
									</p>
								) : null}
							</div>
							<button type="button" className="admin-modal-close" onClick={onClose} aria-label="Fechar">
								<i className="ph ph-x" aria-hidden />
							</button>
						</div>
						<div className="admin-modal-body">{children}</div>
						{footer ? <div className="admin-modal-footer">{footer}</div> : null}
					</div>
				</div>
			</div>
		</>,
		document.getElementById("admin-portal-root") ?? document.body
	);
}
