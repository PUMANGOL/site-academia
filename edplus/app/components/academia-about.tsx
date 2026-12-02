"use client";

import Image from "next/image";
import Link from "next/link";
import { Arrow } from "@/app/components/ap-icons";
import { RouteMark } from "@/app/components/area-cover";
import { LeadButton } from "@/app/components/lead/lead-provider";
import { useI18n } from "@/app/i18n/I18nProvider";

const timeline = ["t1", "t2", "t3", "t4"] as const;

const photos = [
	{ src: "/assets/img/about/edificio-talatona.jpg", key: "photoBuilding" },
	{ src: "/assets/img/about/sala-formacao.jpg", key: "photoRoom" },
	{ src: "/assets/img/about/recepcao.jpg", key: "photoReception" },
] as const;

// A Academia: história em trajecto, missão, visão e valores, instalações e parceiros.
export default function AcademiaAbout() {
	const { t } = useI18n();

	return (
		<>
			<section className="ap-sec ap-sec-first">
				<div className="container">
					<header className="ap-cab">
						<h1>{t("academia.facilityTitle")}</h1>
						<p className="ap-lead">{t("academia.storyP1")}</p>
					</header>

					<div className="ap-block" data-r>
						<h2>{t("academia.trajectTitle")}</h2>
						<ol className="ap-traj">
							{timeline.map((item) => (
								<li key={item}>
									<small>{t(`academia.${item}Year`)}</small>
									<b>{t(`academia.${item}Title`)}</b>
									<p>{t(`academia.${item}Text`)}</p>
								</li>
							))}
						</ol>
					</div>

					<div className="ap-block">
						<h2 data-r>{t("academia.valuesTitle")}</h2>
						<div className="ap-trio">
							{(["mission", "vision", "values"] as const).map((item, index) => (
								<div key={item} data-r style={{ ["--d" as string]: `${index * 0.08}s` }}>
									<h3>{t(`academia.${item}`)}</h3>
									<p>{t(`academia.${item}Text`)}</p>
								</div>
							))}
						</div>
					</div>

					<div className="ap-block">
						<h2 data-r>{t("academia.venueTitle")}</h2>
						<p className="ap-sub">{t("academia.facilityText")}</p>
						<div className="ap-photos" data-r>
							{photos.map((photo) => (
								<Image
									key={photo.key}
									src={photo.src}
									alt={t(`academia.${photo.key}`)}
									width={720}
									height={720}
									sizes="(max-width: 767px) 50vw, 352px"
								/>
							))}
						</div>
					</div>

					<div id="parcerias" className="ap-block" data-r>
						<h2>{t("academia.partnersTitle")}</h2>
						<p className="ap-sub">{t("academia.novaText")}</p>
						<Image
							src="/assets/img/about/nova-logo-exec-education.png"
							alt={t("academia.nova")}
							width={625}
							height={110}
							className="ap-partner-logo"
						/>
					</div>

					<div className="ap-closing ap-block" data-r>
						<RouteMark />
						<h2>
							{t("futureCta.title")}
							<br />
							{t("futureCta.highlight")}
						</h2>
						<div className="ap-acts">
							<Link href="/catalogo" className="ap-btn">
								{t("hero.seePrograms")}
								<Arrow />
							</Link>
							<LeadButton kind="proposal" className="ap-btn ap-btn-alt">
								{t("lead.proposal.title")}
							</LeadButton>
						</div>
					</div>
				</div>
			</section>
		</>
	);
}
