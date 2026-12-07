import Link from "next/link";
import type { CSSProperties } from "react";
import {
	Alert,
	Avatar,
	BarList,
	DataTable,
	DefinitionList,
	EmptyState,
	Field,
	FunnelChart,
	HeatGrid,
	KpiCard,
	KpiGrid,
	PageHeader,
	Pagination,
	Panel,
	PeriodFilter,
	ProgressBar,
	Section,
	Sparkline,
	StatusBadge,
	TableToolbar,
	Tabs,
	Timeline,
	formatNumber,
	paramValue,
	parsePage,
	parseSort,
	resolvePeriod,
	type DataTableColumn,
	type HeatCell,
	type StatusTone,
	type TimelineItem,
} from "@/app/backoffice/components/ui";
import { BarsChart, DonutChart, TrendChart } from "@/app/backoffice/components/ui/charts";
import { requirePermission } from "@/lib/admin-auth";
import { DropdownDemo, ModalDemo, PermissionsDemo } from "./demos";

export const metadata = {
	title: "Guia visual",
};

export const dynamic = "force-dynamic";

const BASE = "/backoffice/guia-visual";

// ---------- Dados de exemplo (inventados; nada vem da base de dados) ----------

const sections = [
	["fundamentos", "Fundamentos"],
	["botoes", "Botões"],
	["formularios", "Formulários"],
	["etiquetas", "Etiquetas e avisos"],
	["indicadores", "Indicadores"],
	["graficos", "Gráficos"],
	["filtros", "Separadores e filtros"],
	["tabela", "Tabela"],
	["paineis", "Painéis e listas"],
	["registo", "Peças de registo"],
	["vazios", "Estados vazios"],
	["janelas", "Janelas e menus"],
	["composicao", "Composição"],
] as const;

const brandSwatches = [
	["Midnight Green", "--bo-ink", "#07525D"],
	["Verde", "--bo-green", "#75A63D"],
	["Verde Pumangol", "--bo-pumangol", "#00764A"],
	["Lima", "--bo-lime", "#CCD341"],
	["Vinho", "--bo-wine", "#891625"],
	["Vermelho", "--bo-red", "#BE1622"],
] as const;

const surfaceSwatches = [
	["Fundo da página", "--bo-bg"],
	["Superfície", "--bo-surface"],
	["Superfície 2", "--bo-surface-2"],
	["Superfície 3", "--bo-surface-3"],
	["Linha", "--bo-line"],
	["Texto", "--bo-text"],
	["Texto suave", "--bo-text-soft"],
	["Acção principal", "--bo-primary"],
] as const;

const chartSwatches = [
	["Série 1", "--bo-chart-1"],
	["Série 2", "--bo-chart-2"],
	["Série 3", "--bo-chart-3"],
	["Série 4", "--bo-chart-4"],
	["Série 5", "--bo-chart-5"],
	["Série 6", "--bo-chart-6"],
	["Perdido / falhado", "--bo-chart-lost"],
] as const;

const typeScale = [
	["--bo-fs-32", "32", "Número de destaque"],
	["--bo-fs-24", "24", "Título de página"],
	["--bo-fs-20", "20", "Título de janela"],
	["--bo-fs-16", "16", "Título de painel e de secção"],
	["--bo-fs-14", "14", "Texto corrente, tabelas e campos"],
	["--bo-fs-13", "13", "Texto secundário"],
	["--bo-fs-12", "12", "Rótulos, etiquetas e notas"],
] as const;

const tones: readonly [StatusTone, string, string][] = [
	["neutral", "Arquivado", "ph-archive"],
	["info", "Novo", "ph-sparkle"],
	["success", "Publicado", "ph-check-circle"],
	["warning", "Em tratamento", "ph-hourglass-medium"],
	["danger", "Perdido", "ph-x-circle"],
];

const weeklyRequests = [
	{ label: "8 Set", proposal: 6, enrolment: 9, brochure: 4 },
	{ label: "15 Set", proposal: 8, enrolment: 11, brochure: 5 },
	{ label: "22 Set", proposal: 5, enrolment: 8, brochure: 7 },
	{ label: "29 Set", proposal: 9, enrolment: 14, brochure: 6 },
	{ label: "6 Out", proposal: 11, enrolment: 12, brochure: 8 },
	{ label: "13 Out", proposal: 7, enrolment: 16, brochure: 5 },
	{ label: "20 Out", proposal: 12, enrolment: 13, brochure: 9 },
	{ label: "27 Out", proposal: 10, enrolment: 18, brochure: 7 },
	{ label: "3 Nov", proposal: 14, enrolment: 15, brochure: 6 },
	{ label: "10 Nov", proposal: 9, enrolment: 19, brochure: 10 },
	{ label: "17 Nov", proposal: 13, enrolment: 21, brochure: 8 },
	{ label: "24 Nov", proposal: 16, enrolment: 17, brochure: 11 },
];

const monthlyEnrolments = [
	{ label: "Jul", active: 14, completed: 9, cancelled: 2 },
	{ label: "Ago", active: 18, completed: 12, cancelled: 1 },
	{ label: "Set", active: 22, completed: 15, cancelled: 3 },
	{ label: "Out", active: 27, completed: 19, cancelled: 2 },
	{ label: "Nov", active: 31, completed: 16, cancelled: 4 },
	{ label: "Dez", active: 12, completed: 4, cancelled: 0 },
];

const topProgrammes = [
	{ label: "Liderança de Equipas", value: 46 },
	{ label: "Segurança Operacional (HSSE)", value: 38 },
	{ label: "Power BI para Gestores", value: 31 },
	{ label: "Atendimento ao Cliente", value: 24 },
	{ label: "Gestão de Risco", value: 17 },
	{ label: "Condução Defensiva", value: 12 },
];

const requestsByKind = [
	{ label: "Pedido de proposta", value: 96 },
	{ label: "Pedido de inscrição", value: 84 },
	{ label: "Brochura", value: 52 },
	{ label: "Conversa com consultor", value: 31 },
	{ label: "Catálogo", value: 17 },
];

const topOrigins = [
	{ label: "/programas/lideranca-de-equipas", value: 58, hint: "21% dos pedidos" },
	{ label: "/para-empresas", value: 47, hint: "17% dos pedidos" },
	{ label: "/programas/seguranca-operacional-hsse", value: 36, hint: "13% dos pedidos" },
	{ label: "/orientador", value: 29, hint: "10% dos pedidos" },
	{ label: "/contactos", value: 18, hint: "6% dos pedidos" },
];

// Mapa de calor determinístico: mais movimento a meio da manhã e ao início da tarde, nos dias úteis.
const heatCells: HeatCell[] = [];
for (let weekday = 1; weekday <= 7; weekday += 1) {
	for (let hour = 7; hour <= 20; hour += 1) {
		const working = weekday <= 5 ? 1 : 0.2;
		const morning = Math.max(0, 5 - Math.abs(hour - 10) * 1.4);
		const afternoon = Math.max(0, 4 - Math.abs(hour - 15) * 1.5);
		const value = Math.round((morning + afternoon) * working + ((weekday * 7 + hour * 3) % 3) * working);
		if (value > 0) heatCells.push({ weekday, hour, value });
	}
}

type SampleRequest = {
	id: string;
	company: string;
	contact: string;
	email: string;
	kind: string;
	programme: string;
	status: "new" | "in_progress" | "closed";
	owner: string | null;
	people: number;
	received: string;
};

const statusMeta: Record<SampleRequest["status"], { label: string; tone: StatusTone }> = {
	new: { label: "Novo", tone: "info" },
	in_progress: { label: "Em tratamento", tone: "warning" },
	closed: { label: "Fechado", tone: "neutral" },
};

const companies = [
	"Transportes Kwanza, Lda",
	"Sociedade Mineira do Planalto",
	"Banco Atlântida",
	"Logística Benguela Sul",
	"Hotelaria Baía Azul",
	"Construções Catumbela",
	"Agro-Indústria do Cunene, SA",
	"Clínica Sagrada Esperança do Lobito",
];
const contacts = [
	"Ana Paula Ferreira",
	"Domingos Sebastião",
	"Marta Cardoso",
	"Hélder Domingos",
	"Júlia Tchissola",
	"Paulo Neto",
	"Esperança Manuel",
	"Kiala Vunge",
];
const kinds = ["Pedido de proposta", "Pedido de inscrição", "Brochura", "Conversa com consultor"];
const owners = ["Marta Cardoso", "Hélder Domingos", null];
const statuses: SampleRequest["status"][] = ["new", "in_progress", "in_progress", "closed"];

const sampleRequests: SampleRequest[] = Array.from({ length: 23 }, (_, index) => {
	const contact = contacts[(index * 3) % contacts.length];
	const day = 30 - index;
	return {
		id: `pedido-${index + 1}`,
		company: companies[index % companies.length],
		contact,
		email: `${contact.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").split(" ").slice(0, 2).join(".")}@example.com`,
		kind: kinds[index % kinds.length],
		programme: topProgrammes[(index * 5) % topProgrammes.length].label,
		status: statuses[index % statuses.length],
		owner: owners[index % owners.length],
		people: 3 + ((index * 7) % 22),
		received: `${day > 0 ? day : 1} de Novembro, ${String(8 + (index % 9)).padStart(2, "0")}:${String((index * 13) % 60).padStart(2, "0")}`,
	};
});

const timeline: TimelineItem[] = [
	{
		id: "1",
		title: "Resultado registado: ganho",
		meta: "Marta Cardoso · 28 de Novembro, 16:20",
		text: "Proposta aceite para 14 participantes, edição de Janeiro.",
		icon: "ph-trophy",
		tone: "success",
	},
	{
		id: "2",
		title: "Nota",
		meta: "Marta Cardoso · 26 de Novembro, 11:05",
		text: "A directora de recursos humanos pediu a proposta com datas alternativas em Fevereiro.",
		icon: "ph-note-pencil",
	},
	{
		id: "3",
		title: "Estado alterado para Em tratamento",
		meta: "Hélder Domingos · 25 de Novembro, 09:12",
		icon: "ph-arrows-clockwise",
		tone: "warning",
	},
	{
		id: "4",
		title: "Atribuído a Marta Cardoso",
		meta: "Hélder Domingos · 25 de Novembro, 09:10",
		icon: "ph-user-plus",
		tone: "info",
	},
	{
		id: "5",
		title: "Pedido recebido pelo site",
		meta: "24 de Novembro, 17:48 · /programas/lideranca-de-equipas",
		icon: "ph-tray-arrow-down",
	},
];

const sortKeys = ["empresa", "pessoas", "estado"] as const;

function Swatch({ name, token, hex }: { name: string; token: string; hex?: string }) {
	return (
		<div className="bo-guide-swatch">
			<span style={{ background: `var(${token})` }} />
			<div>
				<strong>{name}</strong>
				<code>{hex ? `${token} · ${hex}` : token}</code>
			</div>
		</div>
	);
}

export default async function BackofficeStyleGuidePage({
	searchParams,
}: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	await requirePermission("users.manage");
	const params = await searchParams;

	const period = resolvePeriod(params);
	const tab = ["lista", "quadro", "arquivo"].includes(paramValue(params, "separador"))
		? paramValue(params, "separador")
		: "lista";
	const view = paramValue(params, "vista") === "quadro" ? "quadro" : "lista";

	// Tabela de exemplo: pesquisa, filtro, ordenação e paginação pelo endereço.
	const query = paramValue(params, "q").toLowerCase();
	const statusFilter = paramValue(params, "estado");
	const sort = parseSort(params, sortKeys, { key: "empresa", direction: "asc" });
	const filtered = sampleRequests
		.filter((row) => !query || `${row.company} ${row.contact} ${row.programme}`.toLowerCase().includes(query))
		.filter((row) => !statusFilter || row.status === statusFilter)
		.sort((a, b) => {
			const order =
				sort.key === "pessoas"
					? a.people - b.people
					: sort.key === "estado"
						? statusMeta[a.status].label.localeCompare(statusMeta[b.status].label, "pt")
						: a.company.localeCompare(b.company, "pt");
			return sort.direction === "asc" ? order : -order;
		});
	const pageSize = 6;
	const page = Math.min(parsePage(params), Math.max(1, Math.ceil(filtered.length / pageSize)));
	const rows = filtered.slice((page - 1) * pageSize, page * pageSize);

	const columns: DataTableColumn<SampleRequest>[] = [
		{
			key: "empresa",
			header: "Empresa",
			sortKey: "empresa",
			main: true,
			cell: (row) => (
				<>
					<Link href={`${BASE}#tabela`} className="bo-cell-title">
						{row.company}
					</Link>
					<span className="bo-cell-sub">{row.kind}</span>
				</>
			),
		},
		{
			key: "contacto",
			header: "Contacto",
			cell: (row) => (
				<div className="bo-cell-media">
					<Avatar name={row.contact} size="sm" />
					<div>
						<span className="bo-strong">{row.contact}</span>
						<span className="bo-cell-sub">{row.email}</span>
					</div>
				</div>
			),
		},
		{ key: "programa", header: "Programa", clip: true, cell: (row) => row.programme },
		{ key: "pessoas", header: "Pessoas", sortKey: "pessoas", numeric: true, cell: (row) => formatNumber(row.people) },
		{
			key: "estado",
			header: "Estado",
			sortKey: "estado",
			nowrap: true,
			cell: (row) => (
				<StatusBadge tone={statusMeta[row.status].tone} dot>
					{statusMeta[row.status].label}
				</StatusBadge>
			),
		},
		{
			key: "responsavel",
			header: "Responsável",
			nowrap: true,
			cell: (row) => row.owner ?? <span className="bo-muted">Por atribuir</span>,
		},
		{ key: "recebido", header: "Recebido", nowrap: true, cell: (row) => row.received },
		{
			key: "accoes",
			header: <span className="sr-only">Acções</span>,
			actions: true,
			cell: (row) => (
				<Link href={`${BASE}#tabela`} className="admin-btn admin-btn-outline admin-btn-sm" aria-label={`Abrir o pedido de ${row.company}`}>
					Abrir
				</Link>
			),
		},
	];

	return (
		<div>
			<PageHeader
				title="Guia visual"
				description="Todas as peças do backoffice com dados de exemplo. Serve de referência a quem constrói ecrãs: se uma peça existe aqui, usa-se esta."
				breadcrumbs={[{ label: "Sistema" }, { label: "Guia visual" }]}
				badge={<StatusBadge tone="info">Referência interna</StatusBadge>}
				actions={
					<>
						<Link href="/backoffice" className="admin-btn admin-btn-outline">
							<i className="ph ph-arrow-left" aria-hidden />
							Painel
						</Link>
						<Link href={`${BASE}#botoes`} className="admin-btn admin-btn-primary">
							Acção principal
						</Link>
					</>
				}
			/>

			<nav className="bo-guide-nav" aria-label="Secções do guia">
				{sections.map(([id, label]) => (
					<a key={id} href={`#${id}`} className="bo-chip">
						{label}
					</a>
				))}
			</nav>

			<Section
				id="fundamentos"
				title="Fundamentos"
				description="Cores do manual de normas gráficas, uma escala de texto, uma de espaçamento e três sombras."
			>
				<div className="bo-stack">
					<Panel title="Marca" description="O vermelho só entra em erros e pequenos acentos.">
						<div className="bo-guide-swatches">
							{brandSwatches.map(([name, token, hex]) => (
								<Swatch key={token} name={name} token={token} hex={hex} />
							))}
						</div>
						<div className="bo-guide-gap">
							<p className="bo-kicker">Linha do trajecto</p>
							<div className="bo-guide-line" style={{ marginTop: "0.5rem" }} />
							<p className="bo-muted bo-text-13" style={{ marginTop: "0.5rem" }}>
								Só como filete: marcador do menu activo, topo do título de página, indicador em destaque e
								barras de progresso. Nunca como fundo.
							</p>
						</div>
					</Panel>

					<div className="bo-grid-2">
						<Panel title="Superfícies e texto" description="Mudam com o tema; use sempre os tokens.">
							<div className="bo-guide-swatches">
								{surfaceSwatches.map(([name, token]) => (
									<Swatch key={token} name={name} token={token} />
								))}
							</div>
						</Panel>
						<Panel title="Paleta dos gráficos" description="Por esta ordem; a cor acompanha a entidade.">
							<div className="bo-guide-swatches">
								{chartSwatches.map(([name, token]) => (
									<Swatch key={token} name={name} token={token} />
								))}
							</div>
						</Panel>
					</div>

					<div className="bo-grid-2">
						<Panel title="Escala de texto" description="Montserrat; números de indicadores com algarismos tabulares.">
							<div className="bo-guide-type">
								{typeScale.map(([token, size, use]) => (
									<div key={token}>
										<code className="bo-code">{size} px</code>
										<span style={{ fontSize: `var(${token})`, fontWeight: Number(size) >= 16 ? 700 : 400 }}>{use}</span>
									</div>
								))}
							</div>
						</Panel>
						<Panel title="Raios e elevação" description="Cartões 16 px, campos e botões 10 px, etiquetas em pílula.">
							<div className="bo-guide-tiles">
								{(
									[
										["Sombra 1", "var(--bo-shadow-1)", "Cartões e painéis"],
										["Sombra 2", "var(--bo-shadow-2)", "Menus e cartões ao passar o rato"],
										["Sombra 3", "var(--bo-shadow-3)", "Janelas"],
									] as const
								).map(([name, shadow, use]) => (
									<div key={name} className="bo-guide-tile" style={{ boxShadow: shadow } as CSSProperties}>
										<strong>{name}</strong>
										<span>{use}</span>
									</div>
								))}
							</div>
							<div className="bo-guide-row bo-guide-gap">
								{[4, 8, 12, 16, 20, 24, 32].map((space) => (
									<span key={space} className="bo-guide-space">
										<span style={{ width: space, height: space }} />
										{space}
									</span>
								))}
							</div>
						</Panel>
					</div>
				</div>
			</Section>

			<Section id="botoes" title="Botões" description="Uma acção principal por ecrã; as restantes em contorno ou fantasma.">
				<Panel>
					<div className="bo-guide-row">
						<button type="button" className="admin-btn admin-btn-primary">
							Guardar alterações
						</button>
						<button type="button" className="admin-btn admin-btn-secondary">
							<i className="ph ph-plus" aria-hidden />
							Novo programa
						</button>
						<button type="button" className="admin-btn admin-btn-outline">
							<i className="ph ph-microsoft-excel-logo" aria-hidden />
							Exportar para Excel
						</button>
						<button type="button" className="admin-btn admin-btn-soft">
							Pré-visualizar
						</button>
						<button type="button" className="admin-btn admin-btn-ghost">
							Cancelar
						</button>
						<button type="button" className="admin-btn admin-btn-danger">
							Eliminar
						</button>
						<button type="button" className="admin-btn admin-btn-danger-outline">
							Suspender conta
						</button>
						<button type="button" className="admin-btn admin-btn-link">
							Ver histórico
						</button>
					</div>
					<div className="bo-guide-row">
						<button type="button" className="admin-btn admin-btn-primary admin-btn-lg">
							Grande
						</button>
						<button type="button" className="admin-btn admin-btn-primary">
							Normal
						</button>
						<button type="button" className="admin-btn admin-btn-primary admin-btn-sm">
							Pequeno
						</button>
						<button type="button" className="admin-btn admin-btn-outline admin-btn-icon" aria-label="Actualizar">
							<i className="ph ph-arrows-clockwise" aria-hidden />
						</button>
						<button type="button" className="admin-btn admin-btn-ghost admin-btn-icon admin-btn-sm" aria-label="Editar">
							<i className="ph ph-pencil-simple" aria-hidden />
						</button>
						<button type="button" className="admin-btn admin-btn-primary" disabled>
							Desactivado
						</button>
						<button type="button" className="admin-btn admin-btn-outline" disabled>
							Desactivado
						</button>
					</div>
					<p className="bo-muted bo-text-13 bo-guide-gap">
						<code className="bo-code">admin-btn</code> + variante (<code className="bo-code">-primary</code>,{" "}
						<code className="bo-code">-secondary</code>, <code className="bo-code">-outline</code>,{" "}
						<code className="bo-code">-soft</code>, <code className="bo-code">-ghost</code>,{" "}
						<code className="bo-code">-danger</code>, <code className="bo-code">-danger-outline</code>,{" "}
						<code className="bo-code">-link</code>) + tamanho (<code className="bo-code">-sm</code>,{" "}
						<code className="bo-code">-lg</code>, <code className="bo-code">-icon</code>,{" "}
						<code className="bo-code">-block</code>).
					</p>
				</Panel>
			</Section>

			<Section id="formularios" title="Formulários" description="Rótulo sempre visível, ajuda por baixo, erro junto ao campo.">
				<div className="bo-grid-aside">
					<Panel
						title="Dados do programa"
						description="Grelha de duas colunas (admin-form-grid) que passa a uma no telemóvel."
						footer={
							<>
								<span>Os campos com * são obrigatórios.</span>
								<div className="bo-cluster">
									<button type="button" className="admin-btn admin-btn-ghost">
										Cancelar
									</button>
									<button type="button" className="admin-btn admin-btn-primary">
										Guardar
									</button>
								</div>
							</>
						}
					>
						<div className="admin-form-grid">
							<Field label="Título" htmlFor="guia-titulo" required>
								<input id="guia-titulo" className="admin-input" defaultValue="Liderança de Equipas" />
							</Field>
							<Field label="Área" htmlFor="guia-area">
								<select id="guia-area" className="admin-input form-select" defaultValue="lideranca">
									<option value="lideranca">Liderança e desenvolvimento humano</option>
									<option value="hsse">Formações técnicas / HSSE</option>
									<option value="digital">Tecnologia e literacia digital</option>
								</select>
							</Field>
							<Field
								label="Duração (horas)"
								htmlFor="guia-duracao"
								hint="Deixe vazio se ainda não estiver definida."
							>
								<input
									id="guia-duracao"
									className="admin-input"
									type="number"
									min={1}
									defaultValue={24}
									aria-describedby="guia-duracao-ajuda"
								/>
							</Field>
							<Field label="Preço (Kz)" htmlFor="guia-preco" error="Indique um valor igual ou superior a zero.">
								<input
									id="guia-preco"
									className="admin-input admin-input-error"
									defaultValue="-150 000"
									aria-invalid
									aria-describedby="guia-preco-erro"
								/>
							</Field>
							<Field label="Próxima edição" htmlFor="guia-data">
								<input id="guia-data" className="admin-input" type="date" defaultValue="2027-01-18" />
							</Field>
							<Field label="Pesquisa com ícone" htmlFor="guia-pesquisa">
								<div className="bo-input-icon">
									<i className="ph ph-magnifying-glass" aria-hidden />
									<input id="guia-pesquisa" className="admin-input" type="search" placeholder="Procurar formador..." />
								</div>
							</Field>
							<Field label="Resumo" htmlFor="guia-resumo" className="admin-form-grid-span-all">
								<textarea
									id="guia-resumo"
									className="admin-input"
									rows={3}
									defaultValue="Programa prático para chefias que passam a liderar equipas operacionais."
								/>
							</Field>
							<Field label="Campo desactivado" htmlFor="guia-slug">
								<input id="guia-slug" className="admin-input" defaultValue="lideranca-de-equipas" disabled />
							</Field>
							<Field label="Campo pequeno" htmlFor="guia-pequeno">
								<input id="guia-pequeno" className="admin-input admin-input-sm" defaultValue="admin-input-sm" />
							</Field>
						</div>
					</Panel>

					<Panel title="Escolhas" description="Caixas, opções, etiquetas seleccionáveis e interruptor.">
						<div className="bo-stack-sm">
							<label className="admin-check-row">
								<input type="checkbox" className="form-check-input" defaultChecked />
								Programa em destaque na página inicial
							</label>
							<label className="admin-check-row">
								<input type="checkbox" className="form-check-input" />
								Aceita inscrições pelo site
							</label>
							<label className="admin-check-row">
								<input type="checkbox" className="form-check-input" disabled />
								Opção indisponível
							</label>
						</div>
						<fieldset className="bo-guide-gap">
							<legend className="admin-label">Modalidade</legend>
							<div className="bo-stack-sm">
								<label className="admin-check-row">
									<input type="radio" name="guia-modalidade" className="form-check-input" defaultChecked />
									Presencial
								</label>
								<label className="admin-check-row">
									<input type="radio" name="guia-modalidade" className="form-check-input" />
									À distância
								</label>
							</div>
						</fieldset>
						<fieldset className="bo-guide-gap">
							<legend className="admin-label">Níveis a que se destina</legend>
							<div className="admin-check-list">
								{["Decidir", "Gerir", "Executar"].map((level, index) => (
									<label key={level} className="admin-check-chip">
										<input type="checkbox" className="form-check-input" defaultChecked={index < 2} />
										{level}
									</label>
								))}
							</div>
						</fieldset>
						<div className="bo-guide-gap">
							<label className="bo-switch">
								<input type="checkbox" role="switch" defaultChecked />
								Publicado no catálogo
							</label>
						</div>
					</Panel>
				</div>
			</Section>

			<Section id="etiquetas" title="Etiquetas e avisos" description="Cinco tons de estado. A cor nunca vai sozinha: leva sempre texto.">
				<div className="bo-grid-2">
					<Panel title="Etiquetas de estado">
						<div className="bo-guide-row">
							{tones.map(([tone, label]) => (
								<StatusBadge key={tone} tone={tone}>
									{label}
								</StatusBadge>
							))}
						</div>
						<div className="bo-guide-row">
							{tones.map(([tone, label]) => (
								<StatusBadge key={tone} tone={tone} dot>
									{label}
								</StatusBadge>
							))}
						</div>
						<div className="bo-guide-row">
							{tones.map(([tone, label, icon]) => (
								<StatusBadge key={tone} tone={tone} icon={icon} outline>
									{label}
								</StatusBadge>
							))}
						</div>
						<div className="bo-guide-row">
							<span className="bo-chip">
								<i className="ph ph-funnel" aria-hidden />
								Estado: Novo
							</span>
							<a href="#etiquetas" className="bo-chip">
								Responsável: Marta Cardoso
								<i className="ph ph-x" aria-hidden />
							</a>
						</div>
					</Panel>
					<Panel title="Avisos">
						<div className="bo-stack-sm">
							<Alert tone="info" title="Exportação pedida">
								O ficheiro Excel segue para o seu e-mail dentro de alguns minutos.
							</Alert>
							<Alert tone="success">Programa publicado no catálogo.</Alert>
							<Alert tone="warning" title="Rascunho por publicar">
								A página tem alterações guardadas que ainda não estão no site.
							</Alert>
							<Alert tone="danger" title="Não foi possível guardar">
								Já existe um programa com este endereço. Escolha outro.
							</Alert>
							<Alert tone="neutral">Sem alterações desde a última visita.</Alert>
						</div>
					</Panel>
				</div>
			</Section>

			<Section
				id="indicadores"
				title="Indicadores"
				description="Rótulo, valor, variação face ao período anterior (verde quando é bom, vermelho quando é mau) e linha miniatura."
				actions={<PeriodFilter period={period} basePath={BASE} searchParams={params} custom={false} showSummary={false} />}
			>
				<div className="bo-stack">
					<KpiGrid columns={4} label="Indicadores comerciais (exemplo)">
						<KpiCard
							label="Pedidos recebidos"
							value={280}
							icon="ph-tray"
							delta={{ value: 12.4 }}
							sparkline={[18, 22, 19, 27, 31, 28, 34, 38, 35, 42]}
							href={`${BASE}#tabela`}
							highlight
						/>
						<KpiCard
							label="Por tratar"
							value={38}
							icon="ph-hourglass-medium"
							tone="yellow"
							delta={{ value: 8, unit: "abs", goodWhen: "down" }}
							hint="6 há mais de 48 horas úteis"
						/>
						<KpiCard
							label="Tempo até à primeira resposta"
							value={6.5}
							format="hours"
							icon="ph-timer"
							tone="teal"
							delta={{ value: -18.2, goodWhen: "down" }}
							sparkline={[11, 10, 9.4, 9.8, 8.1, 7.6, 7.9, 6.5]}
						/>
						<KpiCard
							label="Taxa de conversão"
							value={40.8}
							format="percent"
							icon="ph-target"
							tone="green"
							delta={{ value: -2.1, unit: "pp" }}
							sparkline={[44, 46, 43, 45, 42, 43, 41, 40.8]}
						/>
					</KpiGrid>
					<KpiGrid columns={6} label="Indicadores compactos (exemplo)">
						<KpiCard label="Programas publicados" value={37} />
						<KpiCard label="Com edição marcada" value={14} />
						<KpiCard label="Inscrições" value={1248} delta={{ value: 4.2 }} />
						<KpiCard label="Ocupação média" value={72} format="percent" />
						<KpiCard label="Sem responsável" value={0} hint="Tudo atribuído" />
						<KpiCard label="Receita estimada" value={null} hint="Sem dados no período" />
					</KpiGrid>
				</div>
			</Section>

			<Section
				id="graficos"
				title="Gráficos"
				description="Cores lidas dos tokens (seguem o tema), legenda, tooltip e um resumo em texto para leitores de ecrã."
			>
				<div className="bo-grid">
					<Panel className="bo-col-8" title="Pedidos por semana" description="TrendChart, três séries em linha.">
						<TrendChart
							title="Pedidos por semana, por tipo"
							data={weeklyRequests}
							series={[
								{ key: "enrolment", label: "Inscrição" },
								{ key: "proposal", label: "Proposta" },
								{ key: "brochure", label: "Brochura" },
							]}
							xLabel="Semana"
						/>
					</Panel>
					<Panel className="bo-col-4" title="Pedidos por tipo" description="DonutChart com a legenda ao lado.">
						<DonutChart title="Pedidos por tipo" data={requestsByKind} centerLabel="Pedidos" />
					</Panel>

					<Panel className="bo-col-6" title="Inscrições por mês" description="BarsChart vertical, empilhado.">
						<BarsChart
							title="Inscrições por mês, por estado"
							data={monthlyEnrolments}
							stacked
							series={[
								{ key: "active", label: "Activas", color: 1 },
								{ key: "completed", label: "Concluídas", color: 2 },
								{ key: "cancelled", label: "Canceladas", color: "lost" },
							]}
							xLabel="Mês"
						/>
					</Panel>
					<Panel className="bo-col-6" title="Evolução acumulada" description="TrendChart em área empilhada.">
						<TrendChart
							title="Pedidos por semana, empilhados"
							data={weeklyRequests}
							stacked
							series={[
								{ key: "enrolment", label: "Inscrição" },
								{ key: "proposal", label: "Proposta" },
								{ key: "brochure", label: "Brochura" },
							]}
							xLabel="Semana"
						/>
					</Panel>

					<Panel className="bo-col-4" title="Funil comercial" description="FunnelChart (CSS).">
						<FunnelChart
							title="Funil comercial"
							steps={[
								{ label: "Recebidos", value: 280 },
								{ label: "Em tratamento", value: 196 },
								{ label: "Fechados", value: 142 },
								{ label: "Ganhos", value: 58 },
							]}
						/>
					</Panel>
					<Panel className="bo-col-4" title="Programas mais pedidos" description="BarsChart horizontal.">
						<BarsChart
							title="Programas mais pedidos"
							data={topProgrammes}
							orientation="horizontal"
							series={[{ key: "value", label: "Pedidos" }]}
							xLabel="Programa"
						/>
					</Panel>
					<Panel className="bo-col-4" title="Páginas de origem" description="BarList: rótulos compridos por cima da barra.">
						<BarList title="Páginas de origem dos pedidos" items={topOrigins} />
					</Panel>

					<Panel className="bo-col-8" title="Quando chegam os pedidos" description="HeatGrid, dia da semana × hora (Luanda).">
						<HeatGrid title="Pedidos por dia da semana e hora" data={heatCells} startHour={7} endHour={20} />
					</Panel>
					<Panel className="bo-col-4" title="Sem dados" description="Qualquer gráfico vazio mostra este estado.">
						<TrendChart
							title="Gráfico sem dados"
							data={[]}
							series={[{ key: "value", label: "Pedidos" }]}
							height={180}
						/>
						<div className="bo-guide-row bo-guide-gap">
							<Sparkline values={[3, 5, 4, 8, 7, 11]} tone="good" label="A subir" />
							<Sparkline values={[12, 9, 10, 6, 7, 4]} tone="bad" label="A descer" />
							<Sparkline values={[5, 6, 5, 7, 6, 6]} tone="neutral" label="Estável" />
							<span className="bo-muted bo-text-13">Sparkline</span>
						</div>
					</Panel>
				</div>
			</Section>

			<Section
				id="filtros"
				title="Separadores e filtros"
				description="Tudo são ligações e formulários GET: o endereço guarda o estado e pode ser partilhado."
			>
				<div className="bo-stack">
					<Panel title="Separadores" description={'Tabs variant="underline" para secções; "segmented" para alternar vistas.'}>
						<Tabs
							basePath={BASE}
							searchParams={params}
							current={tab}
							defaultValue="lista"
							items={[
								{ value: "lista", label: "Activos", count: 38, icon: "ph-tray" },
								{ value: "quadro", label: "Em tratamento", count: 12, icon: "ph-hourglass-medium" },
								{ value: "arquivo", label: "Fechados", count: 142, icon: "ph-archive" },
							]}
						/>
						<p className="bo-muted bo-text-13" style={{ marginTop: "0.75rem" }}>
							Separador activo: <strong>{tab}</strong> (parâmetro <code className="bo-code">?separador=</code>).
						</p>
						<div className="bo-guide-row bo-guide-gap">
							<Tabs
								variant="segmented"
								param="vista"
								basePath={BASE}
								searchParams={params}
								current={view}
								defaultValue="lista"
								label="Vista"
								items={[
									{ value: "lista", label: "Lista", icon: "ph-list-bullets" },
									{ value: "quadro", label: "Quadro", icon: "ph-kanban" },
								]}
							/>
						</div>
					</Panel>
					<Panel title="Filtro de período" description="Atalhos, intervalo livre e a linha com as datas escolhidas.">
						<PeriodFilter period={period} basePath={BASE} searchParams={params} />
					</Panel>
				</div>
			</Section>

			<Section
				id="tabela"
				title="Tabela"
				description="Barra de pesquisa e filtros, cabeçalhos ordenáveis, números à direita, primeira coluna fixa em ecrãs estreitos e paginação."
			>
				<DataTable
					caption="Pedidos de exemplo"
					columns={columns}
					rows={rows}
					rowKey={(row) => row.id}
					sort={sort}
					basePath={BASE}
					searchParams={params}
					stickyHeader={false}
					pagination={{ page, pageSize, total: filtered.length, itemLabel: ["pedido", "pedidos"] }}
					toolbar={
						<TableToolbar
							basePath={BASE}
							searchParams={params}
							search={{ placeholder: "Empresa, contacto ou programa" }}
							filters={[
								{
									name: "estado",
									label: "Estado",
									options: [
										{ value: "new", label: "Novo" },
										{ value: "in_progress", label: "Em tratamento" },
										{ value: "closed", label: "Fechado" },
									],
								},
							]}
							actions={
								<button type="button" className="admin-btn admin-btn-outline">
									<i className="ph ph-microsoft-excel-logo" aria-hidden />
									Exportar
								</button>
							}
						/>
					}
				/>
			</Section>

			<Section id="paineis" title="Painéis e listas" description="Panel é a moldura de gráficos, listas e formulários.">
				<div className="bo-grid-3">
					<Panel
						title="Por tratar"
						description="Lista simples (bo-list) num painel sem margem."
						flush
						actions={
							<Link href={`${BASE}#tabela`} className="admin-btn admin-btn-ghost admin-btn-sm">
								Ver todos
							</Link>
						}
						footer={<span>3 de 38 pedidos</span>}
					>
						<ul className="bo-list">
							{sampleRequests.slice(0, 3).map((row) => (
								<li key={row.id}>
									<Avatar name={row.contact} size="sm" />
									<div className="bo-list-main">
										<Link href={`${BASE}#tabela`} className="bo-list-title">
											{row.company}
										</Link>
										<span className="bo-list-meta">
											{row.kind} · {row.programme}
										</span>
									</div>
									<span className="bo-list-aside">há {2 + (row.people % 5)} h</span>
								</li>
							))}
						</ul>
					</Panel>

					<Panel title="Próximas edições" description="Ocupação com ProgressBar.">
						<div className="bo-stack-sm">
							<ProgressBar label="Liderança de Equipas · 18 Jan" value={18} max={24} valueLabel="18 de 24 vagas" />
							<ProgressBar
								label="Power BI para Gestores · 2 Fev"
								value={15}
								max={16}
								valueLabel="15 de 16 vagas"
								tone="warning"
							/>
							<ProgressBar label="Gestão de Risco · 9 Fev" value={4} max={20} valueLabel="4 de 20 vagas" tone="brand" />
							<ProgressBar label="Percurso do formando" value={62} tone="trajecto" />
							<ProgressBar label="Sem inscrições" value={0} max={12} valueLabel="0 de 12 vagas" tone="neutral" size="sm" />
						</div>
					</Panel>

					<Panel title="Equipa comercial" description="Avatar em quatro tamanhos e em pilha.">
						<div className="bo-guide-row">
							<Avatar name="Marta Cardoso" size="sm" />
							<Avatar name="Hélder Domingos" />
							<Avatar name="Júlia Tchissola" size="lg" />
							<Avatar name="Paulo Neto" size="xl" />
						</div>
						<div className="bo-guide-row">
							<div className="bo-avatar-stack">
								<Avatar name="Marta Cardoso" size="sm" />
								<Avatar name="Hélder Domingos" size="sm" />
								<Avatar name="Júlia Tchissola" size="sm" />
							</div>
							<span className="bo-muted bo-text-13">3 pessoas com pedidos atribuídos</span>
						</div>
						<div className="bo-guide-gap">
							<PermissionsDemo />
						</div>
					</Panel>
				</div>
			</Section>

			<Section id="registo" title="Peças de registo" description="Para as páginas de detalhe: dados, cronologia e quadro por estado.">
				<div className="bo-grid-aside">
					<div className="bo-stack">
						<Panel title="Dados do pedido" description="DefinitionList em linha.">
							<DefinitionList
								items={[
									{ label: "Empresa", value: "Transportes Kwanza, Lda" },
									{ label: "Contacto", value: "Ana Paula Ferreira" },
									{ label: "E-mail", value: <a href="mailto:ana.ferreira@example.com">ana.ferreira@example.com</a> },
									{ label: "Programa", value: "Liderança de Equipas" },
									{ label: "Participantes", value: "14" },
									{ label: "Resultado", value: <StatusBadge tone="success">Ganho</StatusBadge> },
									{ label: "Motivo", value: "" },
								]}
							/>
						</Panel>
						<Panel title="Resumo da edição" description="DefinitionList empilhada, em três colunas.">
							<DefinitionList
								layout="stacked"
								columns={3}
								items={[
									{ label: "Início", value: "18 de Janeiro de 2027" },
									{ label: "Duração", value: "24 horas" },
									{ label: "Local", value: "Talatona, Luanda" },
									{ label: "Vagas", value: "24" },
									{ label: "Inscritos", value: "18" },
									{ label: "Formador", value: "Paulo Neto" },
								]}
							/>
						</Panel>
						<Panel title="Quadro por estado" description="bo-board: colunas com deslocamento horizontal.">
							<div className="bo-board">
								{(["new", "in_progress", "closed"] as const).map((status) => {
									const cards = sampleRequests.filter((row) => row.status === status).slice(0, 3);
									return (
										<div key={status} className="bo-board-column">
											<div className="bo-board-head">
												<span>{statusMeta[status].label}</span>
												<StatusBadge tone={statusMeta[status].tone}>{cards.length}</StatusBadge>
											</div>
											{cards.map((row) => (
												<Link key={row.id} href={`${BASE}#registo`} className="bo-board-card">
													<span className="bo-strong">{row.company}</span>
													<span className="bo-text-12 bo-muted">
														{row.kind} · {row.people} pessoas
													</span>
													<span className="bo-text-12 bo-muted">{row.owner ?? "Por atribuir"}</span>
												</Link>
											))}
										</div>
									);
								})}
							</div>
						</Panel>
					</div>
					<Panel title="Cronologia" description="Timeline: do mais recente para o mais antigo.">
						<Timeline items={timeline} label="Cronologia do pedido" />
					</Panel>
				</div>
			</Section>

			<Section id="vazios" title="Estados vazios" description="Dizem o que falta e o que fazer a seguir.">
				<div className="bo-grid-3">
					<EmptyState
						icon="ph-newspaper"
						title="Ainda não há notícias"
						description="Publique a primeira notícia para ela aparecer no site."
						action={
							<button type="button" className="admin-btn admin-btn-primary">
								Nova notícia
							</button>
						}
					/>
					<Panel title="Dentro de um painel" description="EmptyState plain e compact.">
						<EmptyState
							plain
							compact
							icon="ph-calendar-blank"
							title="Sem edições marcadas"
							description="Os programas com data aparecem aqui."
						/>
					</Panel>
					<DataTable
						caption="Tabela sem resultados"
						columns={columns.slice(0, 2)}
						rows={[]}
						rowKey={(row) => row.id}
						footer={<Pagination page={1} pageSize={10} total={0} basePath={BASE} itemLabel={["pedido", "pedidos"]} />}
					/>
				</div>
			</Section>

			<Section id="janelas" title="Janelas e menus" description="Foco preso na janela, Escape fecha, o foco volta a quem abriu.">
				<div className="bo-grid-2">
					<Panel title="Janelas (AdminModal)" description="Três larguras; o corpo desloca-se, cabeçalho e rodapé ficam fixos.">
						<ModalDemo />
					</Panel>
					<Panel title="Menus (AdminDropdown)" description="Abrem por cima quando não cabem por baixo.">
						<DropdownDemo />
					</Panel>
				</div>
			</Section>

			<Section
				id="composicao"
				title="Composição dos ecrãs"
				description="As grelhas que organizam uma página. Todas passam a uma coluna no telemóvel."
			>
				<div className="bo-stack">
					<div className="bo-grid-4">
						{["bo-grid-4", "1 → 2 → 4 colunas", "para indicadores soltos", "e cartões pequenos"].map((text) => (
							<div key={text} className="bo-guide-box">
								{text}
							</div>
						))}
					</div>
					<div className="bo-grid-3">
						{["bo-grid-3", "1 → 2 → 3 colunas", "painéis de igual peso"].map((text) => (
							<div key={text} className="bo-guide-box">
								{text}
							</div>
						))}
					</div>
					<div className="bo-grid-2">
						{["bo-grid-2", "dois painéis lado a lado (≥ 1100 px)"].map((text) => (
							<div key={text} className="bo-guide-box">
								{text}
							</div>
						))}
					</div>
					<div className="bo-grid-aside">
						<div className="bo-guide-box">bo-grid-aside · conteúdo principal (2 partes)</div>
						<div className="bo-guide-box">lateral (1 parte, mínimo 18rem)</div>
					</div>
					<div className="bo-grid">
						<div className="bo-guide-box bo-col-8">bo-grid + bo-col-8</div>
						<div className="bo-guide-box bo-col-4">bo-col-4</div>
						<div className="bo-guide-box bo-col-5">bo-col-5</div>
						<div className="bo-guide-box bo-col-7">bo-col-7</div>
					</div>
				</div>
			</Section>
		</div>
	);
}
