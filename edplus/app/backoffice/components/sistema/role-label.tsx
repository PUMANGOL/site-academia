import { ROLE_LABELS } from "@/lib/permissions";
import type { UserRole } from "@/lib/roles";
import { ROLE_ICONS } from "./labels";

// Nome do perfil com o ícone respectivo (o texto vai sempre: o ícone é decorativo).
export function RoleLabel({ role, label, className }: { role: UserRole; label?: string; className?: string }) {
	return (
		<span className={className ? `bo-sistema-role ${className}` : "bo-sistema-role"} data-role={role}>
			<i className={`ph ${ROLE_ICONS[role]}`} aria-hidden />
			{label ?? ROLE_LABELS[role]}
		</span>
	);
}
