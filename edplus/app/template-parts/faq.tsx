"use client";

import { LeadButton } from "@/app/components/lead/lead-provider";
import { useI18n } from "@/app/i18n/I18nProvider";

const questions = [1, 2, 3, 4, 5];

// Perguntas frequentes: as mesmas da página inicial, numa página própria.
export default function FAQPage() {
	const { t } = useI18n();

	return (
		<section className="ap-sec ap-sec-first">
			<div className="container">
				<header className="ap-cab">
					<h1>{t("faq.title")}</h1>
				</header>
				<div className="ap-faqs">
					{questions.map((n) => (
						<details key={n} open={n === 1}>
							<summary>{t(`faq.q${n}`)}</summary>
							<p>{t(`faq.a${n}`)}</p>
						</details>
					))}
				</div>
				<div className="ap-panel ap-block" data-r>
					<h2>{t("faq.moreTitle")}</h2>
					<p className="ap-lead">{t("contactPage.lead")}</p>
					<div className="ap-acts">
						<LeadButton kind="conversation" programme={t("faq.title")} className="ap-btn" arrow>
							{t("lead.conversation.title")}
						</LeadButton>
					</div>
				</div>
			</div>
		</section>
	);
}
