import type { AssistantFacts, FactsResult } from "./types";

// Factos publicados que o assistente usa (programas, perguntas frequentes,
// passos), guardados no navegador fora do React e lidos pelo painel com
// useSyncExternalStore.
//
// - Só servem factos que chegaram bem, com programas, há menos de 5 minutos.
// - Os que não servem (a carregar, com falha, sem programas ou antigos) pedem-se
//   de novo quando o painel abre ou reabre e antes de uma resposta que dependa
//   deles, com pelo menos 15 segundos entre tentativas (o servidor limita os
//   pedidos por IP).
// - Uma resposta sem programas nunca se guarda como boa: é quase sempre uma
//   falha passageira da base de dados.

export const FACTS_TTL = 5 * 60_000;
export const FACTS_RETRY = 15_000;

export type FactsSnapshot = {
	// Factos que chegaram bem e com programas; null = ainda não chegaram, falharam ou vieram vazios.
	data: AssistantFacts | null;
	error: "rate_limited" | "failed" | null;
	// Há uma leitura em curso (ou ainda não houve nenhuma).
	loading: boolean;
	// Quando chegou a última resposta (0 = nunca).
	at: number;
};

export type FactsStore = ReturnType<typeof createFactsStore>;

export function createFactsStore(fetcher: () => Promise<FactsResult>, clock: () => number = Date.now) {
	let snapshot: FactsSnapshot = { data: null, error: null, loading: true, at: 0 };
	let tried = Number.NEGATIVE_INFINITY;
	let pending: Promise<FactsSnapshot> | null = null;
	const listeners = new Set<() => void>();

	const set = (next: FactsSnapshot) => {
		snapshot = next;
		for (const listener of listeners) listener();
	};
	const usable = (now: number) => Boolean(snapshot.data?.programmes.length) && now - snapshot.at < FACTS_TTL;

	return {
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		get: () => snapshot,
		// Uma resposta deve esperar: há uma leitura em curso, ou os factos não
		// servem e já se pode tentar de novo.
		worthWaiting() {
			if (pending) return true;
			const now = clock();
			return !usable(now) && now - tried >= FACTS_RETRY;
		},
		// Os factos para responder: os que há, se servem (ou se a última tentativa
		// foi há menos de 15 segundos); senão, uma leitura nova. Nunca rejeita.
		refresh(): Promise<FactsSnapshot> {
			if (pending) return pending;
			const now = clock();
			if (usable(now) || now - tried < FACTS_RETRY) return Promise.resolve(snapshot);
			tried = now;
			if (!snapshot.loading) set({ ...snapshot, loading: true });
			pending = new Promise<FactsResult>((resolve) => resolve(fetcher()))
				.catch((): FactsResult => ({ ok: false, code: "failed" }))
				.then((result) => {
					pending = null;
					const at = clock();
					if (result.ok && result.facts.programmes.length) set({ data: result.facts, error: null, loading: false, at });
					else set({ data: null, error: result.ok ? "failed" : result.code, loading: false, at });
					return snapshot;
				});
			return pending;
		},
	};
}
