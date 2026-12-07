import { PERMISSION_GROUPS, permissionLabels, permissionsOf, type Permission } from "@/lib/permissions";
import type { UserRole } from "@/lib/roles";

export const isOwnPermission = (permission: Permission) => permission.endsWith(".own");

// O que um perfil pode fazer, por área (sai de lib/permissions.ts, nunca é reescrito à mão).
// `ownNote` explica o âmbito "só os seus" por baixo de cada permissão desse tipo.
export function PermissionList({
	role,
	ownNote,
	headingLevel = 4,
	showMissing = true,
}: {
	role: UserRole;
	ownNote?: string;
	headingLevel?: 3 | 4;
	showMissing?: boolean;
}) {
	const granted = new Set(permissionsOf(role));
	const groups = PERMISSION_GROUPS.map((group) => ({
		...group,
		permissions: group.permissions.filter((permission) => granted.has(permission)),
	}));
	const allowed = groups.filter((group) => group.permissions.length > 0);
	const missing = groups.filter((group) => group.permissions.length === 0);
	const Heading = headingLevel === 3 ? "h3" : "h4";

	return (
		<>
			<div className="bo-sistema-can">
				{allowed.map((group) => (
					<div key={group.key}>
						<Heading className="bo-sistema-can-title">{group.label}</Heading>
						<ul className="bo-sistema-can-list">
							{group.permissions.map((permission) => (
								<li key={permission}>
									<i
										className={`ph ${isOwnPermission(permission) ? "ph-user-focus" : "ph-check-circle"}`}
										aria-hidden
									/>
									<span>
										{permissionLabels[permission]}
										{isOwnPermission(permission) && ownNote ? (
											<span className="bo-cell-sub">{ownNote}</span>
										) : null}
									</span>
								</li>
							))}
						</ul>
					</div>
				))}
			</div>
			{showMissing && missing.length > 0 ? (
				<p className="bo-sistema-cannot">
					<i className="ph ph-prohibit" aria-hidden />
					<span>Sem acesso a: {missing.map((group) => group.label).join(", ")}.</span>
				</p>
			) : null}
		</>
	);
}
