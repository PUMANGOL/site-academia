"use client";

import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { AreaCover } from "@/app/components/area-cover";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel } from "@/db/schema/types";
import { formatDateRange, pickLocale } from "@/lib/i18n-content";
import { AUDIENCE_LEVELS, areaOf, hasOwnPhoto, sortLevels } from "@/lib/programme-meta";

// Três marcos (decidir, gerir, executar): os preenchidos são os níveis do programa.
export function LevelTrail({ levels }: { levels: AudienceLevel[] }) {
	const { t } = useI18n();
	if (!levels.length) return null;
	return (
		<span className="ap-level">
			<span className="ap-trail" aria-hidden="true">
				{AUDIENCE_LEVELS.map((level) => (
					<i key={level} className={levels.includes(level) ? "is-on" : undefined} />
				))}
			</span>
			<span>
				{t("programme.level")}:{" "}
				{sortLevels(levels)
					.map((level) => t(`levels.${level}.name`))
					.join(` ${t("programme.and")} `)}
			</span>
		</span>
	);
}

// Capa de um programa: a fotografia carregada no backoffice ou a capa da área.
export function ProgrammeCover({ course, sizes }: { course: CourseListItem; sizes: string }) {
	return hasOwnPhoto(course.imageUrl) ? (
		<Image src={course.imageUrl} alt="" fill sizes={sizes} unoptimized={/^https?:/i.test(course.imageUrl)} />
	) : (
		<AreaCover area={areaOf(course.categorySlugs)} />
	);
}

// Data da próxima edição. As edições já terminadas chegam do servidor sem datas
// (db/queries/courses.ts), por isso aqui não se compara com o dia de hoje.
export function useEdition(course: Pick<CourseListItem, "startDate" | "endDate">) {
	const { locale } = useI18n();
	if (!course.startDate) return null;
	return formatDateRange(course.startDate, course.endDate, locale);
}

export default function ProgrammeCard({ course, index = 0 }: { course: CourseListItem; index?: number }) {
	const { t, locale } = useI18n();
	const edition = useEdition(course);
	const hours = course.durationMinutes ? Math.round(course.durationMinutes / 60) : 0;

	return (
		<Link
			href={`/courses/${course.slug}`}
			className="ap-pc"
			data-r
			style={{ "--d": `${Math.min(index, 5) * 0.08}s` } as CSSProperties}
		>
			<span className="ap-cover">
				<ProgrammeCover course={course} sizes="(max-width: 703px) 100vw, (max-width: 1055px) 50vw, 33vw" />
				<span className="ap-chip">{t(`offer.${course.offerType}.name`)}</span>
			</span>
			<span className="ap-pc-body">
				<span className="ap-pc-title">{pickLocale(course.title, locale)}</span>
				<span className="ap-pc-text">{pickLocale(course.excerpt, locale)}</span>
				<span className="ap-facts">
					{hours ? <span>{t("courses.hours", { count: hours })}</span> : null}
					<span>{edition ? t("programme.nextEdition", { date: edition }) : t("programme.editionSoon")}</span>
				</span>
				<LevelTrail levels={course.audienceLevels} />
			</span>
		</Link>
	);
}
