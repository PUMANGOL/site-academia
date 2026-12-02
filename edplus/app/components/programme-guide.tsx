"use client";

import { useEffect, useRef, useState, type SetStateAction } from "react";
import { LeadButton } from "@/app/components/lead/lead-provider";
import ProgrammeCard from "@/app/components/programme-card";
import { useI18n } from "@/app/i18n/I18nProvider";
import type { CourseListItem } from "@/db/queries/courses";
import type { AudienceLevel } from "@/db/schema/types";
import { AREA_SLUGS, AUDIENCE_LEVELS } from "@/lib/programme-meta";

type Answers = { who?: "company" | "person"; level?: AudienceLevel; area?: string };

// Orientador de programas: três perguntas e uma recomendação por regras, a
// partir das etiquetas do catálogo (nível e área). Sem conversa automática.
export default function ProgrammeGuide({ courses }: { courses: CourseListItem[] }) {
	const { t } = useI18n();
	const [answers, setAnswers] = useState<Answers>({});
	const step = answers.who === undefined ? 0 : answers.level === undefined ? 1 : answers.area === undefined ? 2 : 3;
	const heading = useRef<HTMLHeadingElement>(null);
	// Só depois de uma resposta: na chegada à página o foco fica onde está.
	const [answered, setAnswered] = useState(false);

	function answer(next: SetStateAction<Answers>) {
		setAnswered(true);
		setAnswers(next);
	}

	// Cada resposta troca a pergunta (e o botão que tinha o foco): o foco passa
	// para o título novo, que o leitor de ecrã anuncia.
	useEffect(() => {
		if (answered) heading.current?.focus();
	}, [step, answered]);

	const questions = [
		{
			title: t("guide.q1"),
			options: (["company", "person"] as const).map((value) => ({
				label: t(`guide.who.${value}`),
				pick: () => answer({ who: value }),
			})),
		},
		{
			title: t("guide.q2"),
			options: AUDIENCE_LEVELS.map((value) => ({
				label: t(`levels.${value}.audience`),
				pick: () => answer((current) => ({ ...current, level: value })),
			})),
		},
		{
			title: t("guide.q3"),
			options: [...AREA_SLUGS, ""].map((value) => ({
				label: value ? t(`areas.${value}.name`) : t("guide.anyArea"),
				pick: () => answer((current) => ({ ...current, area: value })),
			})),
		},
	];

	let body;
	if (step < 3) {
		const question = questions[step];
		body = (
			<div key={step} className="ap-swap">
				<div className="ap-dlg-progress ap-guide-progress">
					<i style={{ ["--p" as string]: (step + 1) / 3 }} />
				</div>
				<p className="ap-dlg-step">{t("guide.step", { n: step + 1 })}</p>
				<h2 ref={heading} tabIndex={-1}>
					{question.title}
				</h2>
				<div className="ap-ops">
					{question.options.map((option) => (
						<button key={option.label} type="button" onClick={option.pick}>
							{option.label}
						</button>
					))}
				</div>
			</div>
		);
	} else {
		const level = answers.level!;
		const forLevel = courses.filter((course) => course.audienceLevels.includes(level));
		const exact = answers.area ? forLevel.filter((course) => course.categorySlugs.includes(answers.area!)) : forLevel;
		const shown = (exact.length ? exact : forLevel).slice(0, 6);
		const context = t("guide.context", {
			who: t(`guide.whoShort.${answers.who}`),
			level: t(`levels.${level}.name`),
			area: answers.area ? t(`areas.${answers.area}.name`) : t("guide.areaOpen"),
		});
		body = (
			<div className="ap-swap">
				<h2 ref={heading} tabIndex={-1}>
					{shown.length ? t("guide.resultTitle") : t("guide.noneTitle")}
				</h2>
				{answers.area && !exact.length && forLevel.length ? (
					<p className="ap-sub">{t("guide.noArea", { area: t(`areas.${answers.area}.name`) })}</p>
				) : null}
				{shown.length ? (
					<div className="ap-pcs">
						{shown.map((course, index) => (
							<ProgrammeCard key={course.id} course={course} index={index} />
						))}
					</div>
				) : (
					<p className="ap-sub">{t("guide.noneText")}</p>
				)}
				{answers.who === "company" ? <p className="ap-sub">{t("guide.companyNote")}</p> : null}
				<div className="ap-acts">
					{answers.who === "company" ? (
						<LeadButton kind="proposal" context={context} className="ap-btn" arrow>
							{t("lead.proposal.title")}
						</LeadButton>
					) : null}
					<LeadButton
						kind="conversation"
						context={context}
						className={`ap-btn${answers.who === "company" ? " ap-btn-alt" : ""}`}
					>
						{t("lead.conversation.title")}
					</LeadButton>
					<button type="button" className="ap-btn ap-btn-alt" onClick={() => answer({})}>
						{t("guide.restart")}
					</button>
				</div>
			</div>
		);
	}

	return (
		<section className="ap-sec ap-sec-first">
			<div className="container">
				<header className="ap-cab">
					<h1>{t("guide.title")}</h1>
				</header>
				{body}
			</div>
		</section>
	);
}
