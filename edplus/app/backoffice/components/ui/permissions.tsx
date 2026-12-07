"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
	ROLE_LABELS,
	can as roleCan,
	canAny as roleCanAny,
	permissionsOf,
	toUserRole,
	type Permission,
} from "@/lib/permissions";
import type { UserRole } from "@/lib/roles";

// O perfil de quem está no backoffice, disponível nos componentes de cliente.
// Serve para esconder o que o perfil não pode usar; quem decide é sempre o servidor
// (requirePermission nas páginas, assertPermission nas acções).

export type PermissionsValue = {
	role: UserRole;
	roleLabel: string;
	permissions: readonly Permission[];
	can: (permission: Permission) => boolean;
	canAny: (permissions: readonly Permission[]) => boolean;
};

const PermissionsContext = createContext<PermissionsValue | null>(null);

function buildValue(input: UserRole | string | null | undefined): PermissionsValue {
	const role = toUserRole(input);
	return {
		role,
		roleLabel: ROLE_LABELS[role],
		permissions: permissionsOf(role),
		can: (permission) => roleCan(role, permission),
		canAny: (permissions) => roleCanAny(role, permissions),
	};
}

export function PermissionsProvider({ role, children }: { role: UserRole | string; children: ReactNode }) {
	const value = useMemo(() => buildValue(role), [role]);
	return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

// Fora do painel (sem provider) devolve um perfil sem permissões, em vez de rebentar.
const NO_ACCESS = buildValue("student");

export function usePermissions(): PermissionsValue {
	return useContext(PermissionsContext) ?? NO_ACCESS;
}

// Mostra os filhos quando o perfil tem a permissão (ou pelo menos uma de `anyOf`).
export function Can({
	permission,
	anyOf,
	fallback = null,
	children,
}: {
	permission?: Permission;
	anyOf?: readonly Permission[];
	fallback?: ReactNode;
	children: ReactNode;
}) {
	const { can, canAny } = usePermissions();
	const allowed = (permission ? can(permission) : true) && (anyOf ? canAny(anyOf) : true);
	return <>{allowed ? children : fallback}</>;
}
