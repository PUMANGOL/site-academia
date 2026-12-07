import {
	BarList,
	DefinitionList,
	KpiCard,
	KpiGrid,
	Panel,
	Section,
	StatusBadge,
	Timeline,
	formatNumber,
	formatPercent,
} from "@/app/backoffice/components/ui";
import { TrendChart } from "@/app/backoffice/components/ui/charts";
import type { SystemDashboardView } from "@/db/queries/backoffice";
import { formatAge, formatDuration, type Period } from "@/lib/backoffice-period";
import { axisLabel, count, deltaOf, links, trendDescription } from "./helpers";
import { PanelLink, SectionLink } from "./parts";

// Ícone de cada tipo de registo na lista de actividade.
const entityIcons: Record<string, string> = {
	lead: "ph-tray",
	course: "ph-book-open",
	category: "ph-tag",
	instructor: "ph-chalkboard-teacher",
	enrolment: "ph-clipboard-text",
	post: "ph-newspaper",
	page: "ph-layout",
	media: "ph-images",
	user: "ph-user",
	email: "ph-envelope-simple",
	report: "ph-chart-bar",
};

// Tempo entre o pedido de envio e a entrega ao servidor de correio.
function deliveryTime(seconds: number | null): string {
	if (seconds === null) return "—";
	return seconds < 60 ? `${formatNumber(Math.max(1, Math.round(seconds)))} s` : formatDuration(seconds / 3600);
}

// Secção de sistema do painel. Cada parte tem a sua permissão (users.view, emails.view,
// audit.view): o que o perfil não pode ver chega a null e não se desenha.
export function SystemSection({ data, period, now }: { data: SystemDashboardView; period: Period; now: Date }) {
	const { users, signUps, emails, latestActivity } = data;
	const granularity = period.granularity;
	const kpiCount = (users ? 2 : 0) + (emails ? 2 : 0);

	return (
		<Section
			id="sistema"
			title="Sistema"
			description="Contas, fila de e-mails e o que a equipa fez no backoffice."
			actions={users ? <SectionLink href={links.users}>Abrir utilizadores</SectionLink> : null}
			className="bo-painel-section"
		>
			<div className="bo-stack">
				{kpiCount > 0 ? (
					<KpiGrid columns={kpiCount === 4 ? 4 : 2} label="Indicadores do sistema">
						{users ? (
							<>
								<KpiCard
									label="Utilizadores"
									value={users.total}
									icon="ph-users"
									hint={`${formatNumber(users.staff)} com acesso ao backoffice · ${count(users.banned, "bloqueado", "bloqueados")}`}
									href={links.users}
									highlight
								/>
								<KpiCard
									label="Novos registos no período"
									value={users.signUps.value}
									icon="ph-user-plus"
									tone="green"
									delta={deltaOf(users.signUps, period)}
									sparkline={signUps?.map((point) => point.value)}
									hint={period.previous ? undefined : "Contas criadas no período"}
									href={links.usersSignedUp(period)}
								/>
							</>
						) : null}
						{emails ? (
							<>
								<KpiCard
									label="E-mails pendentes"
									value={emails.pending}
									icon="ph-envelope-simple"
									tone="teal"
									hint={
										emails.pending === 0
											? "Fila vazia"
											: emails.oldestPendingAt
												? `O mais antigo espera ${formatAge(emails.oldestPendingAt, now)}`
												: "À espera de envio"
									}
									href={links.emailsPending}
								/>
								{/* Um falhado que seja tem de saltar à vista: cartão, valor e etiqueta a vermelho, com texto. */}
								<div className={emails.failed > 0 ? "bo-painel-kpi-alert" : "bo-painel-kpi-plain"}>
									<KpiCard
										label="E-mails falhados"
										value={emails.failed}
										icon={emails.failed > 0 ? "ph-warning-circle" : "ph-check-circle"}
										tone="green"
										hint={
											emails.failed > 0 ? (
												<span className="bo-painel-kpi-alert-note">
													<i className="ph ph-warning" aria-hidden />
													A precisar de atenção
												</span>
											) : (
												"Nenhum envio falhado"
											)
										}
										href={links.emailsFailed}
									/>
								</div>
							</>
						) : null}
					</KpiGrid>
				) : null}

				<div className="bo-grid">
					{users ? (
						<Panel
							className="bo-col-4"
							headingLevel={3}
							title="Utilizadores por perfil"
							description="Contas em cada perfil de acesso."
							actions={
								<PanelLink href={links.roles} label="Ver perfis e permissões">
									Ver perfis
								</PanelLink>
							}
						>
							<BarList
								title="Utilizadores por perfil de acesso"
								items={users.byRole.map((role) => ({
									label: role.label,
									value: role.value,
									href: links.usersWithRole(role.role),
								}))}
								emptyLabel="Ainda não há contas."
							/>
						</Panel>
					) : null}

					{signUps ? (
						<Panel
							className="bo-col-8"
							headingLevel={3}
							title="Novos registos"
							description={trendDescription(period, granularity)}
						>
							<TrendChart
								title="Contas criadas no período"
								data={signUps}
								series={[{ key: "value", label: "Contas criadas" }]}
								variant="area"
								height={300}
								xLabel={axisLabel(granularity)}
								emptyLabel="Não foram criadas contas no período escolhido."
							/>
						</Panel>
					) : null}

					{emails ? (
						<Panel
							className="bo-col-5"
							headingLevel={3}
							title="Fila de e-mails"
							description="Estado dos envios automáticos do site e do backoffice."
							actions={
								<PanelLink href={links.emails} label="Abrir a fila de e-mails">
									Abrir fila
								</PanelLink>
							}
						>
							<DefinitionList
								layout="stacked"
								columns={2}
								items={[
									{ label: "Pendentes", value: formatNumber(emails.pending) },
									{
										label: "Falhados",
										value:
											emails.failed > 0 ? (
												<StatusBadge tone="danger" icon="ph-warning">
													{formatNumber(emails.failed)}
												</StatusBadge>
											) : (
												"0"
											),
									},
									{ label: "A enviar agora", value: formatNumber(emails.processing) },
									{ label: "A repetir depois de falhar", value: formatNumber(emails.retrying) },
									{ label: "Enviados nas últimas 24 horas", value: formatNumber(emails.sent24h) },
									{ label: "Enviados nos últimos 7 dias", value: formatNumber(emails.sent7d) },
									{
										label: "Envios falhados em 7 dias",
										value: emails.failureRate7d === null ? null : formatPercent(emails.failureRate7d),
									},
									{ label: "Tempo médio de entrega", value: deliveryTime(emails.avgDeliverySeconds) },
								]}
							/>
						</Panel>
					) : null}

					{latestActivity ? (
						<Panel
							className={emails ? "bo-col-7" : undefined}
							headingLevel={3}
							title="Última actividade"
							description="As alterações mais recentes feitas no backoffice."
							actions={
								<PanelLink href={links.activity} label="Ver toda a actividade">
									Ver tudo
								</PanelLink>
							}
						>
							<Timeline
								label="Última actividade"
								empty="Ainda não há actividade registada."
								items={latestActivity.map((row) => ({
									id: row.id,
									title: row.summary,
									meta: `${row.actorName} · ${row.actorRoleLabel} · ${formatAge(row.createdAt, now)}`,
									icon: entityIcons[row.entityType] ?? "ph-circle",
								}))}
							/>
						</Panel>
					) : null}
				</div>
			</div>
		</Section>
	);
}
