import type { ReactNode } from "react";
import { listMyReportRequests } from "@/app/actions/admin/reports";
import { CommercialTab } from "@/app/backoffice/components/relatorios/commercial-tab";
import { ContentTab } from "@/app/backoffice/components/relatorios/content-tab";
import { REPORTS_PATH, isReportTab, type ReportTab } from "@/app/backoffice/components/relatorios/helpers";
import { MyReportRequests } from "@/app/backoffice/components/relatorios/my-requests";
import { TrainingTab } from "@/app/backoffice/components/relatorios/training-tab";
import { UsersTab } from "@/app/backoffice/components/relatorios/users-tab";
import { EmptyState, PageHeader, PeriodFilter, Tabs, paramValue, type TabItem } from "@/app/backoffice/components/ui";
import { requirePermission } from "@/lib/admin-auth";
import { parsePeriod } from "@/lib/backoffice-period";
import { can } from "@/lib/permissions";
import { reportDefinitionsFor, type ReportType } from "@/lib/reports";

export const dynamic = "force-dynamic";

export const metadata = { title: "Relatórios" };

// Relatórios exportáveis de cada separador (o perfil só vê os que pode pedir).
const TAB_REPORTS: Record<ReportTab, readonly ReportType[]> = {
	comercial: ["companyRequests"],
	formacao: ["enrollments", "courses"],
	conteudos: ["posts"],
	utilizadores: ["users"],
};

const TAB_ITEMS: Record<ReportTab, TabItem> = {
	comercial: { value: "comercial", label: "Comercial", icon: "ph-tray" },
	formacao: { value: "formacao", label: "Formação", icon: "ph-graduation-cap" },
	conteudos: { value: "conteudos", label: "Conteúdos", icon: "ph-newspaper" },
	utilizadores: { value: "utilizadores", label: "Utilizadores", icon: "ph-users" },
};

export default async function ReportsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("reports.view");
	const role = session.user.role;
	const email = session.user.email;
	const params = await searchParams;
	const period = parsePeriod(params);
	// Um só "agora" para todas as consultas do ecrã.
	const now = new Date();

	// Cada separador só aparece a quem pode ler os dados dele.
	const access = {
		leads: can(role, "leads.view"),
		courses: can(role, "courses.view"),
		enrolments: can(role, "enrolments.view"),
		content: can(role, "content.view"),
		contentManage: can(role, "content.manage"),
		users: can(role, "users.view"),
		emails: can(role, "emails.view"),
	};
	const visible: Record<ReportTab, boolean> = {
		comercial: access.leads,
		formacao: access.courses || access.enrolments,
		conteudos: access.content,
		utilizadores: access.users,
	};
	const tabs = (Object.keys(TAB_ITEMS) as ReportTab[]).filter((key) => visible[key]);
	// O gestor de formação abre no assunto dele; os outros perfis começam pelo comercial.
	const defaultTab: ReportTab | undefined = role === "training" && visible.formacao ? "formacao" : tabs[0];
	const requested = paramValue(params, "separador");
	const tab: ReportTab | undefined = isReportTab(requested) && visible[requested] ? requested : defaultTab;

	const definitions = reportDefinitionsFor(role);
	const exportsOf = (key: ReportTab) => definitions.filter((definition) => TAB_REPORTS[key].includes(definition.type));
	const requests = await listMyReportRequests();

	let content: ReactNode = null;
	if (tab === "comercial") {
		content = (
			<CommercialTab period={period} now={now} exports={exportsOf("comercial")} email={email} canOpenCourses={access.courses} />
		);
	} else if (tab === "formacao") {
		content = (
			<TrainingTab
				period={period}
				now={now}
				access={{ courses: access.courses, enrolments: access.enrolments }}
				exports={exportsOf("formacao")}
				email={email}
			/>
		);
	} else if (tab === "conteudos") {
		content = (
			<ContentTab period={period} now={now} canManage={access.contentManage} exports={exportsOf("conteudos")} email={email} />
		);
	} else if (tab === "utilizadores") {
		content = <UsersTab period={period} now={now} exports={exportsOf("utilizadores")} email={email} />;
	}

	return (
		<div className="bo-relatorios">
			<PageHeader
				title="Relatórios"
				description="Análise do período escolhido, por assunto, e exportação dos dados para Excel."
				actions={
					<a href="#os-meus-pedidos" className="admin-btn admin-btn-outline">
						<i className="ph ph-file-xls" aria-hidden />
						Os meus pedidos de relatório
					</a>
				}
			/>

			{tab ? (
				<>
					<div className="bo-relatorios-controls">
						<Tabs
							items={tabs.map((key) => TAB_ITEMS[key])}
							current={tab}
							basePath={REPORTS_PATH}
							searchParams={params}
							defaultValue={defaultTab}
							label="Assunto do relatório"
						/>
						<PeriodFilter period={period} basePath={REPORTS_PATH} searchParams={params} />
					</div>
					{content}
				</>
			) : (
				<EmptyState
					icon="ph-chart-bar"
					title="Não há análises para o seu perfil"
					description="O seu perfil não tem acesso aos dados comerciais, de formação, de conteúdos ou de utilizadores. Se precisa deles, peça ao administrador que reveja o seu perfil."
				/>
			)}

			<MyReportRequests rows={requests} role={role} email={email} canSeeEmails={access.emails} />
		</div>
	);
}
