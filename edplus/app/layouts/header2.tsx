"use client";
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useWOW } from "@/app/hooks/useWOW";
import { useHeaderOffset, usePublicSite } from "@/app/hooks/useHeaderOffset";
import Link from "next/link";
import PopupSearch from "./popupSearch";
import Offcanvas from "./offCanvas";
import LanguageSwitcher from "@/app/i18n/LanguageSwitcher";
import ThemeSwitcher from "@/app/components/theme-switcher";
import SiteLogo from "@/app/components/site-logo";
import { InlineScript } from "@/app/components/inline-script";
import JourneyStrip from "@/app/components/journey/journey-strip";
import { LeadButton } from "@/app/components/lead/lead-provider";
import { useI18n } from "@/app/i18n/I18nProvider";

// Menu do site: a oferta primeiro, "Para empresas" ao mesmo nível e a conversa
// com um consultor sempre à vista.
export const mainNav = [
	{ key: "nav.courses", href: "/catalogo", match: ["/catalogo", "/courses", "/orientador"] },
	{ key: "nav.forCompanies", href: "/parceiros", match: ["/parceiros"] },
	{ key: "nav.instructors", href: "/instructors", match: ["/instructors"] },
	{ key: "nav.news", href: "/noticias", match: ["/noticias"] },
	{ key: "nav.about", href: "/about", match: ["/about"] },
	{ key: "nav.contact", href: "/contact", match: ["/contact"] },
];

// Correm ao ler o HTML do servidor, antes da primeira pintura: a página já se
// desenha com o aspecto do site público e com a altura certa do cabeçalho fixo,
// sem saltar quando o JavaScript chega (usePublicSite e useHeaderOffset mantêm
// os dois valores depois disso).
const PUBLIC_SITE = `document.body.classList.add("site-public")`;
const HEADER_OFFSET = `(function(){var h=document.getElementById("navigation");if(h){document.documentElement.style.setProperty("--header-height",h.offsetHeight+"px")}})()`;

export const isCurrent = (pathname: string | null, match: string[]) =>
	match.some((prefix) => pathname === prefix || pathname?.startsWith(`${prefix}/`));

export default function Header() {
	const [searchOpen, setSearchOpen] = useState(false);
	const [offcanvasOpen, setOffcanvasOpen] = useState(false);
	const menuButton = useRef<HTMLButtonElement>(null);
	const { t } = useI18n();
	const pathname = usePathname();
	useWOW({ animateClass: "animated" });
	useHeaderOffset();
	usePublicSite();

	return (
		<>
			<InlineScript html={PUBLIC_SITE} />
			<header id="navigation" className="header_2">
				<div className="main-header">
					<div className="container">
						<div className="header-inner">
							<div className="site-logo">
								<Link href="/" aria-label={t("pages.home")}>
									<SiteLogo height={44} priority />
								</Link>
							</div>

							<nav id="main-menu" aria-label={t("nav.label")}>
								<ul>
									{mainNav.map((item) => {
										const current = isCurrent(pathname, item.match);
										return (
											<li key={item.href} className={current ? "is-current" : undefined}>
												<Link href={item.href} aria-current={current ? "page" : undefined}>
													{t(item.key)}
												</Link>
											</li>
										);
									})}
								</ul>
							</nav>

							<div className="header_right">
								<div className="header-desktop-tools">
									<button
										type="button"
										className="search_btn align-self-center"
										aria-label={t("search.button")}
										onClick={() => setSearchOpen(true)}
									>
										<i className="ph ph-magnifying-glass"></i>
									</button>
									<ThemeSwitcher />
									<LanguageSwitcher />
								</div>

								<LeadButton kind="conversation" className="ap-btn ap-btn-sm d-none d-xl-inline-flex">
									{t("lead.conversation.title")}
								</LeadButton>

								<button
									ref={menuButton}
									type="button"
									className="menu_btn sidebar__toggle align-self-center"
									aria-label={t("nav.menu")}
									onClick={() => setOffcanvasOpen(true)}
								>
									<svg
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.5"
										aria-hidden="true"
									>
										<rect x="1.5" y="1.5" width="8.7" height="8.7" rx="1.3" />
										<rect x="13.75" y="1.5" width="8.7" height="8.7" rx="1.3" />
										<rect x="1.5" y="13.75" width="8.7" height="8.7" rx="1.3" />
										<circle cx="18.1" cy="18.1" r="4.35" />
									</svg>
								</button>
							</div>
						</div>
					</div>
				</div>
				<div className="ap-progress" aria-hidden="true" />
			</header>
			<InlineScript html={HEADER_OFFSET} />

			{/* "O seu percurso": os passos da situação que o visitante escolheu. */}
			<JourneyStrip />

			<PopupSearch searchOpen={searchOpen} setSearchOpen={setSearchOpen} />

			<Offcanvas
				isOpen={offcanvasOpen}
				setIsOpen={setOffcanvasOpen}
				onOpenSearch={() => setSearchOpen(true)}
				menuButton={menuButton}
			/>
		</>
	);
}
