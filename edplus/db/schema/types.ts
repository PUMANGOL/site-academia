export type Localized = {
	pt: string;
	en: string;
};

export type SkillLevel = "beginner" | "intermediate" | "advanced";
export type CourseModality = "in_person" | "online";
export type CourseStatus = "draft" | "published" | "archived";
// Tipo de oferta: programa executivo ou formação técnica e operacional.
export type OfferType = "executive" | "technical";
// Nível de responsabilidade a que o programa se dirige: decidir, gerir, executar.
export type AudienceLevel = "decide" | "manage" | "execute";
// Acção de captação que deu origem ao pedido.
export type LeadKind = "proposal" | "conversation" | "brochure" | "catalogue" | "interest" | "enrolment";
// Resultado comercial de um pedido, registado pelo backoffice.
export type LeadOutcome = "won" | "lost" | "unqualified";
// Tipo de registo na cronologia de um pedido (request_events.type).
export type RequestEventType = "status" | "assigned" | "note" | "outcome";
// Os perfis de acesso estão definidos em lib/roles.ts (fonte única).
export type { UserRole } from "../../lib/roles";
export type ContentStatus = "draft" | "published" | "archived";

// Documento do editor Tiptap (formato JSON do ProseMirror).
export type RichTextNode = {
	type: string;
	attrs?: Record<string, unknown>;
	content?: RichTextNode[];
	marks?: { type: string; attrs?: Record<string, unknown> }[];
	text?: string;
};

export type RichTextDoc = RichTextNode & { type: "doc" };

export type LocalizedRichText = {
	pt: RichTextDoc | null;
	en: RichTextDoc | null;
};

// Valores guardados num bloco: texto simples, texto traduzido, rich text, listas de itens...
export type BlockValue =
	| string
	| number
	| boolean
	| null
	| Localized
	| LocalizedRichText
	| Record<string, unknown>[];

export type PageBlockSettings = {
	// Esconde o bloco só num tipo de ecrã.
	hideOn?: "mobile" | "desktop";
	// Âncora para links do tipo /pagina#ancora.
	anchor?: string;
};

export type PageBlock = {
	id: string;
	type: string;
	hidden?: boolean;
	settings?: PageBlockSettings;
	data: Record<string, BlockValue>;
};
