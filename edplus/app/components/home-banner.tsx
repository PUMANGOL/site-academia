"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/app/components/ap-icons";
import { CtaLink, LeadButton } from "@/app/components/lead/lead-provider";
import {
	isExternal,
	useBlockContent,
	type BlockData,
} from "@/app/components/page-blocks/use-block-content";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel } from "@/db/schema/types";
import { pickLocale } from "@/lib/i18n-content";
import { AUDIENCE_LEVELS, catalogHref } from "@/lib/programme-meta";

type Segment = "company" | "person";

// Topo da página inicial: o visitante diz se procura para a empresa ou para si
// e o texto e a acção principal ajustam-se. Os três níveis mostram um programa.
export default function HomeBanner({ data, courses = [] }: { data?: BlockData; courses?: CourseListItem[] }) {
	const { t, locale, text, flag } = useBlockContent("hero", data);
	const [segment, setSegment] = useState<Segment>("company");
	const [level, setLevel] = useState<AudienceLevel>("decide");
	const image = text("image");

	const forLevel = courses.filter((course) => course.audienceLevels.includes(level));
	const recommended = forLevel.find((course) => course.isFeatured) ?? forLevel[0];

	const recommendation = (
		<>
			<span className="ap-chip">{t(`levels.${level}.forWho`)}</span>
			{recommended ? (
				<>
					<b>{pickLocale(recommended.title, locale)}</b>
					<span>{t(`offer.${recommended.offerType}.name`)}</span>
					<Link href={catalogHref({ level })}>{t("hero.recLink")}</Link>
				</>
			) : (
				<>
					<b>{t("hero.recEmpty")}</b>
					<LeadButton kind="conversation" context={t(`levels.${level}.audience`)} className="ap-link">
						{t("lead.conversation.title")}
					</LeadButton>
				</>
			)}
		</>
	);

	return (
		<section className="ap-top">
			<div className="container">
				<div className="ap-top-grid">
					<div>
						<div className="ap-seg" data-s={segment} role="group" aria-label={t("hero.segLabel")}>
							{(["company", "person"] as const).map((item) => (
								<button
									key={item}
									type="button"
									aria-pressed={segment === item}
									onClick={() => setSegment(item)}
								>
									{t(`hero.seg.${item}`)}
								</button>
							))}
						</div>
						<h1>
							<span className="ap-ln">
								<span>{text("headline1")}</span>
							</span>
							<span className="ap-ln">
								<span>{text("headline2")}</span>
							</span>
						</h1>
						<div key={segment} className="ap-swap">
							<p className="ap-top-lead">{text(segment === "company" ? "leadCompany" : "leadPerson")}</p>
							{segment === "company" ? (
								<div className="ap-acts">
									<LeadButton kind="proposal" className="ap-btn" arrow>
										{t("lead.proposal.title")}
									</LeadButton>
									<LeadButton kind="conversation" className="ap-btn ap-btn-alt">
										{t("lead.conversation.title")}
									</LeadButton>
								</div>
							) : (
								<div className="ap-acts">
									<CtaLink href="/catalogo" className="ap-btn" arrow>
										{t("hero.seePrograms")}
									</CtaLink>
									<Link href="/orientador" className="ap-btn ap-btn-alt">
										{t("hero.findMine")}
									</Link>
								</div>
							)}
							<p className="ap-micro">
								<Icon name="check" />
								<span>{t(segment === "company" ? "lead.promise" : "hero.microPerson")}</span>
							</p>
						</div>
					</div>

					<div className="ap-top-visual">
						{image ? (
							<Image
								src={image}
								alt={text("caption")}
								width={670}
								height={758}
								priority
								sizes="(max-width: 991px) 0px, 392px"
								unoptimized={isExternal(image)}
							/>
						) : null}
						<span className="ap-top-cap">{text("caption")}</span>
						{flag("showSeal") && text("seal") ? <span className="ap-top-seal">{text("seal")}</span> : null}
						<div key={level} className="ap-rec ap-swap">
							{recommendation}
						</div>
					</div>
				</div>

				<ol className="ap-traj ap-traj-h ap-traj-sel">
					{AUDIENCE_LEVELS.map((item) => (
						<li key={item} className={item === level ? "is-on" : undefined}>
							<button type="button" aria-pressed={item === level} onClick={() => setLevel(item)}>
								<b>{t(`levels.${item}.name`)}</b>
								<span>{t(`levels.${item}.audience`)}</span>
							</button>
						</li>
					))}
				</ol>
				<div key={`m-${level}`} className="ap-rec ap-rec-m ap-swap">
					{recommendation}
				</div>
			</div>
		</section>
	);
}
