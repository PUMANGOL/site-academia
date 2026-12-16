"use client";

import Link from "next/link";
import SiteLogo from "@/app/components/site-logo";
import { useI18n } from "@/app/i18n/I18nProvider";
import { contacts, mailtoHref, phoneHref } from "@/app/data/contacts";

const columns = [
	{
		titleKey: "footer.training",
		links: [
			{ titleKey: "nav.courses", url: "/catalogo" },
			{ titleKey: "nav.forCompanies", url: "/parceiros" },
			{ titleKey: "nav.guide", url: "/orientador" },
		],
	},
	{
		titleKey: "footer.academy",
		links: [
			{ titleKey: "nav.about", url: "/about" },
			{ titleKey: "nav.instructors", url: "/instructors" },
			{ titleKey: "nav.news", url: "/noticias" },
		],
	},
];

// Rodapé: logótipo oficial com assinatura, três colunas e um só contacto,
// vindo de app/data/contacts.ts; na última linha, a nota sobre as imagens.
export default function FooterTwo() {
	const { t } = useI18n();
	return (
		<footer className="ap-foot">
			<div className="container">
				<div className="ap-foot-cols">
					<div>
						<Link href="/" aria-label={t("pages.home")}>
							<SiteLogo height={84} signature inverted />
						</Link>
						<p>{t("footer.aboutText")}</p>
					</div>
					{columns.map((column) => (
						<div key={column.titleKey}>
							<strong>{t(column.titleKey)}</strong>
							<ul>
								{column.links.map((item) => (
									<li key={item.url}>
										<Link href={item.url}>{t(item.titleKey)}</Link>
									</li>
								))}
							</ul>
						</div>
					))}
					<div>
						<strong>{t("nav.contact")}</strong>
						<ul>
							<li>{t("footer.locationValue")}</li>
							<li>
								<a href={mailtoHref}>{contacts.email}</a>
							</li>
							{phoneHref ? (
								<li>
									<a href={phoneHref}>{contacts.phone}</a>
								</li>
							) : null}
						</ul>
					</div>
				</div>
				<p className="ap-foot-fine">
					<span>{t("footer.copyright")}</span>
					<span>
						<Link href="/privacidade">{t("footer.links.privacy")}</Link>
						{" · "}
						<Link href="/termos">{t("footer.links.terms")}</Link>
						{" · "}
						<Link href="/faq">{t("nav.faq")}</Link>
					</span>
				</p>
				{/* Honestidade das imagens: as ilustrativas são geradas; as fotografias são da Academia. */}
				<p className="ap-foot-note">{t("imagery.note")}</p>
			</div>
		</footer>
	);
}
