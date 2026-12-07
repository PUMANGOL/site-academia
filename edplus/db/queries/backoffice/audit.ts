// Registo de actividade do backoffice (audit_log): listagem com filtros e
// últimas acções. Só para o servidor. A escrita faz-se com logAudit (lib/audit.ts).

import { sql, type SQL } from "drizzle-orm";
import type { Period } from "@/lib/backoffice-period";
import {
	AUDIT_ENTITY_TYPES,
	auditActionLabels,
	auditEntityLabels,
	isAuditAction,
	isAuditEntityType,
	type AuditEntityType,
} from "@/lib/audit";
import { ROLE_LABELS } from "@/lib/permissions";
import { isUserRole } from "@/lib/roles";
import {
	firstRow,
	inPeriod,
	isoTs,
	pageWindow,
	paged,
	rows,
	searchCondition,
	whereAll,
	type PageArgs,
	type Paged,
} from "./shared";

export type AuditFilters = {
	// Id do utilizador, ou "system" para as acções do sistema (sem utilizador).
	actorId?: string | null;
	// Acção exacta ("lead.status") ou o grupo antes do ponto ("lead").
	action?: string | null;
	entityType?: AuditEntityType | null;
	entityId?: string | null;
	// Texto do resumo ou nome de quem fez a acção.
	search?: string | null;
	period?: Pick<Period, "from" | "to"> | null;
};

export type AuditRow = {
	id: string;
	// null quando a conta foi apagada ou a acção foi do sistema.
	actorId: string | null;
	// Nome e perfil no momento da acção.
	actorName: string;
	actorRole: string;
	actorRoleLabel: string;
	action: string;
	actionLabel: string;
	entityType: string;
	entityLabel: string;
	entityId: string | null;
	summary: string;
	metadata: Record<string, unknown>;
	createdAt: string;
};

type AuditRawRow = Omit<AuditRow, "actorRoleLabel" | "actionLabel" | "entityLabel">;

function auditConditions(filters: AuditFilters | undefined): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	if (filters.actorId === "system") parts.push(sql`(a.actor_id is null and a.actor_role = 'system')`);
	else if (filters.actorId) parts.push(sql`a.actor_id = ${filters.actorId}`);
	if (filters.action) {
		const action = filters.action.trim();
		// Só letras, números, "_" e "." (o texto segue como parâmetro; isto evita curingas do LIKE).
		if (/^[a-z0-9_.]+$/i.test(action)) {
			parts.push(
				action.includes(".")
					? sql`a.action = ${action}`
					: sql`a.action like ${`${action.replace(/_/g, "\\_")}.%`}`
			);
		}
	}
	if (filters.entityType && isAuditEntityType(filters.entityType)) {
		parts.push(sql`a.entity_type = ${filters.entityType}`);
	}
	if (filters.entityId) parts.push(sql`a.entity_id = ${filters.entityId}`);
	if (filters.period) parts.push(inPeriod(sql`a.created_at`, filters.period));
	const search = searchCondition(filters.search, [sql`a.summary`, sql`a.actor_name`]);
	if (search) parts.push(search);
	return parts;
}

const auditSelect = sql`
	a.id, a.actor_id as "actorId", a.actor_name as "actorName", a.actor_role as "actorRole",
	a.action, a.entity_type as "entityType", a.entity_id as "entityId",
	a.summary, a.metadata, ${isoTs(sql`a.created_at`)} as "createdAt"`;

function toAuditRow(row: AuditRawRow): AuditRow {
	return {
		...row,
		metadata: row.metadata ?? {},
		actorRoleLabel: isUserRole(row.actorRole)
			? ROLE_LABELS[row.actorRole]
			: row.actorRole === "system"
				? "Sistema"
				: row.actorRole,
		actionLabel: isAuditAction(row.action) ? auditActionLabels[row.action] : row.action,
		entityLabel: isAuditEntityType(row.entityType) ? auditEntityLabels[row.entityType] : row.entityType,
	};
}

// Registo de actividade, do mais recente para o mais antigo.
export async function listAudit(filters: AuditFilters = {}, page: PageArgs = {}): Promise<Paged<AuditRow>> {
	const window = pageWindow(page, 50);
	const where = whereAll(auditConditions(filters));
	const [data, count] = await Promise.all([
		rows<AuditRawRow>(sql`
			select ${auditSelect}
			from audit_log a
			${where}
			order by a.created_at desc, a.id
			limit ${window.pageSize} offset ${window.offset}`),
		firstRow<{ total: number }>(sql`select count(*)::int as total from audit_log a ${where}`),
	]);
	return paged(data.map(toAuditRow), count?.total ?? 0, window);
}

// As últimas N acções (com os mesmos filtros da listagem), para o painel.
export async function getLatestAudit(limit = 10, filters: AuditFilters = {}): Promise<AuditRow[]> {
	const data = await rows<AuditRawRow>(sql`
		select ${auditSelect}
		from audit_log a
		${whereAll(auditConditions(filters))}
		order by a.created_at desc, a.id
		limit ${Math.max(1, Math.min(200, limit))}`);
	return data.map(toAuditRow);
}

// Actividade sobre um registo (por exemplo um programa ou um utilizador).
export async function getEntityAudit(entityType: AuditEntityType, entityId: string, limit = 20): Promise<AuditRow[]> {
	return getLatestAudit(limit, { entityType, entityId });
}

// Quem já fez acções, para o filtro "quem" (os mais activos primeiro).
export async function getAuditActors(): Promise<{ id: string; name: string; role: string; total: number }[]> {
	return rows<{ id: string; name: string; role: string; total: number }>(sql`
		select a.actor_id as id,
			coalesce(u.name, max(a.actor_name)) as name,
			coalesce(u.role, max(a.actor_role)) as role,
			count(*)::int as total
		from audit_log a
		left join "user" u on u.id = a.actor_id
		where a.actor_id is not null
		group by a.actor_id, u.name, u.role
		order by total desc, name`);
}

// Tipos de entidade e grupos de acções com registos, para os filtros "o quê".
export async function getAuditFacets(): Promise<{
	entityTypes: { value: string; label: string; total: number }[];
	actions: { value: string; label: string; total: number }[];
}> {
	const [entities, actions] = await Promise.all([
		rows<{ value: string; total: number }>(sql`
			select a.entity_type as value, count(*)::int as total from audit_log a group by 1`),
		rows<{ value: string; total: number }>(sql`
			select a.action as value, count(*)::int as total from audit_log a group by 1 order by 1`),
	]);
	const known = AUDIT_ENTITY_TYPES as readonly string[];
	return {
		entityTypes: entities
			.sort((a, b) => known.indexOf(a.value) - known.indexOf(b.value))
			.map((row) => ({
				...row,
				label: isAuditEntityType(row.value) ? auditEntityLabels[row.value] : row.value,
			})),
		actions: actions.map((row) => ({
			...row,
			label: isAuditAction(row.value) ? auditActionLabels[row.value] : row.value,
		})),
	};
}
