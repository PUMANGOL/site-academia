import { canAny, type Permission } from "@/lib/permissions";

// Navegação do backoffice (SPEC, secção 3). Um item aparece quando o perfil tem
// pelo menos uma das permissões indicadas; um grupo sem itens visíveis desaparece.

export type NavBadgeKey = "newRequests";

export type NavItem = {
	href: string;
	label: string;
	// Ícone Phosphor (classe "ph-...").
	icon: string;
	permissions: readonly Permission[];
	// Contador mostrado ao lado do item (o valor chega pela casca).
	badge?: NavBadgeKey;
	// Rotas que também acendem este item (além do próprio href e dos seus filhos).
	match?: readonly string[];
};

export type NavGroup = {
	key: "overview" | "commercial" | "training" | "content" | "analysis" | "system";
	label: string;
	items: readonly NavItem[];
};

export type NavBadges = Partial<Record<NavBadgeKey, number>>;

export const BACKOFFICE_HOME = "/backoffice";

// Cookie com o estado da barra lateral ("collapsed" = reduzida a ícones), lido no servidor
// para a página chegar já com a largura certa.
export const SIDEBAR_COOKIE = "bo-sidebar";

export const NAV_GROUPS: readonly NavGroup[] = [
	{
		key: "overview",
		label: "Visão geral",
		items: [
			{ href: "/backoffice", label: "Painel", icon: "ph-squares-four", permissions: ["dashboard.view"] },
		],
	},
	{
		key: "commercial",
		label: "Comercial",
		items: [
			{
				href: "/backoffice/pedidos",
				label: "Pedidos",
				icon: "ph-tray",
				permissions: ["leads.view"],
				badge: "newRequests",
			},
		],
	},
	{
		key: "training",
		label: "Formação",
		items: [
			{
				href: "/backoffice/cursos",
				label: "Programas",
				icon: "ph-book-open",
				permissions: ["courses.view", "courses.own"],
			},
			{
				href: "/backoffice/edicoes",
				label: "Edições",
				icon: "ph-calendar-blank",
				permissions: ["courses.view"],
			},
			{
				href: "/backoffice/inscricoes",
				label: "Inscrições",
				icon: "ph-clipboard-text",
				permissions: ["enrolments.view", "enrolments.own"],
			},
			{
				href: "/backoffice/instrutores",
				label: "Formadores",
				icon: "ph-chalkboard-teacher",
				permissions: ["instructors.view"],
			},
			{
				href: "/backoffice/categorias",
				label: "Categorias",
				icon: "ph-tag",
				permissions: ["courses.manage"],
			},
		],
	},
	{
		key: "content",
		label: "Conteúdos",
		items: [
			{ href: "/backoffice/paginas", label: "Páginas", icon: "ph-layout", permissions: ["content.view"] },
			{ href: "/backoffice/noticias", label: "Notícias", icon: "ph-newspaper", permissions: ["content.view"] },
			{ href: "/backoffice/ficheiros", label: "Ficheiros", icon: "ph-images", permissions: ["content.view"] },
		],
	},
	{
		key: "analysis",
		label: "Análise",
		items: [
			{
				href: "/backoffice/relatorios",
				label: "Relatórios",
				icon: "ph-chart-bar",
				permissions: ["reports.view"],
			},
		],
	},
	{
		key: "system",
		label: "Sistema",
		items: [
			{ href: "/backoffice/utilizadores", label: "Utilizadores", icon: "ph-users", permissions: ["users.view"] },
			{
				href: "/backoffice/perfis",
				label: "Perfis e permissões",
				icon: "ph-shield-check",
				permissions: ["users.view"],
			},
			{
				href: "/backoffice/emails",
				label: "E-mails",
				icon: "ph-envelope-simple",
				permissions: ["emails.view"],
			},
			{
				href: "/backoffice/actividade",
				label: "Actividade",
				icon: "ph-clock-counter-clockwise",
				permissions: ["audit.view"],
			},
		],
	},
];

// Páginas que existem fora do menu (para as migalhas da barra de topo).
export const EXTRA_PAGES: readonly { href: string; label: string; group?: string }[] = [
	{ href: "/backoffice/perfil", label: "O meu perfil", group: "Conta" },
	{ href: "/backoffice/sem-acesso", label: "Sem acesso" },
	{ href: "/backoffice/guia-visual", label: "Guia visual", group: "Sistema" },
];

type RoleInput = Parameters<typeof canAny>[0];

// Grupos e itens que o perfil pode abrir.
export function visibleNav(role: RoleInput): NavGroup[] {
	return NAV_GROUPS.map((group) => ({
		...group,
		items: group.items.filter((item) => canAny(role, item.permissions)),
	})).filter((group) => group.items.length > 0);
}

export function isNavItemActive(item: Pick<NavItem, "href" | "match">, pathname: string): boolean {
	const targets = [item.href, ...(item.match ?? [])];
	return targets.some((target) =>
		target === BACKOFFICE_HOME ? pathname === target : pathname === target || pathname.startsWith(`${target}/`)
	);
}

// Onde estamos: grupo e página do menu que correspondem ao caminho actual.
export function findNavLocation(pathname: string): { group?: string; label: string; href: string } | null {
	for (const group of NAV_GROUPS) {
		for (const item of group.items) {
			if (item.href !== BACKOFFICE_HOME && isNavItemActive(item, pathname)) {
				return { group: group.label, label: item.label, href: item.href };
			}
		}
	}
	const extra = EXTRA_PAGES.find((page) => pathname === page.href || pathname.startsWith(`${page.href}/`));
	if (extra) return { group: extra.group, label: extra.label, href: extra.href };
	if (pathname === BACKOFFICE_HOME) return { group: "Visão geral", label: "Painel", href: BACKOFFICE_HOME };
	return null;
}

// Primeira página que o perfil pode abrir (destino depois do login e da página "sem acesso").
export function firstAllowedHref(role: RoleInput): string {
	return visibleNav(role)[0]?.items[0]?.href ?? "/backoffice/perfil";
}
