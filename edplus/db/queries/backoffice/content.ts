// Conteúdos: notícias (posts), páginas editáveis (pages) e ficheiros (media).
// Só para o servidor.

import { sql, type SQL } from "drizzle-orm";
import type { ContentStatus, PageBlock } from "@/db/schema/types";
import type { Granularity, Period } from "@/lib/backoffice-period";
import { MEDIA_URL_PREFIX } from "@/lib/media";
import { editablePageOrder, editablePages, type EditablePageSlug } from "@/lib/page-blocks";
import {
	fillSeries,
	firstRow,
	hasPrevious,
	inPeriod,
	inPreviousPeriod,
	isoTs,
	luandaBucket,
	metric,
	orderBy,
	pageWindow,
	paged,
	rows,
	searchCondition,
	sortTextSql,
	textList,
	toNumber,
	tsParam,
	whereAll,
	type Metric,
	type PageArgs,
	type Paged,
	type SeriesPoint,
	type Sort,
} from "./shared";

export const CONTENT_STATUSES: ContentStatus[] = ["published", "draft", "archived"];

export const contentStatusLabels: Record<ContentStatus, string> = {
	published: "Publicada",
	draft: "Rascunho",
	archived: "Arquivada",
};

export function isContentStatus(value: unknown): value is ContentStatus {
	return CONTENT_STATUSES.includes(value as ContentStatus);
}

// ---------- Notícias: indicadores ----------

export type PostKpis = {
	total: number;
	published: number;
	draft: number;
	archived: number;
	// Notícias publicadas com data de publicação dentro do período.
	publishedInPeriod: Metric;
	featured: number;
	// Publicadas sem imagem de capa ou sem título em inglês.
	withoutCover: number;
	withoutEnglish: number;
	// Rascunhos sem alterações há mais de 30 dias.
	staleDrafts: number;
	lastPublishedAt: string | null;
};

export async function getPostKpis(period: Period, now: Date = new Date()): Promise<PostKpis> {
	const published = sql`p.status = 'published'`;
	const staleBefore = tsParam(new Date(now.getTime() - 30 * 86_400_000));
	const row = await firstRow<Record<string, number | string | null>>(sql`
		select
			count(*)::int as total,
			count(*) filter (where ${published})::int as published,
			count(*) filter (where p.status = 'draft')::int as draft,
			count(*) filter (where p.status = 'archived')::int as archived,
			count(*) filter (where ${published} and ${inPeriod(sql`p.published_at`, period)})::int as "inPeriod",
			count(*) filter (where ${published} and ${inPreviousPeriod(sql`p.published_at`, period)})::int as "inPrevious",
			count(*) filter (where ${published} and p.is_featured)::int as featured,
			count(*) filter (where ${published} and nullif(btrim(p.cover_image_url), '') is null)::int as "withoutCover",
			count(*) filter (where ${published} and nullif(btrim(p.title->>'en'), '') is null)::int as "withoutEnglish",
			count(*) filter (where p.status = 'draft' and p.updated_at < ${staleBefore})::int as "staleDrafts",
			${isoTs(sql`max(p.published_at) filter (where ${published})`)} as "lastPublishedAt"
		from posts p`);
	const total = (key: string) => toNumber(row?.[key]);
	return {
		total: total("total"),
		published: total("published"),
		draft: total("draft"),
		archived: total("archived"),
		publishedInPeriod: metric(total("inPeriod"), hasPrevious(period) ? total("inPrevious") : null),
		featured: total("featured"),
		withoutCover: total("withoutCover"),
		withoutEnglish: total("withoutEnglish"),
		staleDrafts: total("staleDrafts"),
		lastPublishedAt: (row?.lastPublishedAt as string | null) ?? null,
	};
}

// Notícias publicadas por dia, semana ou mês (data de publicação).
export async function getPostTrend(
	period: Period,
	options: { granularity?: Granularity; now?: Date } = {}
): Promise<{ granularity: Granularity; points: SeriesPoint<"value">[] }> {
	const granularity = options.granularity ?? period.granularity;
	const data = await rows<{ key: string; value: number }>(sql`
		select ${luandaBucket(sql`p.published_at`, granularity)} as key, count(*)::int as value
		from posts p
		where p.status = 'published' and p.published_at is not null and ${inPeriod(sql`p.published_at`, period)}
		group by 1
		order by 1`);
	const firstKey = data[0]?.key ?? null;
	return {
		granularity,
		points: fillSeries(period, data, ["value"] as const, {
			granularity,
			firstDay: firstKey ? (firstKey.length === 7 ? `${firstKey}-01` : firstKey) : null,
			now: options.now,
		}),
	};
}

// ---------- Notícias: listagem ----------

export type PostFilters = {
	// Título (pt ou en), slug ou categoria.
	search?: string | null;
	status?: ContentStatus | null;
	// Categoria em português, tal como está guardada.
	category?: string | null;
	authorId?: string | null;
	featured?: boolean | null;
	// Data de publicação (published_at).
	period?: Pick<Period, "from" | "to"> | null;
	// Notícias a rever, com os mesmos critérios dos indicadores de getPostKpis:
	// publicadas sem imagem de capa, publicadas sem título em inglês, rascunhos parados há mais de 30 dias.
	attention?: PostAttention | null;
	// "Agora" para o critério dos rascunhos parados (por omissão, o relógio da aplicação).
	now?: Date;
};

export const POST_ATTENTION = ["withoutCover", "withoutEnglish", "staleDraft"] as const;
export type PostAttention = (typeof POST_ATTENTION)[number];

export function isPostAttention(value: unknown): value is PostAttention {
	return POST_ATTENTION.includes(value as PostAttention);
}

export type PostSortKey = "updated" | "published" | "created" | "title" | "status" | "category";

export type PostListRow = {
	id: string;
	slug: string;
	title: string;
	titleEn: string;
	excerpt: string;
	category: string;
	status: ContentStatus;
	statusLabel: string;
	isFeatured: boolean;
	coverImageUrl: string | null;
	hasEnglish: boolean;
	author: { id: string; name: string } | null;
	publishedAt: string | null;
	createdAt: string;
	updatedAt: string;
};

type PostRawRow = Omit<PostListRow, "statusLabel" | "author"> & { authorId: string | null; authorName: string | null };

function postConditions(filters: PostFilters | undefined): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	if (filters.status && isContentStatus(filters.status)) parts.push(sql`p.status = ${filters.status}`);
	if (filters.category) parts.push(sql`p.category->>'pt' = ${filters.category}`);
	if (filters.authorId) parts.push(sql`p.author_id = ${filters.authorId}`);
	if (filters.featured === true) parts.push(sql`p.is_featured`);
	if (filters.featured === false) parts.push(sql`not p.is_featured`);
	if (filters.period) parts.push(sql`(p.published_at is not null and ${inPeriod(sql`p.published_at`, filters.period)})`);
	if (filters.attention === "withoutCover") {
		parts.push(sql`(p.status = 'published' and nullif(btrim(p.cover_image_url), '') is null)`);
	}
	if (filters.attention === "withoutEnglish") {
		parts.push(sql`(p.status = 'published' and nullif(btrim(p.title->>'en'), '') is null)`);
	}
	if (filters.attention === "staleDraft") {
		const staleBefore = tsParam(new Date((filters.now ?? new Date()).getTime() - 30 * 86_400_000));
		parts.push(sql`(p.status = 'draft' and p.updated_at < ${staleBefore})`);
	}
	const search = searchCondition(filters.search, [
		sql`p.title->>'pt'`,
		sql`p.title->>'en'`,
		sql`p.slug`,
		sql`p.category->>'pt'`,
	]);
	if (search) parts.push(search);
	return parts;
}

const postSortColumns: Record<PostSortKey, SQL> = {
	updated: sql`p.updated_at`,
	published: sql`p.published_at`,
	created: sql`p.created_at`,
	title: sql`${sortTextSql(sql`p.title->>'pt'`)}`,
	status: sql`p.status`,
	category: sql`${sortTextSql(sql`p.category->>'pt'`)}`,
};

export async function listPosts(
	filters: PostFilters = {},
	sort: Sort<PostSortKey> = {},
	page: PageArgs = {}
): Promise<Paged<PostListRow>> {
	const window = pageWindow(page);
	const where = whereAll(postConditions(filters));
	const [data, count] = await Promise.all([
		rows<PostRawRow>(sql`
			select p.id, p.slug,
				coalesce(p.title->>'pt', '') as title,
				coalesce(p.title->>'en', '') as "titleEn",
				coalesce(p.excerpt->>'pt', '') as excerpt,
				coalesce(p.category->>'pt', '') as category,
				p.status, p.is_featured as "isFeatured", p.cover_image_url as "coverImageUrl",
				(nullif(btrim(p.title->>'en'), '') is not null) as "hasEnglish",
				p.author_id as "authorId", u.name as "authorName",
				${isoTs(sql`p.published_at`)} as "publishedAt",
				${isoTs(sql`p.created_at`)} as "createdAt",
				${isoTs(sql`p.updated_at`)} as "updatedAt"
			from posts p
			left join "user" u on u.id = p.author_id
			${where}
			${orderBy(sort, postSortColumns, { by: "updated", direction: "desc" }, sql`p.updated_at desc, p.id`)}
			limit ${window.pageSize} offset ${window.offset}`),
		firstRow<{ total: number }>(sql`select count(*)::int as total from posts p ${where}`),
	]);
	return paged(
		data.map((row) => {
			const { authorId, authorName, ...rest } = row;
			return {
				...rest,
				statusLabel: contentStatusLabels[row.status] ?? row.status,
				author: authorId ? { id: authorId, name: authorName ?? "Conta removida" } : null,
			};
		}),
		count?.total ?? 0,
		window
	);
}

// Últimas notícias alteradas, para o painel.
export async function getLatestPosts(limit = 5): Promise<PostListRow[]> {
	const result = await listPosts({}, { by: "updated", direction: "desc" }, { page: 1, pageSize: limit });
	return result.rows;
}

// Quem escreveu uma notícia (a conta que a criou), para o formulário de edição.
// null quando a notícia não existe, não tem autor ou a conta foi removida.
export async function getPostAuthor(postId: string): Promise<{ id: string; name: string } | null> {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(postId)) return null;
	const row = await firstRow<{ id: string; name: string }>(sql`
		select u.id, u.name
		from posts p
		join "user" u on u.id = p.author_id
		where p.id = ${postId}::uuid`);
	return row ?? null;
}

// Categorias usadas nas notícias (texto livre), para o filtro.
export async function getPostCategories(): Promise<{ value: string; total: number }[]> {
	return rows<{ value: string; total: number }>(sql`
		select p.category->>'pt' as value, count(*)::int as total
		from posts p
		where nullif(btrim(p.category->>'pt'), '') is not null
		group by 1
		order by 1`);
}

// ---------- Páginas ----------

// published = o site mostra a versão publicada e não há alterações por publicar;
// draft     = há um rascunho guardado diferente do que o site mostra;
// default   = nunca foi publicada: o site mostra o layout padrão.
export type PageState = "published" | "draft" | "default";

export const pageStateLabels: Record<PageState, string> = {
	published: "Publicada",
	draft: "Rascunho por publicar",
	default: "Layout padrão",
};

export type PageStateRow = {
	slug: EditablePageSlug;
	title: string;
	// Endereço público da página.
	path: string;
	state: PageState;
	stateLabel: string;
	// O site mostra uma versão publicada no backoffice (falso = layout padrão).
	isPublished: boolean;
	hasPendingDraft: boolean;
	// Blocos que o site mostra agora: total e visíveis.
	blocks: number;
	visibleBlocks: number;
	publishedAt: string | null;
	updatedAt: string | null;
	updatedBy: { id: string; name: string } | null;
	// Publicações guardadas no histórico de versões.
	versions: number;
	lastVersionAt: string | null;
};

// Texto canónico (chaves ordenadas): o jsonb do Postgres não preserva a ordem das chaves.
function canonical(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
	if (value && typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>)
			.filter(([, item]) => item !== undefined)
			.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
		return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
	}
	return JSON.stringify(value) ?? "null";
}

// Estado das páginas editáveis, pela ordem do backoffice. Uma página sem registo
// na base de dados usa o layout padrão definido em lib/page-blocks.ts.
export async function getPagesState(): Promise<PageStateRow[]> {
	const data = await rows<{
		slug: string;
		draftBlocks: PageBlock[] | null;
		publishedBlocks: PageBlock[] | null;
		publishedAt: string | null;
		updatedAt: string | null;
		updatedById: string | null;
		updatedByName: string | null;
		versions: number;
		lastVersionAt: string | null;
	}>(sql`
		select pg.slug,
			pg.draft_blocks as "draftBlocks", pg.published_blocks as "publishedBlocks",
			${isoTs(sql`pg.published_at`)} as "publishedAt",
			${isoTs(sql`pg.updated_at`)} as "updatedAt",
			pg.updated_by as "updatedById", u.name as "updatedByName",
			coalesce(v.total, 0) as versions,
			${isoTs(sql`v.last_at`)} as "lastVersionAt"
		from pages pg
		left join "user" u on u.id = pg.updated_by
		left join (
			select pv.page_id, count(*)::int as total, max(pv.created_at) as last_at
			from page_versions pv
			group by pv.page_id
		) v on v.page_id = pg.id
		where pg.slug = any(${textList(editablePageOrder)})`);

	return editablePageOrder.map((slug) => {
		const definition = editablePages[slug];
		const row = data.find((item) => item.slug === slug);
		const isPublished = Boolean(row?.publishedBlocks);
		const shown = row?.publishedBlocks ?? definition.defaultBlocks;
		const hasPendingDraft = row ? canonical(row.draftBlocks ?? []) !== canonical(shown) : false;
		const state: PageState = hasPendingDraft ? "draft" : isPublished ? "published" : "default";
		return {
			slug,
			title: definition.title,
			path: definition.path,
			state,
			stateLabel: pageStateLabels[state],
			isPublished,
			hasPendingDraft,
			blocks: shown.length,
			visibleBlocks: shown.filter((block) => !block.hidden).length,
			publishedAt: row?.publishedAt ?? null,
			updatedAt: row?.updatedAt ?? null,
			updatedBy: row?.updatedById ? { id: row.updatedById, name: row.updatedByName ?? "Conta removida" } : null,
			versions: row?.versions ?? 0,
			lastVersionAt: row?.lastVersionAt ?? null,
		};
	});
}

// ---------- Ficheiros ----------

export type MediaFilters = {
	// Nome original, nome do ficheiro ou texto alternativo.
	search?: string | null;
	// Tipo MIME exacto ("image/png") ou prefixo ("image/").
	type?: string | null;
	uploaderId?: string | null;
	// Só ficheiros sem texto alternativo.
	withoutAlt?: boolean | null;
	period?: Pick<Period, "from" | "to"> | null;
};

export type MediaSortKey = "created" | "name" | "size" | "type";

export type MediaRow = {
	id: string;
	fileName: string;
	// Endereço público (/media/<ficheiro>).
	url: string;
	originalName: string;
	mimeType: string;
	// Tamanho em bytes.
	size: number;
	alt: string;
	uploadedBy: { id: string; name: string } | null;
	createdAt: string;
};

function mediaConditions(filters: MediaFilters | undefined): SQL[] {
	if (!filters) return [];
	const parts: SQL[] = [];
	if (filters.type) {
		parts.push(
			filters.type.endsWith("/")
				? sql`starts_with(m.mime_type, ${filters.type})`
				: sql`m.mime_type = ${filters.type}`
		);
	}
	if (filters.uploaderId) parts.push(sql`m.uploaded_by = ${filters.uploaderId}`);
	if (filters.withoutAlt) parts.push(sql`btrim(m.alt) = ''`);
	if (filters.period) parts.push(inPeriod(sql`m.created_at`, filters.period));
	const search = searchCondition(filters.search, [sql`m.original_name`, sql`m.file_name`, sql`m.alt`]);
	if (search) parts.push(search);
	return parts;
}

const mediaSortColumns: Record<MediaSortKey, SQL> = {
	created: sql`m.created_at`,
	name: sql`${sortTextSql(sql`m.original_name`)}`,
	size: sql`m.size`,
	type: sql`m.mime_type`,
};

export async function listMedia(
	filters: MediaFilters = {},
	sort: Sort<MediaSortKey> = {},
	page: PageArgs = {}
): Promise<Paged<MediaRow>> {
	const window = pageWindow(page, 48);
	const where = whereAll(mediaConditions(filters));
	type Raw = Omit<MediaRow, "url" | "uploadedBy"> & { uploaderId: string | null; uploaderName: string | null };
	const [data, count] = await Promise.all([
		rows<Raw>(sql`
			select m.id, m.file_name as "fileName", m.original_name as "originalName",
				m.mime_type as "mimeType", m.size, m.alt,
				m.uploaded_by as "uploaderId", u.name as "uploaderName",
				${isoTs(sql`m.created_at`)} as "createdAt"
			from media m
			left join "user" u on u.id = m.uploaded_by
			${where}
			${orderBy(sort, mediaSortColumns, { by: "created", direction: "desc" }, sql`m.created_at desc, m.id`)}
			limit ${window.pageSize} offset ${window.offset}`),
		firstRow<{ total: number }>(sql`select count(*)::int as total from media m ${where}`),
	]);
	return paged(
		data.map((row) => {
			const { uploaderId, uploaderName, ...rest } = row;
			return {
				...rest,
				url: `${MEDIA_URL_PREFIX}${row.fileName}`,
				uploadedBy: uploaderId ? { id: uploaderId, name: uploaderName ?? "Conta removida" } : null,
			};
		}),
		count?.total ?? 0,
		window
	);
}

export type MediaTotals = {
	files: number;
	// Espaço ocupado, em bytes.
	bytes: number;
	withoutAlt: number;
	lastUploadAt: string | null;
	byType: { mimeType: string; files: number; bytes: number }[];
	byUploader: { userId: string | null; name: string; files: number; bytes: number }[];
};

export async function getMediaTotals(): Promise<MediaTotals> {
	const [totals, byType, byUploader] = await Promise.all([
		firstRow<{ files: number; bytes: number; withoutAlt: number; lastUploadAt: string | null }>(sql`
			select count(*)::int as files,
				coalesce(sum(m.size), 0)::float8 as bytes,
				count(*) filter (where btrim(m.alt) = '')::int as "withoutAlt",
				${isoTs(sql`max(m.created_at)`)} as "lastUploadAt"
			from media m`),
		rows<{ mimeType: string; files: number; bytes: number }>(sql`
			select m.mime_type as "mimeType", count(*)::int as files, coalesce(sum(m.size), 0)::float8 as bytes
			from media m
			group by m.mime_type
			order by files desc, m.mime_type`),
		rows<{ userId: string | null; name: string | null; files: number; bytes: number }>(sql`
			select m.uploaded_by as "userId", u.name, count(*)::int as files, coalesce(sum(m.size), 0)::float8 as bytes
			from media m
			left join "user" u on u.id = m.uploaded_by
			group by m.uploaded_by, u.name
			order by files desc`),
	]);
	return {
		files: totals?.files ?? 0,
		bytes: totals?.bytes ?? 0,
		withoutAlt: totals?.withoutAlt ?? 0,
		lastUploadAt: totals?.lastUploadAt ?? null,
		byType,
		byUploader: byUploader.map((row) => ({ ...row, name: row.name ?? "Conta removida" })),
	};
}
