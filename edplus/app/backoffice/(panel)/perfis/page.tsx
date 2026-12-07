import Link from "next/link";
import { ROLE_ICONS, USERS_PATH, plural } from "@/app/backoffice/components/sistema/labels";
import { PermissionList, isOwnPermission } from "@/app/backoffice/components/sistema/permission-list";
import { Alert, Avatar, PageHeader, Panel, Section, buildHref, formatNumber } from "@/app/backoffice/components/ui";
import { getUsersPerRole, type RoleUsersRow } from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";
import {
	BACKOFFICE_ROLES,
	PERMISSIONS,
	PERMISSION_GROUPS,
	ROLE_DESCRIPTIONS,
	ROLE_LABELS,
	ROLE_PERMISSIONS,
	can,
	permissionLabels,
} from "@/lib/permissions";
import type { UserRole } from "@/lib/roles";

export const metadata = {
	title: "Perfis e permissões",
};

export const dynamic = "force-dynamic";

// Lista de contas de um perfil (os estudantes têm o seu separador).
const roleUsersHref = (role: UserRole) =>
	buildHref(USERS_PATH, null, role === "student" ? { acesso: "estudantes" } : { acesso: "equipa", perfil: role });

export default async function RolesPage() {
	const session = await requirePermission("users.view");
	const canManage = can(session.user.role, "users.manage");
	const perRole = await getUsersPerRole(5);
	const byRole = new Map<UserRole, RoleUsersRow>(perRole.map((row) => [row.role, row]));
	const student = byRole.get("student");
	// A matriz e os cartões saem de lib/permissions.ts: nada aqui é escrito à mão.
	const roles = BACKOFFICE_ROLES;

	return (
		<div className="bo-sistema">
			<PageHeader
				title="Perfis e permissões"
				description="O que cada perfil de acesso pode ver e fazer no backoffice, e quantas contas o têm."
				breadcrumbs={[{ label: "Sistema" }, { label: "Perfis e permissões" }]}
				actions={
					<Link href={USERS_PATH} className="admin-btn admin-btn-outline">
						<i className="ph ph-users" aria-hidden />
						Utilizadores
					</Link>
				}
			/>

			<div className="bo-stack">
				<Alert tone="neutral" icon="ph-info">
					Os perfis e as respectivas permissões estão definidos na aplicação e não se alteram aqui.{" "}
					{canManage
						? "Para mudar o perfil de uma pessoa, abra Utilizadores e use «Mudar perfil» na linha da conta."
						: "O perfil de cada pessoa é mudado por um administrador, em Utilizadores."}
				</Alert>

				<Section
					title="Perfis"
					description="Seis perfis entram no backoffice; o perfil Estudante só usa a área do aluno no site."
				>
					<div className="bo-grid-3">
						{roles.map((role) => {
							const row = byRole.get(role);
							const total = row?.total ?? 0;
							const permissions = ROLE_PERMISSIONS[role].length;
							return (
								<Panel
									key={role}
									headingLevel={3}
									className="bo-sistema-role-card"
									title={
										<span className="bo-sistema-role-title">
											<i className={`ph ${ROLE_ICONS[role]}`} aria-hidden />
											{ROLE_LABELS[role]}
										</span>
									}
									footer={
										<Link href={roleUsersHref(role)} className="admin-btn admin-btn-ghost admin-btn-sm">
											<span>Ver as contas</span>
											<span className="sr-only"> com o perfil {ROLE_LABELS[role]}</span>
										</Link>
									}
								>
									<p className="bo-sistema-role-card-text">{ROLE_DESCRIPTIONS[role]}</p>
									<p className="bo-sistema-role-count">
										<strong>{formatNumber(total)}</strong> {total === 1 ? "conta" : "contas"}
										{row && row.banned > 0 ? (
											<span className="bo-muted"> · {plural(row.banned, "bloqueada", "bloqueadas")}</span>
										) : null}
									</p>
									{row && row.users.length > 0 ? (
										<div className="bo-sistema-people">
											<div className="bo-avatar-stack" aria-hidden>
												{row.users.slice(0, 4).map((person) => (
													<Avatar key={person.id} name={person.name} size="sm" />
												))}
											</div>
											<span className="bo-sistema-people-names">
												{row.users.slice(0, 3).map((person) => person.name).join(", ")}
												{total > 3 ? ` e ${plural(total - 3, "outra", "outras")}` : ""}
											</span>
										</div>
									) : (
										<p className="bo-muted bo-text-13 mb-0">Ainda nenhuma conta tem este perfil.</p>
									)}
									<details className="bo-sistema-role-perms">
										<summary>
											<i className="ph ph-caret-right" aria-hidden />
											Ver as {plural(permissions, "permissão", "permissões")}
										</summary>
										<PermissionList
											role={role}
											ownNote={role === "instructor" ? "Só os programas da ficha de formador ligada à conta." : undefined}
										/>
									</details>
								</Panel>
							);
						})}
					</div>
					<div className="bo-sistema-student">
						<span className="bo-sistema-student-icon" aria-hidden>
							<i className={`ph ${ROLE_ICONS.student}`} />
						</span>
						<div className="bo-sistema-student-text">
							<h3 className="bo-sistema-student-title">{ROLE_LABELS.student}</h3>
							<p className="mb-0">
								{ROLE_DESCRIPTIONS.student} {plural(student?.total ?? 0, "conta", "contas")}
								{student && student.banned > 0 ? ` (${plural(student.banned, "bloqueada", "bloqueadas")})` : ""}.
							</p>
						</div>
						<Link href={roleUsersHref("student")} className="admin-btn admin-btn-outline">
							Ver os estudantes
						</Link>
					</div>
				</Section>

				<Section
					title="Matriz de permissões"
					description={`As ${PERMISSIONS.length} permissões do backoffice, por área, e os perfis que as têm.`}
				>
					<p className="bo-sistema-matrix-hint">
						<i className="ph ph-arrows-left-right" aria-hidden />
						<span>Deslize a tabela para o lado para ver os outros perfis, ou abra «Ver as permissões» em cada perfil, acima.</span>
					</p>
					<Panel flush>
						<div className="bo-table-scroll">
							<table className="admin-table bo-table bo-sistema-matrix">
								<caption className="sr-only">Permissões de cada perfil de acesso, agrupadas por área</caption>
								<thead>
									<tr>
										<th scope="col">Permissão</th>
										{roles.map((role) => (
											<th key={role} scope="col" className="bo-cell-center">
												<span className="bo-sistema-matrix-role">
													<i className={`ph ${ROLE_ICONS[role]}`} aria-hidden />
													{ROLE_LABELS[role]}
												</span>
											</th>
										))}
									</tr>
								</thead>
								{PERMISSION_GROUPS.map((group) => (
									<tbody key={group.key}>
										<tr className="bo-sistema-matrix-group">
											<th scope="rowgroup" colSpan={roles.length + 1}>
												{group.label}
											</th>
										</tr>
										{group.permissions.map((permission) => (
											<tr key={permission}>
												<th scope="row">
													{permissionLabels[permission]}
												</th>
												{roles.map((role) => {
													const granted = ROLE_PERMISSIONS[role].includes(permission);
													return (
														<td key={role} className={`bo-cell-center${granted ? " is-granted" : ""}`}>
															{granted ? (
																<span className="bo-sistema-yes">
																	<i
																		className={`ph ${isOwnPermission(permission) ? "ph-user-focus" : "ph-check-circle"}`}
																		aria-hidden
																	/>
																	{isOwnPermission(permission) ? (
																		<span className="bo-sistema-yes-text">só os seus</span>
																	) : (
																		<span className="sr-only">Sim</span>
																	)}
																</span>
															) : (
																<span className="bo-sistema-no">
																	<span aria-hidden>—</span>
																	<span className="sr-only">Não</span>
																</span>
															)}
														</td>
													);
												})}
											</tr>
										))}
									</tbody>
								))}
								<tfoot>
									<tr>
										<th scope="row">Contas com este perfil</th>
										{roles.map((role) => (
											<td key={role} className="bo-cell-center">
												<Link
													href={roleUsersHref(role)}
													className="bo-sistema-matrix-count"
													aria-label={`${plural(byRole.get(role)?.total ?? 0, "conta", "contas")} com o perfil ${ROLE_LABELS[role]}`}
												>
													{formatNumber(byRole.get(role)?.total ?? 0)}
												</Link>
											</td>
										))}
									</tr>
								</tfoot>
							</table>
						</div>
					</Panel>
					<div className="bo-sistema-own">
						<Alert tone="info" icon="ph-user-focus" title="O que quer dizer «só os seus»">
							O Formador vê apenas os programas em que está indicado como formador, na ficha de cada programa, e os
							inscritos desses programas; não vê pedidos, conteúdos nem relatórios. Para isso, a conta tem de estar ligada à
							ficha do formador (em Formadores, ou com «Promover a formador» em Utilizadores). Uma conta Formador sem
							ficha ligada não vê nenhum programa.
						</Alert>
					</div>
				</Section>
			</div>
		</div>
	);
}
