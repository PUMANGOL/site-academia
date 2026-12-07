"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import {
	cloneElement,
	createContext,
	isValidElement,
	useCallback,
	useContext,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type CSSProperties,
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
} from "react";

type AdminDropdownProps = {
	// O botão que abre o menu (um <button>): recebe aria-haspopup e aria-expanded.
	trigger: ReactNode;
	children: ReactNode;
	align?: "start" | "end";
	// Nome do menu para leitores de ecrã, quando o botão não chega.
	label?: string;
};

type DropdownContextValue = { close: (returnFocus?: boolean) => void };

const DropdownContext = createContext<DropdownContextValue | null>(null);

const GAP = 6;
const EDGE = 8;

function menuItems(menu: HTMLElement | null) {
	if (!menu) return [];
	return [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')].filter(
		(item) => !(item as HTMLButtonElement).disabled && item.getAttribute("aria-disabled") !== "true"
	);
}

export function AdminDropdown({ trigger, children, align = "end", label }: AdminDropdownProps) {
	const [open, setOpen] = useState(false);
	const [style, setStyle] = useState<CSSProperties | null>(null);
	const wrapRef = useRef<HTMLDivElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const menuId = useId();

	const triggerElement = useCallback(
		() => wrapRef.current?.querySelector<HTMLElement>("button, a, [tabindex]") ?? null,
		[]
	);

	const close = useCallback(
		(returnFocus = true) => {
			setOpen(false);
			setStyle(null);
			if (returnFocus) triggerElement()?.focus();
		},
		[triggerElement]
	);

	// Posição: por baixo do botão; por cima quando não cabe; sempre dentro da janela.
	useLayoutEffect(() => {
		if (!open || !wrapRef.current || !menuRef.current) return;
		const rect = (triggerElement() ?? wrapRef.current).getBoundingClientRect();
		const menu = menuRef.current.getBoundingClientRect();
		const below = window.innerHeight - rect.bottom - GAP - EDGE;
		const above = rect.top - GAP - EDGE;
		const openUp = menu.height > below && above > below;
		const next: CSSProperties = { maxHeight: Math.max(120, openUp ? above : below) };
		if (openUp) next.bottom = window.innerHeight - rect.top + GAP;
		else next.top = rect.bottom + GAP;
		if (align === "end") {
			next.right = Math.max(EDGE, Math.min(window.innerWidth - rect.right, window.innerWidth - menu.width - EDGE));
		} else {
			next.left = Math.max(EDGE, Math.min(rect.left, window.innerWidth - menu.width - EDGE));
		}
		setStyle(next);
	}, [open, align, triggerElement]);

	// Ao abrir, o foco vai para a primeira opção.
	useEffect(() => {
		if (!open || !style) return;
		const active = document.activeElement;
		if (menuRef.current?.contains(active)) return;
		(menuItems(menuRef.current)[0] ?? menuRef.current)?.focus({ preventScroll: true });
	}, [open, style]);

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: MouseEvent) => {
			const target = event.target as Node;
			if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return;
			close(false);
		};
		const onScroll = (event: Event) => {
			// O próprio menu pode ter deslocamento interior.
			if (menuRef.current?.contains(event.target as Node)) return;
			close(false);
		};
		const onResize = () => close(false);

		document.addEventListener("mousedown", onPointerDown);
		window.addEventListener("scroll", onScroll, true);
		window.addEventListener("resize", onResize);
		return () => {
			document.removeEventListener("mousedown", onPointerDown);
			window.removeEventListener("scroll", onScroll, true);
			window.removeEventListener("resize", onResize);
		};
	}, [open, close]);

	const onTriggerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
			event.preventDefault();
			setOpen(true);
		}
	};

	const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const items = menuItems(menuRef.current);
		const index = items.indexOf(document.activeElement as HTMLElement);

		switch (event.key) {
			case "Escape":
				// preventDefault avisa a janela (modal) por baixo de que o Escape já foi tratado.
				event.preventDefault();
				event.stopPropagation();
				close();
				break;
			case "Tab":
				// O foco volta ao botão e o Tab segue a partir daí.
				close();
				break;
			case "ArrowDown":
				event.preventDefault();
				items[(index + 1) % items.length]?.focus();
				break;
			case "ArrowUp":
				event.preventDefault();
				items[(index - 1 + items.length) % items.length]?.focus();
				break;
			case "Home":
				event.preventDefault();
				items[0]?.focus();
				break;
			case "End":
				event.preventDefault();
				items[items.length - 1]?.focus();
				break;
		}
	};

	const context = useMemo(() => ({ close }), [close]);

	const triggerNode = isValidElement(trigger)
		? cloneElement(trigger as ReactElement<Record<string, unknown>>, {
				"aria-haspopup": "menu",
				"aria-expanded": open,
				"aria-controls": open ? menuId : undefined,
			})
		: trigger;

	return (
		<div ref={wrapRef} className="admin-dropdown">
			<div
				style={{ display: "contents" }}
				onClick={() => (open ? close(false) : setOpen(true))}
				onKeyDown={onTriggerKeyDown}
			>
				{triggerNode}
			</div>
			{open && typeof document !== "undefined"
				? createPortal(
						<DropdownContext.Provider value={context}>
							<div
								ref={menuRef}
								id={menuId}
								className="admin-dropdown-menu"
								role="menu"
								aria-label={label}
								tabIndex={-1}
								onKeyDown={onMenuKeyDown}
								// Até a posição estar calculada o menu não se vê (evita o salto).
								style={style ?? { top: 0, left: 0, visibility: "hidden" }}
							>
								{children}
							</div>
						</DropdownContext.Provider>,
						document.getElementById("admin-portal-root") ?? document.body
					)
				: null}
		</div>
	);
}

export function AdminDropdownLabel({
	title,
	subtitle,
}: {
	title: string;
	subtitle?: string;
}) {
	return (
		<div className="admin-dropdown-label">
			<strong>{title}</strong>
			{subtitle ? <span>{subtitle}</span> : null}
		</div>
	);
}

export function AdminDropdownSeparator() {
	return <div className="admin-dropdown-separator" role="separator" />;
}

type AdminDropdownItemProps = {
	children: ReactNode;
	onSelect?: () => void;
	disabled?: boolean;
	danger?: boolean;
	href?: string;
	// Para ligações que abrem noutro separador.
	target?: string;
};

export function AdminDropdownItem({
	children,
	onSelect,
	disabled,
	danger,
	href,
	target,
}: AdminDropdownItemProps) {
	const dropdown = useContext(DropdownContext);
	const className = `admin-dropdown-item${danger ? " is-danger" : ""}`;

	if (href) {
		return (
			<Link
				href={href}
				className={className}
				role="menuitem"
				tabIndex={-1}
				target={target}
				rel={target === "_blank" ? "noopener noreferrer" : undefined}
				onClick={() => {
					onSelect?.();
					dropdown?.close(false);
				}}
			>
				{children}
			</Link>
		);
	}

	return (
		<button
			type="button"
			className={className}
			role="menuitem"
			tabIndex={-1}
			disabled={disabled}
			onClick={() => {
				// O menu fecha e o foco volta ao botão antes de a acção correr: se ela abrir
				// uma janela, é para aí que o foco regressa quando a janela fechar.
				dropdown?.close();
				onSelect?.();
			}}
		>
			{children}
		</button>
	);
}
