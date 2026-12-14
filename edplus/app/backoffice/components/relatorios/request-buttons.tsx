"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { requestReport } from "@/app/actions/admin/reports";
import type { ReportFilters, ReportType } from "@/lib/reports";

// Volta a ler a lista dos pedidos de relatório (o estado muda quando o worker envia).
export function RefreshRequestsButton() {
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [done, setDone] = useState(false);

	return (
		<>
			<button
				aria-busy={pending || undefined}
				type="button"
				className="admin-btn admin-btn-outline admin-btn-sm"
				disabled={pending}
				onClick={() => {
					setDone(false);
					startTransition(() => {
						router.refresh();
						setDone(true);
					});
				}}
			>
				<i className="ph ph-arrows-clockwise" aria-hidden />
				{pending ? "A actualizar…" : "Actualizar"}
			</button>
			<span className="sr-only" role="status">
				{done && !pending ? "Lista actualizada." : ""}
			</span>
		</>
	);
}

// Pede outra vez um relatório que não chegou a ser enviado, com os mesmos filtros.
export function RequestAgainButton({
	report,
	filters,
	label,
}: {
	report: ReportType;
	filters: ReportFilters;
	// Nome do relatório, para o leitor de ecrã saber qual se pede.
	label: string;
}) {
	const router = useRouter();
	const [pending, startTransition] = useTransition();
	const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

	return (
		<div className="bo-relatorios-again">
			<button
				aria-busy={pending || undefined}
				type="button"
				className="admin-btn admin-btn-outline admin-btn-sm"
				disabled={pending}
				aria-label={`Pedir de novo o relatório ${label}`}
				onClick={() => {
					setMessage(null);
					startTransition(async () => {
						const result = await requestReport(report, filters);
						if (!result.ok) {
							setMessage({ ok: false, text: result.error });
							return;
						}
						setMessage({
							ok: true,
							text: result.duplicate ? "Já estava pedido há instantes." : `Pedido outra vez para ${result.email}.`,
						});
						router.refresh();
					});
				}}
			>
				<i className="ph ph-arrow-counter-clockwise" aria-hidden />
				{pending ? "A pedir…" : "Pedir de novo"}
			</button>
			<span className={message && !message.ok ? "bo-relatorios-again-error" : "bo-muted"} role="status">
				{message?.text ?? ""}
			</span>
		</div>
	);
}
