import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { AttentionBlock, buildAttention } from "@/app/backoffice/components/dashboard/attention";
import { CommercialSection } from "@/app/backoffice/components/dashboard/commercial-section";
import { ContentSection } from "@/app/backoffice/components/dashboard/content-section";
import { firstName, greeting, links, todayInLuanda } from "@/app/backoffice/components/dashboard/helpers";
import { InstructorSection } from "@/app/backoffice/components/dashboard/instructor-section";
import { SectionUnavailable } from "@/app/backoffice/components/dashboard/parts";
import { SystemSection } from "@/app/backoffice/components/dashboard/system-section";
import { TrainingSection } from "@/app/backoffice/components/dashboard/training-section";
import { PageHeader, PeriodFilter, StatusBadge } from "@/app/backoffice/components/ui";
import {
	getCommercialDashboard,
	getContentDashboard,
	getInstructorDashboard,
	getSystemDashboardView,
	getTrainingDashboardView,
} from "@/db/queries/backoffice";
import { getOwnCourseIds, requirePermission } from "@/lib/admin-auth";
import { parsePeriod } from "@/lib/backoffice-period";
import { ROLE_LABELS, can } from "@/lib/permissions";
import type { UserRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

export const metadata = { title: "Painel" };

const BASE = "/backoffice";

type SectionKey = "commercial" | "training" | "content" | "system" | "own";

const SECTION_TITLES: Record<SectionKey, string> = {
	commercial: "Comercial",
	training: "Formação",
	content: "Conteúdos",
	system: "Sistema",
	own: "Os meus programas",
};

const SECTION_IDS: Record<SectionKey, string> = {
	commercial: "comercial",
	training: "formacao",
	content: "conteudos",
	system: "sistema",
	own: "os-meus-programas",
};

// Cada perfil vê primeiro aquilo em que trabalha; a permissão decide depois o que aparece.
const SECTION_ORDER: Record<UserRole, readonly SectionKey[]> = {
	admin: ["commercial", "training", "content", "system"],
	commercial: ["commercial", "training", "content", "system"],
	training: ["training", "commercial", "content", "system"],
	editor: ["content", "training", "commercial", "system"],
	viewer: ["commercial", "training", "content", "system"],
	instructor: ["own"],
	student: [],
};

// Uma consulta que falhe não deita abaixo o painel inteiro: a secção diz que não
// carregou e as outras continuam a servir. O erro fica no registo do servidor.
async function load<T>(section: SectionKey, query: () => Promise<T>): Promise<T | "failed"> {
	try {
		return await query();
	} catch (error) {
		console.error(`[painel] a secção "${section}" não carregou`, error);
		return "failed";
	}
}

const skipped = Promise.resolve(null);

function ready<T>(value: T | "failed" | null): T | null {
	return value === "failed" ? null : value;
}

export default async function BackofficeDashboardPage({
	searchParams,
}: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const session = await requirePermission("dashboard.view");
	const role = session.user.role;
	const params = await searchParams;
	const period = parsePeriod(params);
	// Um só "agora" para as consultas e para as idades mostradas no ecrã.
	const now = new Date();

	// O que o perfil pode ver. Nenhuma consulta corre sem a permissão respectiva.
	const access = {
		leads: can(role, "leads.view"),
		courses: can(role, "courses.view"),
		enrolments: can(role, "enrolments.view"),
		content: can(role, "content.view"),
		users: can(role, "users.view"),
		emails: can(role, "emails.view"),
		audit: can(role, "audit.view"),
		own: can(role, "courses.own"),
		reports: can(role, "reports.view"),
	};
	const hasSystem = access.users || access.emails || access.audit;
	const visible: Record<SectionKey, boolean> = {
		commercial: access.leads,
		training: access.courses,
		content: access.content,
		system: hasSystem,
		own: access.own,
	};
	const sections = SECTION_ORDER[role].filter((key) => visible[key]);

	const [commercial, training, content, system, own] = await Promise.all([
		access.leads ? load("commercial", () => getCommercialDashboard(period, now)) : skipped,
		access.courses
			? load("training", () => getTrainingDashboardView(period, { enrolments: access.enrolments }, now))
			: skipped,
		access.content ? load("content", () => getContentDashboard(period, now)) : skipped,
		hasSystem
			? load("system", () =>
					getSystemDashboardView(period, { users: access.users, emails: access.emails, audit: access.audit }, now)
				)
			: skipped,
		access.own
			? load("own", async () => getInstructorDashboard(await getOwnCourseIds(session), period, now))
			: skipped,
	]);

	// Só quem pode agir recebe a lista do que precisa de atenção; quem só consulta
	// (direcção, formador) vê os mesmos números nas secções, sem a chamada à acção.
	const canAct = {
		leads: can(role, "leads.manage"),
		courses: can(role, "courses.manage"),
		content: can(role, "content.manage"),
		emails: can(role, "emails.manage"),
	};
	const showAttention = canAct.leads || canAct.courses || canAct.content || canAct.emails;
	const attention = showAttention
		? buildAttention({
				commercial: canAct.leads ? ready(commercial) : null,
				training: canAct.courses ? ready(training) : null,
				content: canAct.content ? ready(content) : null,
				emails: canAct.emails ? (ready(system)?.emails ?? null) : null,
				now,
			})
		: [];

	const rendered: Record<SectionKey, ReactNode> = {
		commercial:
			commercial === "failed" ? (
				<SectionUnavailable id={SECTION_IDS.commercial} title={SECTION_TITLES.commercial} />
			) : commercial ? (
				<CommercialSection data={commercial} period={period} now={now} canOpenCourses={access.courses} />
			) : null,
		training:
			training === "failed" ? (
				<SectionUnavailable id={SECTION_IDS.training} title={SECTION_TITLES.training} />
			) : training ? (
				<TrainingSection data={training} period={period} canSeeEnrolments={access.enrolments} />
			) : null,
		content:
			content === "failed" ? (
				<SectionUnavailable id={SECTION_IDS.content} title={SECTION_TITLES.content} />
			) : content ? (
				<ContentSection data={content} period={period} now={now} canManage={canAct.content} />
			) : null,
		system:
			system === "failed" ? (
				<SectionUnavailable id={SECTION_IDS.system} title={SECTION_TITLES.system} />
			) : system ? (
				<SystemSection data={system} period={period} now={now} />
			) : null,
		own:
			own === "failed" ? (
				<SectionUnavailable id={SECTION_IDS.own} title={SECTION_TITLES.own} />
			) : own ? (
				<InstructorSection data={own} period={period} now={now} />
			) : null,
	};

	return (
		<div className="bo-painel">
			<PageHeader
				title="Painel"
				badge={<StatusBadge tone="info">{ROLE_LABELS[role]}</StatusBadge>}
				description={`${greeting(now)}, ${firstName(session.user.name)}. Hoje é ${todayInLuanda(now)}.`}
				actions={
					access.reports ? (
						<Link href={links.reports} className="admin-btn admin-btn-outline">
							<i className="ph ph-chart-bar" aria-hidden />
							Relatórios
						</Link>
					) : null
				}
			/>

			{showAttention ? <AttentionBlock items={attention} /> : null}

			<div className="bo-painel-controls">
				<PeriodFilter period={period} basePath={BASE} searchParams={params} />
				{sections.length > 2 ? (
					<nav className="bo-painel-jump" aria-label="Secções do painel">
						<span className="bo-painel-jump-label">Ir para</span>
						{sections.map((key) => (
							<a key={key} href={`#${SECTION_IDS[key]}`} className="bo-chip">
								{SECTION_TITLES[key]}
							</a>
						))}
					</nav>
				) : null}
			</div>

			{sections.map((key) => (
				<Fragment key={key}>{rendered[key]}</Fragment>
			))}
		</div>
	);
}
