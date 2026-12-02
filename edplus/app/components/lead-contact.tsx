"use client";

import Link from "next/link";
import LeadForm from "@/app/components/lead-form";
import { contacts, mailtoHref, phoneHref } from "@/app/data/contacts";
import { useI18n } from "@/app/i18n/I18nProvider";

export default function LeadContact() {
	const { t } = useI18n();

	return (
		<section id="contacto" className="ap-lead ap-stack">
			<div className="container">
				<div className="ap-lead-grid">
					<div className="ap-lead-copy">
						<div className="section-title mb-0">
							<span>{t("leadContact.eyebrow")}</span>
							<h2>
								{t("leadContact.title")}{" "}
								<span className="ap-hl ap-hl-strong">{t("leadContact.highlight")}</span>
							</h2>
						</div>
						<p>{t("leadContact.text")}</p>
						<div className="ap-lead-meta">
							<Link href="/contact" className="ap-lead-more">
								{t("leadContact.more")}
								<i className="ph ph-arrow-right" aria-hidden />
							</Link>
							<span>
								<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ap-accent, var(--ap-pumangol))" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
									<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
									<circle cx="12" cy="10" r="2.5" />
								</svg>
								{t("leadContact.location")}
							</span>
							<a href={mailtoHref}>
								<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ap-accent, var(--ap-pumangol))" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
									<rect x="2" y="4" width="20" height="16" rx="3" />
									<path d="M22 6l-10 7L2 6" />
								</svg>
								{contacts.email}
							</a>
							{phoneHref ? (
								<a href={phoneHref}>
									<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--ap-accent, var(--ap-pumangol))" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
										<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
									</svg>
									{contacts.phone}
								</a>
							) : null}
						</div>
					</div>

					<LeadForm />
				</div>
			</div>
		</section>
	);
}
