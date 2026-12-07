import Link from "next/link";
import { firstAllowedHref, visibleNav } from "@/app/backoffice/components/ui/nav";
import { requireBackoffice } from "@/lib/admin-auth";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/permissions";

export const metadata = {
	title: "Sem acesso",
};

export const dynamic = "force-dynamic";

export default async function BackofficeNoAccessPage() {
	// Só exige acesso ao backoffice: com requirePermission um perfil sem a permissão
	// voltava para aqui em ciclo.
	const session = await requireBackoffice();
	const role = session.user.role;
	const pages = visibleNav(role).flatMap((group) => group.items);
	const home = firstAllowedHref(role);
	const homeLabel = pages.find((page) => page.href === home)?.label ?? "O meu perfil";

	return (
		<div className="bo-notice-page">
			<div className="bo-notice">
				<span className="bo-notice-icon" aria-hidden>
					<i className="ph ph-lock-key" />
				</span>
				<h1 className="bo-notice-title">Sem acesso a esta página</h1>
				<p className="bo-notice-text">
					O seu perfil, <strong>{ROLE_LABELS[role]}</strong>, não inclui esta área do backoffice. Se precisa dela
					para o seu trabalho, peça a um administrador que reveja o perfil da sua conta.
				</p>

				<div className="bo-notice-box">
					<p className="bo-kicker">O que o seu perfil faz</p>
					<p className="bo-text-14" style={{ marginTop: "0.375rem" }}>
						{ROLE_DESCRIPTIONS[role]}
					</p>
					{pages.length > 0 ? (
						<ul aria-label="Páginas que pode abrir">
							{pages.map((page) => (
								<li key={page.href}>
									<Link href={page.href} className="bo-chip">
										<i className={`ph ${page.icon}`} aria-hidden />
										{page.label}
									</Link>
								</li>
							))}
						</ul>
					) : null}
				</div>

				<div className="bo-notice-actions">
					<Link href={home} className="admin-btn admin-btn-primary">
						Ir para {homeLabel}
					</Link>
					<Link href="/backoffice/perfil" className="admin-btn admin-btn-outline">
						O meu perfil
					</Link>
				</div>
			</div>
		</div>
	);
}
