"use client";

import { useState, useTransition } from "react";
import { requestReport } from "@/app/actions/admin/reports";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, formatNumber } from "@/app/backoffice/components/ui";
import type { ReportFilters } from "@/lib/reports";

const pedidos = (total: number) => (total === 1 ? "1 pedido" : `${formatNumber(total)} pedidos`);

// Exportação dos pedidos para Excel com os filtros da lista. O ficheiro não é descarregado:
// é gerado em segundo plano e enviado para o e-mail de quem o pede.
// Só é desenhado para quem tem reports.export (a acção volta a verificar).

export function LeadExportButton({
	filters,
	applied,
	ignored,
	total,
}: {
	filters: ReportFilters;
	// O que segue no ficheiro ("Período: Últimos 30 dias", "Estado: Novo"…).
	applied: readonly string[];
	// Filtros da lista que o ficheiro não consegue aplicar.
	ignored: readonly string[];
	// Pedidos que a lista mostra com os filtros actuais.
	total: number;
}) {
	const [open, setOpen] = useState(false);
	const [pending, startTransition] = useTransition();
	const [error, setError] = useState("");
	const [sentTo, setSentTo] = useState<{ email: string; duplicate: boolean } | null>(null);

	function close() {
		if (pending) return;
		setOpen(false);
		setError("");
		setSentTo(null);
	}

	function submit() {
		setError("");
		startTransition(async () => {
			const result = await requestReport("companyRequests", filters);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setSentTo({ email: result.email, duplicate: result.duplicate });
		});
	}

	return (
		<>
			<button type="button" className="admin-btn admin-btn-outline" onClick={() => setOpen(true)}>
				<i className="ph ph-microsoft-excel-logo" aria-hidden />
				Exportar para Excel
			</button>

			{open ? (
				<AdminModal
					open
					onClose={close}
					title="Exportar os pedidos para Excel"
					description="O ficheiro é preparado em segundo plano e chega por e-mail; não é descarregado aqui."
					footer={
						sentTo ? (
							<button type="button" className="admin-btn admin-btn-primary" onClick={close}>
								Fechar
							</button>
						) : (
							<>
								<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
									Cancelar
								</button>
								<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-primary" onClick={submit} disabled={pending}>
									<i className="ph ph-paper-plane-tilt" aria-hidden />
									{pending ? "A pedir…" : "Enviar para o meu e-mail"}
								</button>
							</>
						)
					}
				>
					<div className="bo-stack-sm" aria-live="polite">
						{sentTo ? (
							<Alert tone="success" title={sentTo.duplicate ? "Este ficheiro já tinha sido pedido" : "Pedido registado"}>
								{sentTo.duplicate
									? `Já pediu este mesmo ficheiro há instantes: vai chegar a ${sentTo.email} uma só vez.`
									: `O Excel segue para ${sentTo.email} dentro de alguns minutos. Pode acompanhar o envio em Relatórios.`}
							</Alert>
						) : (
							<>
								<div>
									<p className="bo-kicker">O ficheiro leva</p>
									<ul className="bo-pedidos-export-list">
										{applied.map((line) => (
											<li key={line}>
												<i className="ph ph-check" aria-hidden />
												{line}
											</li>
										))}
									</ul>
								</div>
								{ignored.length > 0 ? (
									<Alert tone="warning" title="Filtros que não entram no ficheiro">
										{ignored.join("; ")}. O Excel pode por isso trazer pedidos que não aparecem na lista (que
										mostra {pedidos(total)}).
									</Alert>
								) : (
									<p className="bo-muted bo-text-13">São os mesmos filtros da lista, que mostra {pedidos(total)}.</p>
								)}
								{error ? <Alert tone="danger">{error}</Alert> : null}
							</>
						)}
					</div>
				</AdminModal>
			) : null}
		</>
	);
}
