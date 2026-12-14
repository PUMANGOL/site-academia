"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { requestReport } from "@/app/actions/admin/reports";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, DefinitionList, usePermissions } from "@/app/backoffice/components/ui";

// Exportação das inscrições para Excel. O ficheiro não se descarrega aqui: o pedido entra
// na fila e o relatório chega por e-mail a quem o pediu (mecanismo dos relatórios).
// O relatório aceita período, programa e estado; a pesquisa por texto não entra.
export default function EnrolmentsExportButton({
	filters,
	summary,
	search,
	email,
}: {
	// Filtros no formato do relatório "enrollments" (lib/reports.ts).
	filters: { from?: string; to?: string; courseId?: string; status?: string };
	// O mesmo, em texto, para a pessoa confirmar o que vai receber.
	summary: { period: string; course: string; status: string };
	// Pesquisa activa na listagem (não segue para o ficheiro).
	search: string;
	email: string;
}) {
	const { can } = usePermissions();
	const [pending, startTransition] = useTransition();
	const [open, setOpen] = useState(false);
	const [error, setError] = useState("");
	const [sent, setSent] = useState<{ email: string; duplicate: boolean } | null>(null);

	if (!can("reports.export") || !can("enrolments.view")) return null;

	function openModal() {
		setError("");
		setSent(null);
		setOpen(true);
	}

	function close() {
		if (pending) return;
		setOpen(false);
	}

	function send() {
		setError("");
		startTransition(async () => {
			const result = await requestReport("enrollments", filters);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setSent({ email: result.email, duplicate: result.duplicate });
		});
	}

	return (
		<>
			<button type="button" className="admin-btn admin-btn-outline" onClick={openModal}>
				<i className="ph ph-microsoft-excel-logo" aria-hidden />
				Exportar para Excel
			</button>

			<AdminModal
				open={open}
				onClose={close}
				title="Exportar inscrições para Excel"
				description={sent ? undefined : `O ficheiro é preparado em segundo plano e enviado para ${email}.`}
				footer={
					sent ? (
						<button type="button" className="admin-btn admin-btn-primary" onClick={close}>
							Fechar
						</button>
					) : (
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
								Cancelar
							</button>
							<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-primary" onClick={send} disabled={pending}>
								<i className="ph ph-paper-plane-tilt" aria-hidden />
								{pending ? "A pedir…" : "Pedir o relatório"}
							</button>
						</>
					)
				}
			>
				{sent ? (
					<div className="bo-stack-sm">
						<Alert tone="success" title={sent.duplicate ? "Este relatório já tinha sido pedido" : "Pedido registado"}>
							{sent.duplicate
								? `Pediu o mesmo relatório há instantes: chega a ${sent.email} num só e-mail.`
								: `O relatório segue para ${sent.email} dentro de alguns minutos.`}
						</Alert>
						{can("reports.view") ? (
							<p className="bo-muted bo-text-13">
								Pode acompanhar o envio em <Link href="/backoffice/relatorios">Relatórios</Link>, na lista dos seus pedidos.
							</p>
						) : null}
					</div>
				) : (
					<div className="bo-stack-sm">
						<DefinitionList
							items={[
								{ label: "Data de inscrição", value: summary.period },
								{ label: "Programa", value: summary.course },
								{ label: "Estado", value: summary.status },
							]}
						/>
						{search ? (
							<Alert tone="warning">
								A pesquisa por «{search}» não entra no ficheiro: a exportação segue o período, o programa e o estado.
							</Alert>
						) : null}
						<p className="bo-muted bo-text-13">
							Uma linha por inscrição, com o formando, o programa, as datas da edição, o estado, o progresso e o pagamento.
						</p>
						{error ? <Alert tone="danger">{error}</Alert> : null}
					</div>
				)}
			</AdminModal>
		</>
	);
}
