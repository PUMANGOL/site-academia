"use client";

import Image from "next/image";
import Foto from "@/app/components/foto";
import Gallery from "@/app/components/gallery";
import TrainersHighlight from "@/app/components/trainers-highlight";
import { Closing, StepsBand } from "@/app/components/trajecto-blocks";
import { fotos } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";
import { messageText } from "@/lib/page-blocks";

const ABOUT_STEPS = {
	steps: [1, 2, 3, 4].map((n) => ({
		title: messageText(`empresas.s${n}Title`),
		text: messageText(`empresas.s${n}Text`),
		image: n === 3 ? fotos.sessao.src : "",
	})),
};

// A Academia: a fachada, o trajecto (com a fotografia da conferência com a NOVA
// SBE no marco de 2021), missão, visão e valores, como trabalhamos, quem ensina,
// as instalações em mosaico, as parcerias e o fecho. Só fotografias reais.

const timeline = ["t1", "t2", "t3", "t4"] as const;

// Galeria em mosaico com fotografias reais da Academia (nove: a grelha fecha sem
// buracos nas duas larguras). A fachada fica no topo, a conferência com a NOVA SBE
// no marco de 2021 e os certificados no fecho: não se repetem aqui.
const venueGallery = {
	variant: "mosaic",
	kicker: messageText("academia.venueEyebrow"),
	title: messageText("academia.venueTitle"),
	lead: messageText("academia.facilityText"),
	items: [
		{ caption: messageText("gallery.c7"), image: fotos.turma.src },
		{ caption: messageText("gallery.c2"), image: fotos.recepcao.src },
		{ caption: messageText("gallery.c3"), image: fotos.sala.src },
		{ caption: messageText("gallery.c4"), image: fotos.sessao.src },
		{ caption: messageText("gallery.c5"), image: fotos.sessaoConversa.src },
		{ caption: messageText("gallery.c9"), image: fotos.conversa.src },
		{ caption: messageText("gallery.c10"), image: fotos.intervalo.src },
		{ caption: messageText("gallery.c8"), image: fotos.palco.src },
		{ caption: messageText("gallery.c11"), image: fotos.plateia.src },
	],
};

export default function AcademiaAbout() {
	const { t } = useI18n();

	return (
		<>
			<section className="ap-sec ap-sec-first">
				<div className="container">
					<div className="ap-about-top">
						<header className="ap-cab">
							<p className="ap-kicker">{t("academia.eyebrow")}</p>
							<h1>{t("academia.facilityTitle")}</h1>
							<p className="ap-lead">{t("academia.storyP1")}</p>
						</header>
						{/* Primeiro ecrã: sem animação de entrada (não atrasa a imagem). */}
						<figure className="ap-about-facade">
							<Foto
								picture={fotos.edificio}
								sizes="(min-width: 82rem) 36rem, (min-width: 62rem) 44vw, calc(100vw - 1.5rem)"
							/>
							<figcaption className="ap-foto-cap">{t("hero.caption")}</figcaption>
						</figure>
					</div>
				</div>
			</section>

			<section className="ap-sec">
				<div className="container">
					<div data-r>
						<h2>{t("academia.trajectTitle")}</h2>
						<ol className="ap-traj ap-about-tl">
							{timeline.map((item) => (
								<li key={item} className={item === "t3" ? "ap-about-tl-photo" : undefined}>
									<div className="ap-about-tl-text">
										<small>{t(`academia.${item}Year`)}</small>
										<b>{t(`academia.${item}Title`)}</b>
										<p>{t(`academia.${item}Text`)}</p>
									</div>
									{item === "t3" ? (
										<figure className="ap-about-tl-fig">
											<Foto
												picture={fotos.grupoNova}
												sizes="(min-width: 82rem) 34rem, (min-width: 62rem) 40vw, calc(100vw - 4.5rem)"
												wipe
											/>
											<figcaption>{t("gallery.conference")}</figcaption>
										</figure>
									) : null}
								</li>
							))}
						</ol>
					</div>
				</div>
			</section>

			<section className="ap-sec">
				<div className="container">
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
			</section>

			{/* "Como trabalhamos": os quatro passos. Nesta página só entram fotografias
			    reais: a da sessão no passo "Formação"; os outros passos ficam só com texto. */}
			<StepsBand data={ABOUT_STEPS} />

			{/* "Quem ensina": os quatro formadores, sem dados. */}
			<TrainersHighlight />

			<Gallery data={venueGallery} />

			<section id="parcerias" className="ap-sec">
				<div className="container">
					<div data-r>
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
				</div>
			</section>

			<Closing />
		</>
	);
}
