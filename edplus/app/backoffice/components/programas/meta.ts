// Rótulos e pequenas contas partilhados pelos ecrãs de programas, edições e categorias.
// Sem imports do servidor: serve tanto as páginas como os componentes de cliente.

import type { AudienceLevel, CourseModality, CourseStatus, OfferType, SkillLevel } from "@/db/schema/types";
import type { EnrollmentStatus } from "@/db/schema/orders";
import { formatDay } from "@/lib/backoffice-period";

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export const COURSE_STATUS_LABEL: Record<CourseStatus, string> = {
	published: "Publicado",
	draft: "Rascunho",
	archived: "Arquivado",
};

export const COURSE_STATUS_TONE: Record<CourseStatus, Tone> = {
	published: "success",
	draft: "warning",
	archived: "neutral",
};

// Nome de cada oferta no singular, para a linha de um programa.
export const OFFER_TYPE_LABEL: Record<OfferType, string> = {
	executive: "Programa executivo",
	technical: "Formação técnica e operacional",
};

export const OFFER_TYPE_SHORT: Record<OfferType, string> = {
	executive: "Executivo",
	technical: "Técnica",
};

export const AUDIENCE_LEVEL_LABEL: Record<AudienceLevel, string> = {
	decide: "Decidir",
	manage: "Gerir",
	execute: "Executar",
};

export const AUDIENCE_LEVEL_HINT: Record<AudienceLevel, string> = {
	decide: "Administradores e executivos de topo",
	manage: "Directores e gestores",
	execute: "Equipas técnicas e operacionais",
};

export const MODALITY_LABEL: Record<CourseModality, string> = {
	in_person: "Presencial",
	online: "Online",
};

export const SKILL_LEVEL_LABEL: Record<SkillLevel, string> = {
	beginner: "Iniciante",
	intermediate: "Intermédio",
	advanced: "Avançado",
};

export const ENROLMENT_STATUS_LABEL: Record<EnrollmentStatus, string> = {
	not_started: "Não iniciado",
	in_progress: "Em curso",
	completed: "Concluído",
};

export const ENROLMENT_STATUS_TONE: Record<EnrollmentStatus, Tone> = {
	not_started: "neutral",
	in_progress: "info",
	completed: "success",
};

// Valores dos filtros no endereço (em português) e o que significam para as consultas.
export const STATUS_PARAM: Record<string, CourseStatus> = {
	publicado: "published",
	rascunho: "draft",
	arquivado: "archived",
};

export const OFFER_PARAM: Record<string, OfferType> = {
	executiva: "executive",
	tecnica: "technical",
};

export const EDITION_PARAM: Record<string, "scheduled" | "unscheduled"> = {
	marcada: "scheduled",
	"sem-data": "unscheduled",
};

// Lê um valor do endereço só nas chaves próprias do mapa.
export function fromParam<T>(map: Record<string, T>, value: string): T | null {
	return Object.hasOwn(map, value) ? map[value] : null;
}

// "8 h", "1 h 30 min", "45 min"; null quando a duração não está definida.
export function formatCourseDuration(minutes: number | null | undefined): string | null {
	if (minutes === null || minutes === undefined || minutes <= 0) return null;
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	if (hours === 0) return `${rest} min`;
	return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

// Datas de uma edição: "15 Dez 2026", "15 – 17 Dez 2026", "28 Nov – 2 Dez 2026".
export function formatEditionDates(start: string | null, end: string | null): string | null {
	if (!start) return null;
	if (!end || end === start) return formatDay(start);
	const sameYear = start.slice(0, 4) === end.slice(0, 4);
	const sameMonth = sameYear && start.slice(5, 7) === end.slice(5, 7);
	if (sameMonth) return `${Number(start.slice(8, 10))} – ${formatDay(end)}`;
	if (sameYear) return `${formatDay(start, { year: false })} – ${formatDay(end)}`;
	return `${formatDay(start)} – ${formatDay(end)}`;
}

export type EditionSituation = { label: string; tone: Tone };

// Situação da edição em palavras: a decorrer, quando começa, já realizada ou sem data.
export function editionSituation(
	state: "upcoming" | "running" | "past" | "none",
	daysUntilStart: number | null
): EditionSituation {
	if (state === "running") return { label: "A decorrer", tone: "success" };
	if (state === "past") return { label: "Realizada", tone: "neutral" };
	if (state === "none") return { label: "Sem data", tone: "warning" };
	if (daysUntilStart === null) return { label: "Por começar", tone: "info" };
	if (daysUntilStart <= 1) return { label: "Começa amanhã", tone: "info" };
	return { label: `Começa em ${daysUntilStart} dias`, tone: "info" };
}

export type SeatsSummary = {
	// Texto da ocupação: "16 de 18 vagas", "16 inscritos".
	label: string;
	// Segunda linha: "2 livres", "Esgotado", "Sem limite de vagas".
	note: string;
	// Para a barra: null quando o programa não tem limite de vagas.
	ratio: { value: number; max: number } | null;
	tone: "success" | "warning" | "neutral" | "brand";
};

export function enrolledLabel(count: number): string {
	return count === 1 ? "1 inscrito" : `${count} inscritos`;
}

// Vagas e ocupação de um programa, em texto e em números para a barra.
export function seatsSummary(seats: number | null, enrolled: number): SeatsSummary {
	if (seats === null) {
		return { label: enrolledLabel(enrolled), note: "Sem limite de vagas", ratio: null, tone: "neutral" };
	}
	if (seats === 0) {
		return { label: enrolledLabel(enrolled), note: "Sem vagas abertas", ratio: null, tone: "neutral" };
	}
	const left = seats - enrolled;
	const note =
		left < 0
			? `${-left} acima do limite`
			: left === 0
				? "Esgotado"
				: left === 1
					? "1 vaga livre"
					: `${left} vagas livres`;
	return {
		label: `${enrolled} de ${seats} vagas`,
		note,
		ratio: { value: enrolled, max: seats },
		tone: left <= 0 ? "warning" : enrolled === 0 ? "neutral" : "success",
	};
}
