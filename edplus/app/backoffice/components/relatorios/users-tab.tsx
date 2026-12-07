import {
	Alert,
	BarList,
	KpiCard,
	KpiGrid,
	Panel,
	Section,
	formatPercent,
} from "@/app/backoffice/components/ui";
import { TrendChart } from "@/app/backoffice/components/ui/charts";
import { getSignUpsTrend, getUserKpis } from "@/db/queries/backoffice";
import type { Period } from "@/lib/backoffice-period";
import { ROLE_LABELS } from "@/lib/permissions";
import type { ReportDefinition } from "@/lib/reports";
import { ExportsSection } from "./exports-section";
import { axisLabel, count, deltaOf, inPeriodText, links, trendWhen } from "./helpers";

async function loadUsers(period: Period, now: Date) {
	const [kpis, trend] = await Promise.all([getUserKpis(period, now), getSignUpsTrend(period, { now })]);
	return { kpis, trend };
}

// Separador "Utilizadores" (users.view, só o administrador): contas, registos e perfis.
export async function UsersTab({
	period,
	now,
	exports,
	email,
}: {
	period: Period;
	now: Date;
	exports: readonly ReportDefinition[];
	email: string;
}) {
	let data: Awaited<ReturnType<typeof loadUsers>>;
	try {
		data = await loadUsers(period, now);
	} catch (error) {
		console.error("[relatorios] o separador de utilizadores não carregou", error);
		return (
			<Alert tone="danger" title="Não foi possível carregar a análise dos utilizadores.">
				Actualize a página dentro de momentos. Se o problema continuar, avise o administrador do sistema.
			</Alert>
		);
	}
	const { kpis, trend } = data;
	const staffRoles = kpis.byRole.filter((row) => row.role !== "student");

	return (
		<div className="bo-relatorios-tab">
			<KpiGrid columns={5} label="Indicadores das contas">
				<KpiCard
					label="Contas novas no período"
					value={kpis.signUps.value}
					icon="ph-user-plus"
					delta={deltaOf(kpis.signUps, period)}
					sparkline={trend.points.map((point) => point.value)}
					href={links.users}
					highlight
				/>
				<KpiCard
					label="Contas registadas"
					value={kpis.total}
					icon="ph-users"
					tone="blue"
					hint={`${count(kpis.students, "estudante", "estudantes")} · ${count(kpis.staff, "conta", "contas")} da equipa`}
					href={links.users}
				/>
				<KpiCard
					label="Activas nos últimos 30 dias"
					value={kpis.active30}
					icon="ph-pulse"
					tone="teal"
					hint={
						kpis.total === 0
							? "Ainda não há contas"
							: `${formatPercent((kpis.active30 / kpis.total) * 100)} das contas entraram neste prazo`
					}
				/>
				<KpiCard
					label="Sem sessão registada"
					value={kpis.withoutSession}
					icon="ph-user-circle-dashed"
					tone="yellow"
					hint="Nunca entraram, ou a última sessão já expirou e foi apagada"
				/>
				<KpiCard
					label="Contas bloqueadas"
					value={kpis.banned}
					icon="ph-lock"
					tone="yellow"
					hint={kpis.banned === 0 ? "Nenhuma conta bloqueada" : "Bloqueio em vigor neste momento"}
					href={links.users}
				/>
			</KpiGrid>

			<Section
				id="contas"
				title="Contas"
				description={`Quantas contas foram criadas ${inPeriodText(period)} e como se repartem pelos perfis de acesso.`}
			>
				<div className="bo-grid">
					<Panel
						className="bo-col-8 bo-relatorios-chart-panel"
						headingLevel={3}
						title="Contas criadas ao longo do tempo"
						description={`Número de contas novas, ${trendWhen(period, trend.granularity)}, separando estudantes e equipa do backoffice.`}
					>
						<TrendChart
							title="Contas criadas, estudantes e equipa"
							data={trend.points}
							series={[
								{ key: "students", label: "Estudantes", color: 1 },
								{ key: "staff", label: "Equipa do backoffice", color: 2 },
							]}
							variant="area"
							stacked
							height={280}
							xLabel={axisLabel(trend.granularity)}
							emptyLabel="Não foram criadas contas no período escolhido."
						/>
					</Panel>
					<Panel
						className="bo-col-4"
						headingLevel={3}
						title="Contas da equipa por perfil"
						description="Quantas contas tem cada perfil de acesso ao backoffice, hoje."
						footer={<span>Mais {count(kpis.students, "conta", "contas")} de estudante, sem acesso ao backoffice.</span>}
					>
						<BarList
							title="Contas da equipa por perfil de acesso"
							items={staffRoles.map((row) => ({
								label: row.label || ROLE_LABELS[row.role],
								value: row.value,
								href: links.roles,
							}))}
							emptyLabel="Ainda não há contas da equipa."
						/>
					</Panel>
				</div>
			</Section>

			<ExportsSection
				id="exportar-utilizadores"
				definitions={exports}
				options={{ roles: Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })) }}
				period={period}
				email={email}
			/>
		</div>
	);
}
