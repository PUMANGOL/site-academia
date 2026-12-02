"use client";

import { useEffect, type RefObject } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/app/i18n/I18nProvider";
import LanguageSwitcher from "@/app/i18n/LanguageSwitcher";
import ThemeSwitcher from "@/app/components/theme-switcher";
import SiteLogo from "@/app/components/site-logo";
import { LeadButton } from "@/app/components/lead/lead-provider";
import { isCurrent, mainNav } from "./header2";

type OffcanvasProps = {
	isOpen: boolean;
	setIsOpen: (value: boolean) => void;
	onOpenSearch?: () => void;
	// Botão que abre o menu: recebe o foco quando o pedido aberto daqui fecha.
	menuButton?: RefObject<HTMLElement | null>;
};

export default function Offcanvas({ isOpen, setIsOpen, onOpenSearch, menuButton }: OffcanvasProps) {
	const { t } = useI18n();
	const pathname = usePathname();

	useEffect(() => {
		document.body.classList.toggle("offcanvas-open", isOpen);
		return () => document.body.classList.remove("offcanvas-open");
	}, [isOpen]);

	function closeMenu() {
		setIsOpen(false);
	}

	return (
		<>
			<div className="fix-area">
				<div className={`offcanvas__info ${isOpen ? "info-open" : ""}`}>
					<div className="offcanvas__wrapper">
						<div className="offcanvas__content">
							<div className="offcanvas__top d-flex justify-content-between align-items-center">
								<div className="offcanvas__logo">
									<Link href="/" onClick={closeMenu} aria-label={t("pages.home")}>
										<SiteLogo height={40} />
									</Link>
								</div>

								<div className="offcanvas__close">
									<button type="button" onClick={closeMenu} aria-label={t("lead.close")}>
										<i className="fas fa-times"></i>
									</button>
								</div>
							</div>

							<div className="offcanvas-tools">
								<button
									type="button"
									className="search_btn"
									aria-label={t("search.button")}
									onClick={() => {
										closeMenu();
										onOpenSearch?.();
									}}
								>
									<i className="ph ph-magnifying-glass"></i>
								</button>
								<ThemeSwitcher />
								<LanguageSwitcher />
							</div>

							<div className="mobile-menu fix">
								<ul className="mobile-menu-list">
									{mainNav.map((item) => (
										<li key={item.href}>
											<Link
												href={item.href}
												onClick={closeMenu}
												aria-current={isCurrent(pathname, item.match) ? "page" : undefined}
											>
												{t(item.key)}
											</Link>
										</li>
									))}
								</ul>
							</div>

							{/* O menu fecha-se ao abrir o pedido: depois, o foco volta ao botão do menu. */}
							<div onClick={closeMenu}>
								<LeadButton
									kind="conversation"
									className="ap-btn ap-btn-block"
									returnFocus={menuButton}
									arrow
								>
									{t("lead.conversation.title")}
								</LeadButton>
							</div>
						</div>
					</div>
				</div>
			</div>
			<div className={`offcanvas__overlay ${isOpen ? "overlay-open" : ""}`} onClick={closeMenu}></div>
		</>
	);
}
