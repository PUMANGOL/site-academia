"use client";

import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Arrow } from "@/app/components/ap-icons";
import { AreaCover } from "@/app/components/area-cover";
import { programmePicture } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel } from "@/db/schema/types";
import { formatDateRange, pickLocale } from "@/lib/i18n-content";
import { AUDIENCE_LEVELS, areaOf, hasOwnPhoto, sortLevels } from "@/lib/programme-meta";
import { safeImageSrc } from "@/lib/safe-image";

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

// Capa de um programa, por esta ordem: a fotografia carregada no backoffice; a
// imagem ilustrativa desse programa; a capa gráfica da área. Nunca a imagem de
// outro programa.
// Devolve também se a imagem mostrada é ilustrativa, para os usos grandes a etiquetarem.
export function programmeCoverOf(course: Pick<CourseListItem, "imageUrl" | "slug" | "categorySlugs">) {
	const area = areaOf(course.categorySlugs);
	if (hasOwnPhoto(course.imageUrl)) return { kind: "own" as const, src: course.imageUrl, area, picture: null };
	const picture = programmePicture(course.slug);
	return picture
		? { kind: "picture" as const, src: picture.src, area, picture }
		: { kind: "cover" as const, src: "", area, picture: null };
}

export function ProgrammeCover({ course, sizes }: { course: CourseListItem; sizes: string }) {
	const cover = programmeCoverOf(course);
	if (cover.kind === "own") {
		return <Image src={cover.src} alt="" fill sizes={sizes} unoptimized={/^https?:/i.test(cover.src)} />;
	}
	if (cover.kind === "picture") {
		return (
			<Image
				src={cover.src}
				alt=""
				fill
				sizes={sizes}
				style={cover.picture.focus ? { objectPosition: cover.picture.focus } : undefined}
			/>
		);
	}
	return <AreaCover area={cover.area} />;
}

// Miniatura de um programa onde só chegam o endereço guardado e o slug (pesquisa
// rápida, área do aluno), com a mesma regra da capa: fotografia própria, imagem
// desse programa, capa gráfica da área ou, sem área conhecida, uma caixa tingida.
// Nunca o ficheiro genérico guardado. Decorativa: o título está ao lado.
// `fill` ocupa a moldura posicionada em que está.
export function ProgrammeThumb({
	course,
	sizes,
	fill = false,
}: {
	course: { imageUrl: string; slug: string; categorySlugs?: string[] };
	sizes: string;
	fill?: boolean;
}) {
	const cover = programmeCoverOf({
		imageUrl: course.imageUrl,
		slug: course.slug,
		categorySlugs: Array.isArray(course.categorySlugs) ? course.categorySlugs : [],
	});
	const source = cover.kind === "cover" ? null : safeImageSrc(cover.src);
	const focus = cover.kind === "picture" ? cover.picture.focus : undefined;
	return (
		<span className={`ap-pc-thumb${fill ? " is-fill" : ""}`}>
			{source ? (
				<Image
					src={source.src}
					alt=""
					fill
					sizes={sizes}
					unoptimized={source.external}
					style={focus ? { objectPosition: focus } : undefined}
				/>
			) : cover.area ? (
				<AreaCover area={cover.area} />
			) : null}
		</span>
	);
}

// Data da próxima edição. As edições já terminadas chegam do servidor sem datas
// (db/queries/courses.ts), por isso aqui não se compara com o dia de hoje.
export function useEdition(course: Pick<CourseListItem, "startDate" | "endDate">) {
	const { locale } = useI18n();
	if (!course.startDate) return null;
	return formatDateRange(course.startDate, course.endDate, locale);
}

// Cartão de programa. Ao passar o ponteiro, a imagem aproxima 4% e a seta avança
// (imersao/programmes.css); as capas gráficas mantêm o desenho da linha.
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
				<span className="ap-pc-foot">
					<LevelTrail levels={course.audienceLevels} />
					<span className="ap-pc-go" aria-hidden="true">
						<Arrow />
					</span>
				</span>
			</span>
		</Link>
	);
}
