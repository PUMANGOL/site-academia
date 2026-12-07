import type { LeadKind, LeadOutcome } from "@/db/schema/types";

// As seis acções de captação do site. Cada pedido guarda a acção que lhe deu
// origem, o programa ou tema e a página de onde partiu.
export const LEAD_KINDS: LeadKind[] = [
	"proposal",
	"conversation",
	"brochure",
	"catalogue",
	"interest",
	"enrolment",
];

export function isLeadKind(value: unknown): value is LeadKind {
	return LEAD_KINDS.includes(value as LeadKind);
}

// Nome da acção, como aparece no backoffice e nos emails internos.
export const leadKindLabels: Record<LeadKind, string> = {
	proposal: "Pedido de proposta",
	conversation: "Conversa com um consultor",
	brochure: "Brochura",
	catalogue: "Catálogo 2026",
	interest: "Aviso da próxima edição",
	enrolment: "Pedido de inscrição",
};

// Classificação comercial de cada acção.
export const leadKindClass: Record<LeadKind, string> = {
	proposal: "Oportunidade comercial",
	conversation: "Lead qualificada",
	brochure: "Interesse",
	catalogue: "Interesse geral",
	interest: "Lista de espera",
	enrolment: "Inscrição por confirmar",
};

// Resultado comercial de um pedido, registado pelo backoffice ao tratá-lo.
export const LEAD_OUTCOMES: LeadOutcome[] = ["won", "lost", "unqualified"];

export function isLeadOutcome(value: unknown): value is LeadOutcome {
	return LEAD_OUTCOMES.includes(value as LeadOutcome);
}

export const leadOutcomeLabels: Record<LeadOutcome, string> = {
	won: "Ganho",
	lost: "Perdido",
	unqualified: "Não qualificado",
};

// Número de formandos pedido na proposta (valor guardado -> intervalo).
export const leadHeadcounts = [
	{ value: "10", label: "1 a 10" },
	{ value: "30", label: "11 a 30" },
	{ value: "31", label: "Mais de 30" },
] as const;

// Linha da mensagem com o intervalo de formandos escolhido no pedido de proposta.
export const leadHeadcountLine = (label: string) => `Formandos: ${label}`;

// O pedido de proposta guarda em `participants` o limite do intervalo (10, 30 ou 31)
// e o intervalo numa linha da mensagem. Devolve o intervalo, ou null quando o número
// é exacto (pedidos do formulário de empresas) e pode ser somado.
export function leadHeadcountRange(request: { participants: number | null; message: string | null }) {
	const range = leadHeadcounts.find((item) => Number(item.value) === request.participants);
	if (!range || !request.message) return null;
	return request.message.split("\n").includes(leadHeadcountLine(range.label)) ? range.label : null;
}

// Participantes para mostrar: o intervalo escolhido, o número exacto ou null.
export function formatLeadParticipants(request: { participants: number | null; message: string | null }) {
	if (request.participants === null) return null;
	return leadHeadcountRange(request) ?? String(request.participants);
}

// Empresa guardada quando o formulário não a pede (conversa, catálogo, aviso de
// edição, inscrição). O perfil escolhido na conversa fica só na mensagem.
export const LEAD_NO_COMPANY = "Não indicada";

// Nome da empresa para mostrar, ou null quando o pedido não a indicou
// ("Particular" é o valor guardado pelos primeiros pedidos do site).
export function leadCompany(name: string | null | undefined) {
	return !name || name === LEAD_NO_COMPANY || name === "Particular" ? null : name;
}
