"use client";

import LeadForm from "@/app/components/lead-form";
import { contacts, mailtoHref, phoneHref } from "@/app/data/contacts";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { Localized } from "@/db/schema";
import { pickLocale } from "@/lib/i18n-content";

// Pesquisa usada no mapa (Google Maps, sem chave de API).
const MAP_QUERY = "Academia Pumangol, Talatona, Luanda, Angola";
const MAP_EMBED_URL = `https://www.google.com/maps?q=${encodeURIComponent(MAP_QUERY)}&z=16&output=embed`;

export default function ContactSection({ programme }: { programme?: Localized | null }) {
	const { t, locale } = useI18n();
	const programmeTitle = programme ? pickLocale(programme, locale) : "";

	return (
		<section className="contact-us section-padding">
			<div className="container">
				<div className="row gy-5">
					<div className="col-xl-5 wow fadeInUp">
						<div className="section-title text-start">
							<h2>
								{t("contact.title")} <br />
								{t("contact.title2")}
							</h2>
						</div>
						<p className="contact-lead">{t("leadContact.text")}</p>

						<div className="contact-info">
							<div className="contact-item">
								<div className="cont_icon">
									<i className="ph ph-map-pin"></i>
								</div>
								<div className="cont_content">
									<h4>{t("contact.address")}</h4>
									<p>{t("contact.addressValue")}</p>
								</div>
							</div>

							<div className="contact-item">
								<div className="cont_icon">
									<i className="ph ph-envelope-simple"></i>
								</div>
								<div className="cont_content">
									<h4>{t("contact.email")}</h4>
									<p>
										<a href={mailtoHref}>{contacts.email}</a>
									</p>
								</div>
							</div>

							{phoneHref ? (
								<div className="contact-item">
									<div className="cont_icon">
										<i className="ph ph-phone"></i>
									</div>
									<div className="cont_content">
										<h4>{t("contact.phone")}</h4>
										<p>
											<a href={phoneHref}>{contacts.phone}</a>
										</p>
									</div>
								</div>
							) : null}

							<div className="contact-item">
								<div className="cont_icon">
									<i className="ph ph-clock"></i>
								</div>
								<div className="cont_content">
									<h4>{t("contact.hours")}</h4>
									<p>{t("contact.hoursValue")}</p>
								</div>
							</div>
						</div>
					</div>

					<div className="col-xl-7 wow fadeInUp">
						<LeadForm programme={programmeTitle || undefined} />
					</div>
				</div>

				<div className="contact-map wow fadeInUp">
					<iframe
						src={MAP_EMBED_URL}
						title={t("contact.mapTitle")}
						loading="lazy"
						referrerPolicy="no-referrer-when-downgrade"
						allowFullScreen
					/>
				</div>
			</div>
		</section>
	);
}
