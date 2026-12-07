import Link from "next/link";

export const metadata = {
	title: "Pedido não encontrado",
};

// Mostrado quando o endereço traz um identificador que não corresponde a nenhum pedido.
export default function LeadNotFound() {
	return (
		<div className="bo-notice-page">
			<div className="bo-notice">
				<span className="bo-notice-icon" aria-hidden>
					<i className="ph ph-magnifying-glass" />
				</span>
				<h1 className="bo-notice-title">Pedido não encontrado</h1>
				<p className="bo-notice-text">
					Não existe nenhum pedido com este endereço. Pode ter sido apagado ou a ligação estar incompleta.
				</p>
				<div className="bo-notice-actions">
					<Link href="/backoffice/pedidos" className="admin-btn admin-btn-primary">
						<i className="ph ph-arrow-left" aria-hidden />
						Ver todos os pedidos
					</Link>
				</div>
			</div>
		</div>
	);
}
