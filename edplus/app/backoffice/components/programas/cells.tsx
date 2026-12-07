import { ProgressBar, StatusBadge } from "@/app/backoffice/components/ui";
import type { CourseStatus } from "@/db/schema/types";
import {
	COURSE_STATUS_LABEL,
	COURSE_STATUS_TONE,
	editionSituation,
	formatEditionDates,
	seatsSummary,
} from "./meta";

// Peças das linhas de programas e edições: servem a lista, a agenda e o resumo.

export function CourseStatusBadge({ status }: { status: CourseStatus }) {
	return (
		<StatusBadge tone={COURSE_STATUS_TONE[status]} dot>
			{COURSE_STATUS_LABEL[status]}
		</StatusBadge>
	);
}

// Vagas e ocupação: a barra só aparece quando o programa tem limite de vagas;
// o texto diz sempre quantos inscritos há e quantas vagas sobram.
export function SeatsMeter({
	seats,
	enrolled,
	size = "sm",
}: {
	seats: number | null;
	enrolled: number;
	size?: "sm" | "md";
}) {
	const summary = seatsSummary(seats, enrolled);

	if (!summary.ratio) {
		return (
			<div className="bo-programas-seats">
				<span className="bo-programas-seats-text">{summary.label}</span>
				<span className="bo-cell-sub">{summary.note}</span>
			</div>
		);
	}

	return (
		<ProgressBar
			className="bo-programas-seats"
			label={summary.label}
			valueLabel={summary.note}
			value={summary.ratio.value}
			max={summary.ratio.max}
			tone={summary.tone}
			size={size}
		/>
	);
}

// Datas da edição e a sua situação (a decorrer, começa em N dias, realizada).
export function EditionDates({
	startDate,
	endDate,
	state,
	daysUntilStart,
}: {
	startDate: string | null;
	endDate: string | null;
	state: "upcoming" | "running" | "past" | "none";
	daysUntilStart: number | null;
}) {
	const dates = formatEditionDates(startDate, endDate);
	if (!dates) return <span className="bo-muted bo-nowrap">Sem data</span>;

	return (
		<>
			<span className="bo-nowrap">{dates}</span>
			<span className="bo-cell-sub">{editionSituation(state, daysUntilStart).label}</span>
		</>
	);
}
