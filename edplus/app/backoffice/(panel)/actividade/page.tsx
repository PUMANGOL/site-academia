import Link from "next/link";
import { redirect } from "next/navigation";
import { ACTIVITY_PATH, plural } from "@/app/backoffice/components/sistema/labels";
import {
	Alert,
	Avatar,
	BarList,
	DataTable,
	EmptyState,
	KpiCard,
	KpiGrid,
	PageHeader,
	Panel,
	PeriodFilter,
	TableToolbar,
	buildHref,
	formatNumber,
	paramValue,
	parsePage,
	share,
	type DataTableColumn,
} from "@/app/backoffice/components/ui";
import { TrendChart } from "@/app/backoffice/components/ui/charts";
import {
	getAuditActors,
	getAuditFacets,
	getAuditSummary,
	getUser,
	listAudit,
	type AuditFilters,
	type AuditRow,
} from "@/db/queries/backoffice";
import { requirePermission } from "@/lib/admin-auth";
import { auditEntityLabels, isAuditAction, isAuditEntityType, type AuditEntityType } from "@/lib/audit";
import { formatAge, formatDateTime, parsePeriod, periodSearchParams } from "@/lib/backoffice-period";
import { ROLE_LABELS, can, type Permission } from "@/lib/permissions";
import { isUserRole } from "@/lib/roles";

export const metadata = {
	title: "Actividade",
};

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const SYSTEM_ACTOR = "system";
const GRANULARITY_TEXT = { day: "Por dia", week: "Por semana", month: "Por mês" } as const;

// Página de cada tipo de registo, quando existe (e a permissão que a abre).
// Registos eliminados não têm ligação: a página deixou de existir.
const ENTITY_PAGES: Partial<Record<AuditEntityType, { href: (id: string) => string; permission: Permission }>> = {
	lead: { href: (id) => `/backoffice/pedidos/${id}`, permission: "leads.view" },
	course: { href: (id) => `/backoffice/cursos/${id}`, permission: "courses.view" },
	post: { href: (id) => `/backoffice/noticias/${id}`, permission: "content.manage" },
	page: { href: (id) => `/backoffice/paginas/${id}`, permission: "content.manage" },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function roleLabelOf(role: string): string {
	return isUserRole(role) ? ROLE_LABELS[role] : role === SYSTEM_ACTOR ? "Sistema" : role;
}

export default async function ActivityPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("audit.view");
	const role = session.user.role;
	const params = await searchParams;
	const now = new Date();
	const period = parsePeriod(params);

	// --- Filtros (validados antes da consulta) ---
	const q = paramValue(params, "q");
	const actorParam = paramValue(params, "quem").slice(0, 80);
	const areaParam = paramValue(params, "area");
	const area: AuditEntityType | null = isAuditEntityType(areaParam) ? areaParam : null;
	const actionParam = paramValue(params, "accao");
	const action = isAuditAction(actionParam) ? actionParam : null;
	const entityId = paramValue(params, "registo").slice(0, 80) || null;

	const filters: Omit<AuditFilters, "period"> = {
		actorId: actorParam || null,
		entityType: area,
		action,
		entityId,
		search: q || null,
	};
	const page = parsePage(params);

	const [list, summary, actors, facets] = await Promise.all([
		listAudit({ ...filters, period }, { page, pageSize: PAGE_SIZE }),
		getAuditSummary(period, filters, { now }),
		getAuditActors(),
		getAuditFacets(),
	]);

	// Página para lá da última (a lista encolheu depois de uma acção, ou uma ligação antiga):
	// volta à última página que existe, em vez de uma tabela vazia.
	if (list.rows.length === 0 && list.total > 0 && list.page > list.pageCount) {
		redirect(buildHref(ACTIVITY_PATH, params, { pagina: list.pageCount > 1 ? list.pageCount : null }));
	}

	// Quem escolhido por ligação (por exemplo, a partir de Utilizadores) sem acções registadas:
	// entra na lista do filtro para o campo mostrar o que está a ser filtrado.
	const knownActor = actorParam === SYSTEM_ACTOR || actors.some((actor) => actor.id === actorParam);
	const extraActor = actorParam && !knownActor ? await getUser(actorParam, now) : null;
	// Conta sobre a qual se filtra (ligação "Ver a actividade" de um estudante).
	const entityUser = entityId && area === "user" ? await getUser(entityId, now) : null;

	const actorOptions = [
		...actors.map((actor) => ({
			value: actor.id,
			label: `${actor.name} · ${roleLabelOf(actor.role)} (${formatNumber(actor.total)})`,
		})),
		...(extraActor ? [{ value: extraActor.id, label: `${extraActor.name} · ${extraActor.roleLabel} (0)` }] : []),
		{ value: SYSTEM_ACTOR, label: "Sistema (tarefas automáticas)" },
	];
	const hasFilters = Boolean(q || actorParam || area || action || entityId);
	const query = { ...params, area: area ?? undefined, accao: action ?? undefined };
	const clearHref = buildHref(ACTIVITY_PATH, periodSearchParams(period));

	// --- Indicadores ---
	const total = summary.total;
	const topArea = summary.byEntity[0] ?? null;
	const actionsTotal = total.value ?? 0;

	// "O quê" vem primeiro: num ecrã estreito a tabela desloca-se para o lado e esta coluna,
	// com a hora (e quem, só nesse caso), é a que fica à vista.
	const columns: DataTableColumn<AuditRow>[] = [
		{
			key: "oque",
			header: "O quê e quando",
			main: true,
			className: "bo-sistema-audit-what",
			cell: (row) => (
				<>
					<span className="bo-sistema-audit-action">
						{row.actionLabel} ·{" "}
						<time dateTime={row.createdAt} title={formatAge(row.createdAt, now)}>
							{formatDateTime(row.createdAt)}
						</time>
					</span>
					<span className="bo-sistema-audit-summary">{row.summary}</span>
					<span className="bo-sistema-audit-by">
						{row.actorName} · {!row.actorId && row.actorRole === SYSTEM_ACTOR ? "Tarefa automática" : row.actorRoleLabel}
					</span>
				</>
			),
		},
		{
			key: "quem",
			header: "Quem",
			className: "bo-sistema-audit-who",
			cell: (row) => {
				const system = !row.actorId && row.actorRole === SYSTEM_ACTOR;
				return (
					<div className="bo-cell-media">
						{system ? (
							<span className="bo-sistema-system-avatar" aria-hidden>
								<i className="ph ph-gear-six" />
							</span>
						) : (
							<Avatar name={row.actorName} size="sm" />
						)}
						<div>
							<span className="bo-strong">{row.actorName}</span>
							<span className="bo-cell-sub">
								{system ? "Tarefa automática" : row.actorRoleLabel}
								{!system && !row.actorId ? " · conta apagada" : ""}
							</span>
						</div>
					</div>
				);
			},
		},
		{
			key: "registo",
			header: "Registo",
			nowrap: true,
			cell: (row) => {
				const type = isAuditEntityType(row.entityType) ? row.entityType : null;
				const target = type ? ENTITY_PAGES[type] : undefined;
				const deleted = row.action.endsWith(".delete");
				const usableId =
					row.entityId && (type === "page" ? /^[a-z0-9-]+$/.test(row.entityId) : type === "lead" || type === "course" || type === "post" ? UUID.test(row.entityId) : true);
				const openHref = target && usableId && !deleted && can(role, target.permission) ? target.href(row.entityId!) : null;
				return (
					<div className="bo-sistema-audit-entity">
						<span className="bo-cell-sub">{row.entityLabel}</span>
						<div className="bo-cluster">
							{openHref ? (
								<Link href={openHref} className="admin-btn admin-btn-ghost admin-btn-sm">
									<i className="ph ph-arrow-square-out" aria-hidden />
									<span>Abrir</span>
									<span className="sr-only"> o registo ({row.entityLabel.toLowerCase()})</span>
								</Link>
							) : null}
							{row.entityId && row.entityId !== entityId ? (
								<Link
									href={buildHref(ACTIVITY_PATH, null, {
										area: row.entityType,
										registo: row.entityId,
										periodo: "tudo",
									})}
									className="admin-btn admin-btn-ghost admin-btn-sm"
									title="Toda a actividade sobre este registo"
								>
									<i className="ph ph-clock-counter-clockwise" aria-hidden />
									<span>Histórico</span>
									<span className="sr-only"> deste registo ({row.entityLabel.toLowerCase()})</span>
								</Link>
							) : null}
						</div>
					</div>
				);
			},
		},
	];

	const entityName = entityUser
		? `a conta de ${entityUser.name}`
		: area
			? `um registo de «${auditEntityLabels[area]}»`
			: "um registo";

	const empty = hasFilters ? (
		<EmptyState
			plain
			icon="ph-magnifying-glass"
			title="Nenhuma acção corresponde aos filtros"
			description={`Retire um dos filtros ou alargue o período (${period.label.toLowerCase()}).`}
			action={
				<div className="bo-cluster">
					<Link href={clearHref} className="admin-btn admin-btn-outline">
						Limpar os filtros
					</Link>
					{period.key !== "tudo" ? (
						<Link href={buildHref(ACTIVITY_PATH, query, { periodo: "tudo", de: null, ate: null, pagina: null })} className="admin-btn admin-btn-outline">
							Ver desde o início
						</Link>
					) : null}
				</div>
			}
		/>
	) : (
		<EmptyState
			plain
			icon="ph-clock-counter-clockwise"
			title="Sem actividade neste período"
			description="As alterações feitas no backoffice (pedidos, programas, conteúdos, contas, e-mails) ficam registadas aqui."
			action={
				period.key !== "tudo" ? (
					<Link href={buildHref(ACTIVITY_PATH, query, { periodo: "tudo", de: null, ate: null, pagina: null })} className="admin-btn admin-btn-outline">
						Ver desde o início
					</Link>
				) : undefined
			}
		/>
	);

	return (
		<div className="bo-sistema">
			<PageHeader
				title="Actividade"
				description="Registo das alterações feitas no backoffice: quem fez o quê, e quando (hora de Luanda)."
			/>

			<div className="bo-stack">
				<PeriodFilter period={period} basePath={ACTIVITY_PATH} searchParams={query} />

				{entityId ? (
					<Alert tone="info" icon="ph-funnel">
						A mostrar só a actividade sobre {entityName}.{" "}
						<Link href={buildHref(ACTIVITY_PATH, query, { registo: null, area: null, pagina: null })}>
							Ver toda a actividade
						</Link>
					</Alert>
				) : null}

				<KpiGrid columns={4} label="Indicadores da actividade">
					<KpiCard
						label="Acções registadas"
						value={total.value}
						icon="ph-list-checks"
						highlight
						delta={total.changePct === null ? null : { value: total.changePct, goodWhen: "neutral" }}
						sparkline={summary.points.length > 1 ? summary.points.map((point) => point.value) : undefined}
						hint={`${period.label}${hasFilters ? ", com os filtros aplicados" : ""}.`}
					/>
					<KpiCard
						label="Pessoas com actividade"
						value={summary.actors}
						icon="ph-users-three"
						tone="teal"
						hint="Contas diferentes que fizeram pelo menos uma alteração."
					/>
					<KpiCard
						label="Área com mais actividade"
						value={topArea ? topArea.label : null}
						icon="ph-squares-four"
						tone="green"
						href={topArea && !area ? buildHref(ACTIVITY_PATH, query, { area: topArea.value, pagina: null }) : undefined}
						hint={
							topArea
								? `${plural(topArea.total, "acção", "acções")}, ${formatNumber(share(topArea.total, actionsTotal))}% do total.`
								: "Sem acções no período."
						}
					/>
					<KpiCard
						label="Última acção"
						value={summary.last ? formatAge(summary.last.at, now) : null}
						icon="ph-clock"
						tone="blue"
						hint={summary.last ? `${summary.last.actorName}: ${summary.last.summary}` : "Sem acções no período."}
					/>
				</KpiGrid>

				<div className="bo-grid">
					<Panel
						className="bo-col-8"
						title="Acções ao longo do período"
						description={`${GRANULARITY_TEXT[summary.granularity]}${hasFilters ? ", com os filtros aplicados" : ""}.`}
					>
						<TrendChart
							title="Número de acções registadas ao longo do período"
							data={summary.points}
							series={[{ key: "value", label: "Acções", color: 1 }]}
							variant="area"
							height={240}
							xLabel={summary.granularity === "day" ? "Dia" : summary.granularity === "week" ? "Semana" : "Mês"}
							emptyLabel="Sem acções registadas no período escolhido."
						/>
					</Panel>
					<Panel className="bo-col-4" title="Quem fez mais" description="As oito contas com mais acções no período.">
						<BarList
							title="Acções por pessoa"
							items={summary.byActor.map((actor, index) => ({
								// O nome pode repetir-se (duas contas com o mesmo nome): o índice garante etiquetas únicas.
								label: summary.byActor.some((other, j) => j !== index && other.name === actor.name)
									? `${actor.name} (${actor.roleLabel}, ${index + 1})`
									: `${actor.name} (${actor.roleLabel})`,
								value: actor.total,
								href: buildHref(ACTIVITY_PATH, query, { quem: actor.id ?? SYSTEM_ACTOR, pagina: null }),
							}))}
							emptyLabel="Sem acções no período."
						/>
					</Panel>
				</div>

				<DataTable
					className="bo-sistema-audit-table"
					caption="Registo de actividade, da acção mais recente para a mais antiga"
					columns={columns}
					rows={list.rows}
					rowKey={(row) => row.id}
					basePath={ACTIVITY_PATH}
					searchParams={query}
					pagination={{ page: list.page, pageSize: list.pageSize, total: list.total, itemLabel: ["acção", "acções"] }}
					toolbar={
						<TableToolbar
							basePath={ACTIVITY_PATH}
							searchParams={query}
							search={{ placeholder: "Texto da acção ou pessoa" }}
							filters={[
								{ name: "quem", label: "Quem", options: actorOptions },
								{
									name: "area",
									label: "Área",
									allLabel: "Todas",
									options: facets.entityTypes.map((option) => ({
										value: option.value,
										label: `${option.label} (${formatNumber(option.total)})`,
									})),
								},
								{
									name: "accao",
									label: "Acção",
									allLabel: "Todas",
									options: facets.actions.map((option) => ({
										value: option.value,
										label: `${option.label} (${formatNumber(option.total)})`,
									})),
								},
							]}
							reset={["pagina"]}
							label="Pesquisa e filtros da actividade"
						/>
					}
					empty={empty}
				/>
			</div>
		</div>
	);
}
