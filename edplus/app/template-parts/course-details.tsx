"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import VideoPopup from "../VideoPopup";
import { Arrow, Icon } from "@/app/components/ap-icons";
import BottomBar from "@/app/components/bottom-bar";
import FreeEnrollmentModal from "@/app/components/free-enrollment-modal";
import { LeadButton } from "@/app/components/lead/lead-provider";
import { LevelTrail, ProgrammeCover, useEdition } from "@/app/components/programme-card";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { CourseDetail } from "@/db/queries/courses";
import type { LeadKind } from "@/db/schema/types";
import { formatPrice, getCoursePricing, pickLocale } from "@/lib/i18n-content";
import { splitDescription, toItems } from "@/lib/programme-meta";

const modalityKeys: Record<string, string> = {
	in_person: "courseDetails.modalityInPerson",
	online: "courseDetails.modalityOnline",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="ap-fsec" data-r>
			<h2>{title}</h2>
			{children}
		</section>
	);
}

// Lista de itens. Os conteúdos vêm numa frase com vírgulas e são separados;
// os resultados só passam a lista quando já vêm em linhas.
function Items({ text, sentence = false }: { text: string; sentence?: boolean }) {
	const lines = text
		.split("\n")
		.map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
		.filter(Boolean);
	const items = sentence ? toItems(text) : lines;
	return items.length > 1 ? (
		<ul className="ap-list">
			{items.map((item, index) => (
				<li key={index}>{item}</li>
			))}
		</ul>
	) : (
		<p>{text}</p>
	);
}

// Ficha de programa. A acção principal depende do tipo de oferta: brochura nos
// programas executivos; pedido de inscrição ou aviso da próxima edição na
// formação técnica. Nenhuma passa por carrinho nem pagamento online.
export default function CourseDetails({ course }: { course: CourseDetail }) {
	const { t, locale } = useI18n();
	const [videoOpen, setVideoOpen] = useState(false);
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [enrolled, setEnrolled] = useState(false);
	const box = useRef<HTMLDivElement>(null);

	const title = pickLocale(course.title, locale);
	const excerpt = pickLocale(course.excerpt, locale);
	const description = splitDescription(pickLocale(course.description, locale));
	const objectives = pickLocale(course.objectives, locale) || description.objectives;
	// O resumo do catálogo repete muitas vezes os objectivos: não se mostra duas vezes.
	const same = (a: string, b: string) => a.trim().replace(/\.$/, "") === b.trim().replace(/\.$/, "");
	const outcomes = objectives && !same(objectives, excerpt) ? objectives : "";
	const edition = useEdition(course);
	const pricing = getCoursePricing(course);
	const executive = course.offerType === "executive";
	const soldOut = course.seatsLeft === 0;
	const hours = course.durationMinutes ? Math.round(course.durationMinutes / 60) : 0;
	const modality = pricing.onRequest
		? t("courses.formats")
		: t(modalityKeys[course.modality] ?? "courseDetails.modalityInPerson");

	const primaryKind: LeadKind = executive ? "brochure" : edition && !soldOut ? "enrolment" : "interest";
	const secondaryKind: LeadKind = executive ? "conversation" : "proposal";
	const primaryLabel = t(`ficha.cta.${primaryKind}`);

	const primary = (className: string) =>
		enrolled ? (
			<Link href="/aluno/cursos" className={className}>
				{t("courseDetails.goToMyCourses")}
				<Arrow />
			</Link>
		) : pricing.isFree ? (
			<button type="button" className={className} onClick={() => setConfirmOpen(true)} disabled={soldOut}>
				{soldOut ? t("courseDetails.soldOut") : t("courseDetails.enrollFree")}
				{soldOut ? null : <Arrow />}
			</button>
		) : (
			<LeadButton kind={primaryKind} programme={title} className={className} arrow>
				{primaryLabel}
			</LeadButton>
		);

	return (
		<section className="ap-sec ap-sec-first ap-ficha">
			<div className="container">
				<p className="ap-crumbs">
					<Link href="/catalogo">{t("nav.courses")}</Link> / {t(`offer.${course.offerType}.name`)}
				</p>
				<div className="ap-fgrid">
					<header className="ap-fh" data-r>
						<div className="ap-cover">
							<ProgrammeCover course={course} sizes="(max-width: 991px) 100vw, 760px" />
							<span className="ap-chip">{t(`offer.${course.offerType}.name`)}</span>
						</div>
						<h1>{title}</h1>
						{excerpt ? <p className="ap-lead">{excerpt}</p> : null}
						<LevelTrail levels={course.audienceLevels} />
						<dl className="ap-factos">
							{hours ? (
								<div>
									<dt>{t("courseDetails.duration")}</dt>
									<dd>{t("courses.hours", { count: hours })}</dd>
								</div>
							) : null}
							<div>
								<dt>{t("courseDetails.modality")}</dt>
								<dd>{modality}</dd>
							</div>
							<div>
								<dt>{t("ficha.place")}</dt>
								<dd>{course.modality === "online" && !pricing.onRequest ? t("courseDetails.modalityOnline") : t("ficha.placeValue")}</dd>
							</div>
							<div>
								<dt>{t("ficha.nextEdition")}</dt>
								<dd>{edition ?? t("ficha.editionSoon")}</dd>
							</div>
						</dl>
						{course.videoId ? (
							<button type="button" className="ap-link ap-video-link" onClick={() => setVideoOpen(true)}>
								<Icon name="play" />
								{t("video.play")}
							</button>
						) : null}
					</header>

					<aside className="ap-side">
						<div className="ap-box" ref={box}>
							{enrolled ? <p>{t("courseDetails.enrolledNotice")}</p> : null}
							{primary("ap-btn")}
							{enrolled ? null : (
								<LeadButton kind={secondaryKind} programme={title} className="ap-btn ap-btn-alt">
									{t(`ficha.cta.${secondaryKind}`)}
								</LeadButton>
							)}
							<p>{pricing.isFree ? t("ficha.supportFree") : t(`ficha.support.${primaryKind}`)}</p>
						</div>
					</aside>

					<div className="ap-fbody">
						{description.audience ? (
							<Section title={t("ficha.forWho")}>
								<p>{description.audience}</p>
							</Section>
						) : null}
						{outcomes ? (
							<Section title={t("ficha.outcomes")}>
								<Items text={outcomes} />
							</Section>
						) : null}
						{description.contents ? (
							<Section title={executive ? t("ficha.programme") : t("ficha.contents")}>
								<Items text={description.contents} sentence />
							</Section>
						) : null}
						{description.rest.length ? (
							<Section title={t("ficha.about")}>
								{description.rest.map((paragraph, index) => (
									<p key={index}>{paragraph}</p>
								))}
							</Section>
						) : null}
						{course.instructors.length ? (
							<Section title={t("ficha.whoTeaches")}>
								<div className="ap-docs">
									{course.instructors.map((instructor) => (
										<div key={instructor.slug}>
											<b>{instructor.name}</b>
											<span>{pickLocale(instructor.headline, locale)}</span>
										</div>
									))}
								</div>
							</Section>
						) : null}
						<Section title={t("ficha.conditions")}>
							<dl className="ap-cond">
								<div>
									<dt>{t("ficha.investment")}</dt>
									<dd>
										{pricing.onRequest
											? t("courses.onRequest")
											: pricing.isFree
												? t("courseDetails.free")
												: formatPrice(pricing.price, course.currency)}
									</dd>
								</div>
								<div>
									<dt>{t("ficha.class")}</dt>
									<dd>{t("ficha.classValue", { count: course.seats ?? 30 })}</dd>
								</div>
								{course.seatsLeft !== null && edition ? (
									<div>
										<dt>{t("courseDetails.seatsLeft")}</dt>
										<dd>{course.seatsLeft}</dd>
									</div>
								) : null}
								<div>
									<dt>{t("courseDetails.language")}</dt>
									<dd>
										{course.language === "en" ? t("courseDetails.languageEn") : t("courseDetails.languagePt")}
									</dd>
								</div>
							</dl>
						</Section>
						{executive ? (
							<section className="ap-fsec ap-band" data-r>
								<h2>{t("ficha.orgTitle")}</h2>
								<p className="ap-lead">{t("ficha.orgLead")}</p>
								<div className="ap-acts">
									<LeadButton kind="proposal" programme={title} className="ap-btn" arrow>
										{t("ficha.cta.proposal")}
									</LeadButton>
								</div>
								<p className="ap-micro">
									<Icon name="check" />
									<span>{t("lead.promise")}</span>
								</p>
							</section>
						) : null}
					</div>
				</div>
			</div>

			<BottomBar anchor={box}>{primary("ap-btn ap-btn-block")}</BottomBar>

			{course.videoId ? <VideoPopup open={videoOpen} setOpen={setVideoOpen} videoId={course.videoId} /> : null}

			{confirmOpen ? (
				<FreeEnrollmentModal
					onClose={() => setConfirmOpen(false)}
					onEnrolled={() => setEnrolled(true)}
					course={{
						id: course.id,
						slug: course.slug,
						title,
						details: [modality, edition].filter(Boolean).join(" · "),
					}}
				/>
			) : null}
		</section>
	);
}
