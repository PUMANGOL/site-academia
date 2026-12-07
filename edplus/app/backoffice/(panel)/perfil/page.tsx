import Link from "next/link";
import { OwnPasswordForm, OwnProfileForm } from "@/app/backoffice/components/sistema/own-account-forms";
import {
	ACTIVITY_PATH,
	ROLES_PATH,
	ROLE_ICONS,
	describeIpAddress,
	describeUserAgent,
	isMobileUserAgent,
	plural,
} from "@/app/backoffice/components/sistema/labels";
import { PermissionList } from "@/app/backoffice/components/sistema/permission-list";
import { RoleLabel } from "@/app/backoffice/components/sistema/role-label";
import {
	Avatar,
	EmptyState,
	PageHeader,
	Panel,
	StatusBadge,
	Timeline,
	buildHref,
} from "@/app/backoffice/components/ui";
import { getLatestAudit, getUser, getUserSessions } from "@/db/queries/backoffice";
import { requireBackoffice } from "@/lib/admin-auth";
import { formatAge, formatDate, formatDateTime } from "@/lib/backoffice-period";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, can, permissionsOf } from "@/lib/permissions";

export const metadata = {
	title: "O meu perfil",
};

export const dynamic = "force-dynamic";

const SESSION_LIMIT = 6;
const ACTIVITY_LIMIT = 8;

export default async function OwnProfilePage() {
	// O perfil próprio é de qualquer pessoa com acesso ao backoffice.
	const session = await requireBackoffice();
	const { user } = session;
	const role = user.role;
	const now = new Date();
	const currentSessionId = session.session.id;

	const [me, sessions, activity] = await Promise.all([
		getUser(user.id, now),
		// A sessão deste browser vem sempre primeiro, mesmo que haja entradas mais recentes.
		getUserSessions(user.id, SESSION_LIMIT, now, currentSessionId),
		getLatestAudit(ACTIVITY_LIMIT, { actorId: user.id }),
	]);

	const permissionCount = permissionsOf(role).length;
	const canSeeRoles = can(role, "users.view");
	const canSeeActivity = can(role, "audit.view");
	const username = me?.username ?? null;

	return (
		<div className="bo-sistema">
			<PageHeader
				title="O meu perfil"
				description="Os seus dados, a palavra-passe e o que o seu perfil de acesso permite fazer no backoffice."
				breadcrumbs={[{ label: "Conta" }, { label: "O meu perfil" }]}
			/>

			<div className="bo-stack">
				<section className="bo-sistema-me" aria-label="Resumo da conta">
					<Avatar name={user.name} src={me?.image ?? null} size="xl" />
					<div className="bo-sistema-me-text">
						<p className="bo-sistema-me-name">{user.name}</p>
						<p className="bo-sistema-me-email bo-sistema-break">{user.email}</p>
						<div className="bo-cluster">
							<RoleLabel role={role} />
							{me ? (
								<span className="bo-muted bo-text-13">
									Conta criada em {formatDate(me.createdAt)}
									{me.instructor ? ` · ligada à ficha de formador «${me.instructor.name}»` : ""}
								</span>
							) : null}
						</div>
					</div>
				</section>

				<div className="bo-grid-aside">
					<div className="bo-stack">
						<Panel title="Dados pessoais" description="O nome com que aparece no backoffice.">
							<OwnProfileForm name={user.name} email={user.email} username={username} />
						</Panel>
						<Panel
							title="Palavra-passe"
							description="Se recebeu uma palavra-passe temporária de um administrador, mude-a aqui."
						>
							<OwnPasswordForm />
						</Panel>
					</div>

					<Panel
						className="bo-sistema-my-role"
						title={
							<span className="bo-sistema-role-title">
								<i className={`ph ${ROLE_ICONS[role]}`} aria-hidden />
								Perfil: {ROLE_LABELS[role]}
							</span>
						}
						description={ROLE_DESCRIPTIONS[role]}
						footer={
							canSeeRoles ? (
								<>
									<span>{plural(permissionCount, "permissão", "permissões")}</span>
									<Link href={ROLES_PATH} className="admin-btn admin-btn-ghost admin-btn-sm">
										<span>Comparar os perfis</span>
									</Link>
								</>
							) : (
								<span>O perfil de cada conta é definido por um administrador.</span>
							)
						}
					>
						<h3 className="bo-sistema-my-role-heading">O que pode fazer</h3>
						<PermissionList
							role={role}
							ownNote={
								me?.instructor
									? `Os programas da ficha «${me.instructor.name}».`
									: "A conta ainda não está ligada a uma ficha de formador: peça-o a um administrador."
							}
						/>
					</Panel>
				</div>

				<div className="bo-grid">
					<Panel
						className="bo-col-6"
						flush
						title="Entradas recentes"
						description="As últimas sessões abertas com a sua conta. Se não reconhecer uma, mude a palavra-passe."
					>
						{sessions.length === 0 ? (
							<EmptyState plain compact icon="ph-sign-in" title="Sem sessões registadas" />
						) : (
							<ul className="bo-list bo-sistema-sessions">
								{sessions.map((row) => {
									const current = row.id === currentSessionId;
									const ip = describeIpAddress(row.ipAddress);
									return (
										<li key={row.id}>
											<span className={`bo-sistema-device${current ? " is-current" : ""}`} aria-hidden>
												<i className={`ph ${isMobileUserAgent(row.userAgent) ? "ph-device-mobile" : "ph-desktop"}`} />
											</span>
											<div className="bo-list-main">
												<span className="bo-list-title">{describeUserAgent(row.userAgent)}</span>
												<span className="bo-list-meta">
													Entrou em {formatDateTime(row.createdAt)}
													{ip ? ` · endereço ${ip}` : ""}
												</span>
											</div>
											<div className="bo-list-aside">
												{current ? (
													<StatusBadge tone="success" dot>
														Esta sessão
													</StatusBadge>
												) : row.expired ? (
													<StatusBadge tone="neutral">Expirada</StatusBadge>
												) : (
													<span title={`Última actividade em ${formatDateTime(row.updatedAt)}`}>
														Activa {formatAge(row.updatedAt, now)}
													</span>
												)}
											</div>
										</li>
									);
								})}
							</ul>
						)}
					</Panel>

					<Panel
						className="bo-col-6"
						title="A minha actividade"
						description="As últimas alterações que fez no backoffice."
						footer={
							canSeeActivity && activity.length > 0 ? (
								<>
									<span>{plural(activity.length, "acção mais recente", "acções mais recentes")}</span>
									<Link
										href={buildHref(ACTIVITY_PATH, null, { quem: user.id, periodo: "tudo" })}
										className="admin-btn admin-btn-ghost admin-btn-sm"
									>
										<span>Ver toda a minha actividade</span>
									</Link>
								</>
							) : undefined
						}
					>
						<Timeline
							label="As suas acções mais recentes"
							empty="Ainda não fez alterações no backoffice."
							items={activity.map((row) => ({
								id: row.id,
								title: row.summary,
								meta: (
									<>
										{row.actionLabel} · <time dateTime={row.createdAt}>{formatDateTime(row.createdAt)}</time>
									</>
								),
								icon: "ph-clock-counter-clockwise",
							}))}
						/>
					</Panel>
				</div>
			</div>
		</div>
	);
}
