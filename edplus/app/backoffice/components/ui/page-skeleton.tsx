import { RouteBusy } from "./navigation-progress";

// Página provisória (loading.tsx) enquanto o servidor prepara um ecrã: a forma do que vem a
// seguir, com as mesmas grelhas e cartões do kit, para a página não saltar quando os dados chegam.
//   lista    cabeçalho, KPIs e tabela (painel, listas, relatórios)
//   detalhe  cabeçalho e duas colunas (um pedido, um programa, o editor de uma notícia)

type Variant = "lista" | "detalhe";

function Bar({ kind }: { kind: "title" | "text" | "label" | "value" | "hint" | "toolbar" | "cell" | "line" }) {
	return <span className={`bo-skeleton is-${kind}`} />;
}

function Lines({ count }: { count: number }) {
	return (
		<div className="bo-skeleton-lines">
			{Array.from({ length: count }, (_, index) => (
				<Bar key={index} kind="line" />
			))}
		</div>
	);
}

export function PageSkeleton({ variant = "lista" }: { variant?: Variant }) {
	return (
		<div className="bo-skeleton-page">
			<RouteBusy />
			<p className="sr-only" role="status">
				A carregar a página…
			</p>
			<div className="bo-skeleton-content" aria-hidden="true">
				<div className="bo-skeleton-header">
					<Bar kind="title" />
					<Bar kind="text" />
				</div>

				{variant === "lista" ? (
					<>
						<div className="bo-kpi-grid" data-cols="4">
							{Array.from({ length: 4 }, (_, index) => (
								<div key={index} className="bo-skeleton-card">
									<Bar kind="label" />
									<Bar kind="value" />
									<Bar kind="hint" />
								</div>
							))}
						</div>
						<div className="bo-skeleton-card is-table">
							<Bar kind="toolbar" />
							{Array.from({ length: 6 }, (_, row) => (
								<div key={row} className="bo-skeleton-row">
									<Bar kind="cell" />
									<Bar kind="cell" />
									<Bar kind="cell" />
									<Bar kind="cell" />
								</div>
							))}
						</div>
					</>
				) : (
					<div className="bo-skeleton-columns">
						<div className="bo-skeleton-card">
							<Bar kind="label" />
							<Lines count={6} />
						</div>
						<div className="bo-skeleton-card">
							<Bar kind="label" />
							<Lines count={4} />
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
