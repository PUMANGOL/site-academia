import type { LeadKind } from "@/db/schema/types";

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

// Número de formandos pedido na proposta (valor guardado -> intervalo).
export const leadHeadcounts = [
	{ value: "10", label: "1 a 10" },
	{ value: "30", label: "11 a 30" },
	{ value: "31", label: "Mais de 30" },
] as const;
