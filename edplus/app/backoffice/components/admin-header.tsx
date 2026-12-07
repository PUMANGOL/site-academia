import AdminBreadcrumbs from "@/app/backoffice/components/ui/top-breadcrumbs";
import AdminUserMenu from "@/app/backoffice/components/admin-user-menu";
import { SidebarMenuToggle } from "@/app/components/sidebar-shell";
import ThemeSwitcher from "@/app/components/theme-switcher";

type AdminHeaderProps = {
	userName: string;
	userEmail: string;
	// Rótulo do perfil ("Administrador").
	roleLabel?: string;
};

// Barra de topo: botão do menu, onde estamos, tema e conta.
export default function AdminHeader({ userName, userEmail, roleLabel }: AdminHeaderProps) {
	return (
		<header className="admin-header">
			<SidebarMenuToggle />
			<AdminBreadcrumbs />
			<div className="admin-header-actions">
				<ThemeSwitcher />
				<AdminUserMenu userName={userName} userEmail={userEmail} roleLabel={roleLabel} />
			</div>
		</header>
	);
}
