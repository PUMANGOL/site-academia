"use client";

import { useEffect } from "react";
import { Icon } from "@/app/components/ap-icons";
import Foto from "@/app/components/foto";
import { LeadButton, useLead } from "@/app/components/lead/lead-provider";
import { contacts, mailtoHref, phoneHref, whatsappHref } from "@/app/data/contacts";
import { fotos } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { Localized } from "@/db/schema/types";
import { pickLocale } from "@/lib/i18n-content";

// Ligação para o mapa, em vez de um mapa interactivo carregado na página.
const MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
	"Academia Pumangol, Talatona, Luanda, Angola"
)}`;

// Larguras reais de cada fotografia: duas por linha; a partir de 62rem numa coluna
// de metade do contentor (960, 1140 e 1320 px), ao lado dos contactos.
const PHOTO_SIZES =
	"(min-width: 87.5rem) 19.25rem, (min-width: 75rem) 16.5rem, (min-width: 62rem) 13.5rem, (min-width: 48rem) 21.5rem, (min-width: 36rem) 16rem, calc(50vw - 1.4rem)";

// As fotografias reais da entrada e da recepção, com a legenda em placa branca.
const PHOTOS = [
	{ picture: fotos.edificio, caption: "inner.contactCaption1" },
	{ picture: fotos.recepcao, caption: "inner.contactCaption2" },
] as const;

// Contactos: uma conversa com um consultor ou um pedido de proposta, e um só
// contacto (app/data/contacts.ts). /contact?programa=<slug> abre o pedido já
// com o programa escolhido.
export default function ContactSection({ programme }: { programme?: Localized | null }) {
	const { t, locale } = useI18n();
	const openLead = useLead();
	// O título do programa aparece no pedido; sem programa, segue só o contexto interno.
	const request = programme
		? { programme: pickLocale(programme, locale) }
		: { context: t("contactPage.context") };

	useEffect(() => {
		if (programme) openLead({ kind: "conversation", programme: pickLocale(programme, locale) });
		// Só na chegada à página.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return (
		<section className="ap-sec ap-sec-first">
			<div className="container">
				<header className="ap-cab">
					<h1>{t("nav.contact")}</h1>
					<p className="ap-lead">{t("contactPage.lead")}</p>
					<div className="ap-acts">
						<LeadButton kind="conversation" {...request} className="ap-btn" arrow>
							{t("lead.conversation.title")}
						</LeadButton>
						<LeadButton kind="proposal" {...request} className="ap-btn ap-btn-alt">
							{t("lead.proposal.title")}
						</LeadButton>
					</div>
				</header>

				<div className="ap-block ap-contact-where" data-r>
					<div>
						<h2>{t("contactPage.whereTitle")}</h2>
						<dl className="ap-cond">
							<div>
								<dt>
									<Icon name="pin" />
									{t("contact.address")}
								</dt>
								<dd>
									{t("contact.addressValue")}
									<br />
									<a href={MAP_URL} target="_blank" rel="noreferrer">
										{t("contactPage.map")}
									</a>
								</dd>
							</div>
							<div>
								<dt>
									<Icon name="mail" />
									{t("contact.email")}
								</dt>
								<dd>
									<a href={mailtoHref}>{contacts.email}</a>
								</dd>
							</div>
							{phoneHref ? (
								<div>
									<dt>
										<Icon name="phone" />
										{t("contact.phone")}
									</dt>
									<dd>
										<a href={phoneHref}>{contacts.phone}</a>
										{whatsappHref ? (
											<>
												{" · "}
												<a href={whatsappHref} target="_blank" rel="noreferrer">
													WhatsApp
												</a>
											</>
										) : null}
									</dd>
								</div>
							) : null}
							<div>
								<dt>
									<Icon name="clock" />
									{t("contact.hours")}
								</dt>
								<dd>{t("contact.hoursValue")}</dd>
							</div>
						</dl>
					</div>
					<div className="ap-contact-photos" role="group" aria-label={t("inner.contactPhotos")}>
						{PHOTOS.map(({ picture, caption }) => (
							<figure key={picture.src} className="ap-contact-photo">
								<Foto picture={picture} sizes={PHOTO_SIZES} ratio="1 / 1" wipe />
								<figcaption className="ap-foto-cap">{t(caption)}</figcaption>
							</figure>
						))}
					</div>
				</div>
			</div>
		</section>
	);
}
