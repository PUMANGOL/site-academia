// Medição de uso, sem dependências: cada evento vai para window.dataLayer só se
// o site tiver uma ferramenta de medição instalada (Google Tag Manager ou
// semelhante). Sem ela, não faz nada. Nunca enviar nomes, e-mails, telefones nem
// texto escrito pelo visitante.
type TrackData = Record<string, string | number | boolean | null | undefined>;

export type TrackEvent =
	| "jornada_escolhida"
	| "jornada_passo"
	| "jornada_fechada"
	| "area_aberta"
	| "passo_aberto"
	| "galeria_ampliada"
	| "assistente_aberto"
	| "assistente_intencao"
	| "assistente_sem_resposta"
	| "assistente_pedido_enviado";

export function track(event: TrackEvent, data: TrackData = {}) {
	if (typeof window === "undefined") return;
	const layer = (window as unknown as { dataLayer?: unknown[] }).dataLayer;
	if (!Array.isArray(layer)) return;
	try {
		layer.push({ event, ...data });
	} catch {
		// A medição nunca pode partir o site.
	}
}
