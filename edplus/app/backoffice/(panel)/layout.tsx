import { cookies } from "next/headers";
import AdminHeader from "@/app/backoffice/components/admin-header";
import AdminSidebar from "@/app/backoffice/components/admin-sidebar";
import { NavigationProgress } from "@/app/backoffice/components/ui/navigation-progress";
import { SIDEBAR_COOKIE } from "@/app/backoffice/components/ui/nav";
import { PermissionsProvider } from "@/app/backoffice/components/ui/permissions";
import {
	SidebarBackdrop,
	SidebarShellProvider,
} from "@/app/components/sidebar-shell";
import { getLeadBadgeCounts } from "@/db/queries/backoffice/leads";
import { requireBackoffice } from "@/lib/admin-auth";
import { ROLE_LABELS, can } from "@/lib/permissions";

export const metadata = {
	title: {
		template: "%s — Backoffice Academia Pumangol",
		default: "Backoffice Academia Pumangol",
	},
};

// Pedidos novos, para o contador do menu (camada de consultas).
async function countNewRequests(): Promise<number> {
	try {
		return (await getLeadBadgeCounts()).new;
	} catch {
		// O contador é um extra: sem ele o menu continua a funcionar.
		return 0;
	}
}

export default async function BackofficePanelLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	// O layout só exige acesso ao backoffice; cada página pede a sua permissão.
	const session = await requireBackoffice();
	const role = session.user.role;
	const [cookieStore, newRequests] = await Promise.all([
		cookies(),
		can(role, "leads.view") ? countNewRequests() : Promise.resolve(0),
	]);
	const collapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed";

	return (
		<div className="admin-shell admin-layout has-collapse">
			<a className="bo-skip-link" href="#conteudo">
				Saltar para o conteúdo
			</a>
			<NavigationProgress />
			<PermissionsProvider role={role}>
				<SidebarShellProvider initialCollapsed={collapsed}>
					<AdminSidebar userName={session.user.name} badges={{ newRequests }} />
					<SidebarBackdrop />
					<div className="admin-main">
						<AdminHeader
							userName={session.user.name}
							userEmail={session.user.email}
							roleLabel={ROLE_LABELS[role]}
						/>
						<main id="conteudo" className="admin-content" tabIndex={-1}>
							<div className="admin-content-inner">{children}</div>
						</main>
					</div>
				</SidebarShellProvider>
				<div id="admin-portal-root" />
			</PermissionsProvider>
		</div>
	);
}
