// Peças pequenas partilhadas pela lista, pelo quadro e pela página do pedido.
// Sem "use client" e sem dependências de servidor: servem aos dois lados.

import { StatusBadge, type StatusTone } from "@/app/backoffice/components/ui/status-badge";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import type { LeadOutcome } from "@/db/schema/types";
import {
	FIRST_RESPONSE_SLA_BUSINESS_HOURS,
	FIRST_RESPONSE_SLA_LABEL,
	businessHoursBetween,
	formatBusinessDuration,
	withinFirstResponseSla,
} from "@/lib/backoffice-period";
import { leadOutcomeLabels } from "@/lib/leads";

export const leadStatusLabels: Record<CompanyRequestStatus, string> = {
	new: "Novo",
	in_progress: "Em tratamento",
	closed: "Fechado",
};

const statusTones: Record<CompanyRequestStatus, StatusTone> = {
	new: "info",
	in_progress: "warning",
	closed: "neutral",
};

const outcomeMeta: Record<LeadOutcome, { tone: StatusTone; icon: string }> = {
	won: { tone: "success", icon: "ph-trophy" },
	lost: { tone: "danger", icon: "ph-x-circle" },
	unqualified: { tone: "neutral", icon: "ph-prohibit" },
};

export function LeadStatusBadge({ status }: { status: CompanyRequestStatus }) {
	return (
		<StatusBadge tone={statusTones[status]} dot>
			{leadStatusLabels[status]}
		</StatusBadge>
	);
}

export function LeadOutcomeBadge({ outcome }: { outcome: LeadOutcome }) {
	const meta = outcomeMeta[outcome];
	return (
		<StatusBadge tone={meta.tone} icon={meta.icon} outline>
			{leadOutcomeLabels[outcome]}
		</StatusBadge>
	);
}

// Primeira resposta de um pedido face ao objectivo (48 horas úteis = 18 horas de atendimento).
export type ResponseState =
	| { kind: "answered"; hours: number; within: boolean; text: string }
	| { kind: "waiting"; hours: number; overdue: boolean; remaining: number; text: string };

export function responseState(
	lead: { createdAt: string; firstResponseAt: string | null },
	now: Date = new Date()
): ResponseState {
	if (lead.firstResponseAt) {
		const hours = businessHoursBetween(lead.createdAt, lead.firstResponseAt);
		return {
			kind: "answered",
			hours,
			within: withinFirstResponseSla(lead.createdAt, lead.firstResponseAt),
			text: formatBusinessDuration(hours),
		};
	}
	const hours = businessHoursBetween(lead.createdAt, now);
	return {
		kind: "waiting",
		hours,
		overdue: hours > FIRST_RESPONSE_SLA_BUSINESS_HOURS,
		remaining: Math.max(0, FIRST_RESPONSE_SLA_BUSINESS_HOURS - hours),
		text: formatBusinessDuration(hours),
	};
}

// Etiqueta curta para a lista e para o quadro.
export function ResponseBadge({ state }: { state: ResponseState }) {
	if (state.kind === "answered") {
		return state.within ? null : (
			<StatusBadge tone="warning" icon="ph-clock-countdown" outline title={`Objectivo: ${FIRST_RESPONSE_SLA_LABEL}`}>
				Fora do prazo
			</StatusBadge>
		);
	}
	return state.overdue ? (
		<StatusBadge tone="danger" icon="ph-warning" outline title={`Objectivo: ${FIRST_RESPONSE_SLA_LABEL}`}>
			Prazo ultrapassado
		</StatusBadge>
	) : null;
}

// Telefone só com algarismos, para as ligações tel: e wa.me. Os números nacionais
// (9 algarismos começados por 9 ou 2) ganham o indicativo de Angola.
export function phoneDigits(phone: string | null | undefined): { tel: string; whatsapp: string } | null {
	if (!phone) return null;
	const trimmed = phone.trim();
	let digits = trimmed.replace(/\D/g, "");
	if (digits.length < 7) return null;
	if (trimmed.startsWith("+")) {
		// Já vem com indicativo.
	} else if (digits.startsWith("00")) {
		digits = digits.slice(2);
	} else if (digits.length === 9 && /^[92]/.test(digits)) {
		digits = `244${digits}`;
	} else if (!digits.startsWith("244")) {
		// Formato desconhecido: liga-se tal como está e não se arrisca um número de WhatsApp errado.
		return { tel: digits, whatsapp: "" };
	}
	return { tel: `+${digits}`, whatsapp: digits };
}
