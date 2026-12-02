"use client";

import Image from "next/image";
import Link from "next/link";
import { Arrow } from "@/app/components/ap-icons";
import { useI18n } from "@/app/i18n/I18nProvider";

// A especialidade só aparece quando está confirmada pelo formador
// (chave trainersHome.tNRole); sem ela fica o nome e a área em que ensina.
const trainers = [
	{ name: "Andreas Galsterer", role: "t1Role", teaches: "t1Teaches", photo: "/assets/img/academia/formador-andreas.jpg" },
	{ name: "Katy Martilíano", role: "", teaches: "t2Teaches", photo: "/assets/img/academia/formador-katy.jpg" },
	{ name: "Fernando Fallé", role: "", teaches: "t3Teaches", photo: "/assets/img/academia/formador-fernando.jpg" },
	{ name: "Miguel Soares", role: "", teaches: "t4Teaches", photo: "/assets/img/academia/formador-miguel.jpg" },
];

const initials = (name: string) =>
	name
		.split(" ")
		.map((part) => part[0])
		.join("")
		.slice(0, 2);

export default function InstructorsList() {
	const { t } = useI18n();

	return (
		<section className="ap-sec ap-sec-first">
			<div className="container">
				<header className="ap-cab">
					<h1>{t("nav.instructors")}</h1>
					<p className="ap-lead">{t("trainersHome.lead")}</p>
				</header>
				<div className="ap-people">
					{trainers.map((item, index) => (
						<article key={item.name} data-r style={{ ["--d" as string]: `${index * 0.08}s` }}>
							{item.photo ? (
								<Image src={item.photo} alt={item.name} width={480} height={480} sizes="(max-width: 831px) 50vw, 25vw" />
							) : (
								<div className="ap-mono" aria-hidden="true">
									{initials(item.name)}
								</div>
							)}
							<h3>{item.name}</h3>
							{item.role ? <p>{t(`trainersHome.${item.role}`)}</p> : null}
							<p>
								{t("trainersHome.teaches")}: {t(`trainersHome.${item.teaches}`)}
							</p>
						</article>
					))}
				</div>
				<div className="ap-panel" data-r>
					<h2>{t("trainersPage.panelTitle")}</h2>
					<p className="ap-lead">{t("trainersPage.panelLead")}</p>
					<div className="ap-acts">
						<Link href="/catalogo" className="ap-btn">
							{t("hero.seePrograms")}
							<Arrow />
						</Link>
					</div>
				</div>
			</div>
		</section>
	);
}
