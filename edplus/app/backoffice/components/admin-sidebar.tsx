"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import AdminLogo from "./admin-logo";
import { SignOutModal, useSignOut } from "./admin-user-menu";
import { Avatar } from "./ui/avatar";
import { isNavItemActive, visibleNav, type NavBadges } from "./ui/nav";
import { usePermissions } from "./ui/permissions";
import { SIDEBAR_ID, useSidebarShell } from "@/app/components/sidebar-shell";

type AdminSidebarProps = {
	userName: string;
	// Contadores dos itens do menu (pedidos novos).
	badges?: NavBadges;
};

function badgeText(count: number) {
	return count > 99 ? "99+" : String(count);
}

export default function AdminSidebar({ userName, badges = {} }: AdminSidebarProps) {
	const pathname = usePathname();
	const { open, close, collapsed, isMobile } = useSidebarShell();
	const { role, roleLabel } = usePermissions();
	const { confirmOpen, setConfirmOpen, pending, signOut } = useSignOut();
	const closeRef = useRef<HTMLButtonElement>(null);
	const groups = visibleNav(role);
	// A barra só fica reduzida a ícones no computador; na gaveta mostra sempre os rótulos.
	const rail = collapsed && !isMobile;

	// Ao abrir a gaveta, o foco entra nela.
	useEffect(() => {
		if (open) closeRef.current?.focus();
	}, [open]);

	return (
		<>
			<aside
				id={SIDEBAR_ID}
				className={`admin-sidebar${open ? " is-open" : ""}${collapsed ? " is-collapsed" : ""}`}
				aria-label="Barra lateral"
			>
				<div className="admin-sidebar-brand">
					<AdminLogo mark />
					<p className="admin-sidebar-label">Backoffice</p>
					<button
						ref={closeRef}
						type="button"
						className="admin-sidebar-close"
						onClick={close}
						aria-label="Fechar menu"
					>
						<i className="ph ph-x" aria-hidden />
					</button>
				</div>

				<nav className="admin-nav" aria-label="Menu principal">
					{groups.map((group) => (
						<div key={group.key} className="admin-nav-group">
							<p className="admin-nav-heading" id={`bo-nav-${group.key}`}>
								{group.label}
							</p>
							<ul aria-labelledby={`bo-nav-${group.key}`}>
								{group.items.map((item) => {
									const active = isNavItemActive(item, pathname);
									const count = item.badge ? (badges[item.badge] ?? 0) : 0;
									return (
										<li key={item.href}>
											<Link
												href={item.href}
												className={`admin-nav-link${active ? " is-active" : ""}`}
												aria-current={active ? "page" : undefined}
												title={rail ? item.label : undefined}
												onClick={close}
											>
												<i className={`ph ${item.icon}`} aria-hidden />
												<span className="admin-nav-text">{item.label}</span>
												{count > 0 ? (
													<span className="admin-nav-badge">
														<span aria-hidden>{badgeText(count)}</span>
														<span className="sr-only">
															{count === 1 ? ", 1 pedido novo" : `, ${count} pedidos novos`}
														</span>
													</span>
												) : null}
											</Link>
										</li>
									);
								})}
							</ul>
						</div>
					))}
				</nav>

				<div className="admin-sidebar-footer">
					<Link
						href="/backoffice/perfil"
						className={`admin-sidebar-user${pathname.startsWith("/backoffice/perfil") ? " is-active" : ""}`}
						aria-current={pathname.startsWith("/backoffice/perfil") ? "page" : undefined}
						title={rail ? `${userName} (${roleLabel})` : undefined}
						onClick={close}
					>
						<Avatar name={userName} />
						<span className="admin-sidebar-user-text">
							<strong>{userName}</strong>
							<small>{roleLabel}</small>
						</span>
						<i className="ph ph-caret-right" aria-hidden />
					</Link>
					<Link
						href="/"
						target="_blank"
						rel="noopener noreferrer"
						className="admin-nav-link"
						title={rail ? "Ver o site" : undefined}
					>
						<i className="ph ph-arrow-square-out" aria-hidden />
						<span className="admin-nav-text">Ver o site</span>
					</Link>
					<button
						type="button"
						className="admin-nav-link"
						title={rail ? "Terminar sessão" : undefined}
						onClick={() => setConfirmOpen(true)}
					>
						<i className="ph ph-sign-out" aria-hidden />
						<span className="admin-nav-text">Terminar sessão</span>
					</button>
				</div>
			</aside>

			<SignOutModal
				open={confirmOpen}
				pending={pending}
				onClose={() => setConfirmOpen(false)}
				onConfirm={signOut}
			/>
		</>
	);
}
