// Regras dos campos dos pedidos que um formulário diferente do diálogo de pedidos
// (o assistente virtual) precisa de conhecer para validar antes de enviar.
// A fonte de verdade é o esquema do servidor em app/actions/leads.ts: estes
// valores repetem-no e têm de mudar com ele.

export const LEAD_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const LEAD_PHONE = /^[+\d\s().-]{6,40}$/;

export const LEAD_MAX = {
	contactName: 180,
	email: 320,
	phone: 40,
	whatsapp: 40,
	companyName: 180,
	jobTitle: 120,
	profile: 80,
	period: 40,
	payer: 60,
	participants: 4,
	need: 2000,
	subject: 2000,
	programme: 300,
	origin: 200,
} as const;

// Mínimo de caracteres dos campos obrigatórios de texto.
export const LEAD_MIN_TEXT = 2;

// Valores aceites para o número de formandos (até 10, até 30, mais de 30).
export const LEAD_PARTICIPANTS = ["10", "30", "31"] as const;

// Prefixos que o backoffice lê no texto de um pedido: um resumo enviado em
// "subject" não pode começar por nenhum deles.
export const LEAD_RESERVED_PREFIXES = [
	"Contacto em nome de:",
	"Melhor período para o contacto:",
	"Quem paga a formação:",
	"Formandos:",
	"WhatsApp:",
] as const;
