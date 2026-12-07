import Link from "next/link";
import { Alert, Section } from "@/app/backoffice/components/ui";

// Ligação de uma secção do painel ao módulo que ela resume.
export function SectionLink({ href, children }: { href: string; children: string }) {
	return (
		<Link href={href} className="admin-btn admin-btn-outline admin-btn-sm">
			{children}
			<i className="ph ph-arrow-right" aria-hidden />
		</Link>
	);
}

// "Ver todos" no cabeçalho de um painel. `label` completa o texto para leitores de ecrã.
export function PanelLink({ href, children, label }: { href: string; children: string; label?: string }) {
	return (
		<Link href={href} className="admin-btn admin-btn-ghost admin-btn-sm" aria-label={label}>
			{children}
		</Link>
	);
}

// Uma secção cujos dados não chegaram: o resto do painel continua a servir.
export function SectionUnavailable({ id, title }: { id: string; title: string }) {
	return (
		<Section id={id} title={title} className="bo-painel-section">
			<Alert tone="danger" title="Não foi possível carregar esta secção.">
				Actualize a página dentro de momentos. Se o problema continuar, avise o administrador do sistema.
			</Alert>
		</Section>
	);
}
