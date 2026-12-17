import { messages } from "@/app/i18n/messages";
import type { BlockValue, Localized, PageBlock, PageBlockSettings } from "@/db/schema";
import { isValidRichText } from "@/lib/content";
import { isLeadKind } from "@/lib/leads";

// Registo dos blocos que o backoffice pode usar para montar páginas.
// O mesmo registo serve o editor (campos a mostrar), a validação no servidor
// e o site (valores por omissão quando um campo fica vazio).

export type FieldKind =
	| "text"
	| "textarea"
	| "richtext"
	| "image"
	| "url"
	| "select"
	| "boolean";

export type FieldDef = {
	name: string;
	label: string;
	kind: FieldKind;
	// Guardado como { pt, en }. Aplica-se a text, textarea e richtext.
	localized?: boolean;
	// Chave de messages.ts usada quando o campo fica vazio.
	fallbackKey?: string;
	// Valor por omissão para campos não traduzidos (imagens, links, opções).
	fallback?: string | boolean;
	options?: { value: string; label: string }[];
	hint?: string;
	// Só para url: aceita também lead:<acção>, que abre a janela de pedido em vez
	// de seguir um link. Marcar apenas campos que o site mostra através de CtaLink.
	leadTarget?: boolean;
};

export type ListDef = {
	name: string;
	label: string;
	itemLabel: string;
	fields: FieldDef[];
	max: number;
	// Itens mostrados no site enquanto a lista estiver vazia.
	defaultItems: Record<string, BlockValue>[];
};

export type BlockDef = {
	type: string;
	label: string;
	description: string;
	icon: string;
	fields: FieldDef[];
	lists?: ListDef[];
	// Blocos que dependem de dados da BD (cursos, notícias).
	// "allPosts" = todas as notícias publicadas (sem limite).
	needs?: "courses" | "posts" | "allPosts";
};

function lookup(tree: unknown, key: string) {
	let current = tree;
	for (const part of key.split(".")) {
		if (current && typeof current === "object" && part in current) {
			current = (current as Record<string, unknown>)[part];
		} else {
			return "";
		}
	}
	return typeof current === "string" ? current : "";
}

export function messageText(key: string): Localized {
	return { pt: lookup(messages.pt, key), en: lookup(messages.en, key) };
}

// Os botões podem abrir um pedido em vez de seguir um link.
const LEAD_HINT =
	"Link (/pagina ou https://...), ou um pedido: lead:proposal (pedir proposta), lead:conversation (falar com um consultor), lead:catalogue (receber o catálogo).";

// Imagens dos quatro passos da formação à medida (itens padrão de "forCompanies").
const STEP_IMAGES = [
	"/assets/img/academia/temas/passo-diagnostico.jpg",
	"/assets/img/academia/temas/passo-desenho.jpg",
	"/assets/img/academia/fotos/sessao-participantes.jpg",
	"/assets/img/academia/temas/passo-medicao.jpg",
];

// As cinco áreas do catálogo, para os campos de escolha.
const areaOptions = [
	{ value: "hsse", label: "Formações técnicas / HSSE" },
	{ value: "lideranca", label: "Liderança e Gestão de Pessoas" },
	{ value: "atendimento", label: "Atendimento" },
	{ value: "gestao", label: "Gestão e negócios" },
	{ value: "tecnologia", label: "Tecnologia e literacia digital" },
];

const backgroundOptions = [
	{ value: "default", label: "Normal" },
	{ value: "muted", label: "Fundo suave" },
	{ value: "brand", label: "Cor da marca" },
];

export const blockDefinitions: BlockDef[] = [
	{
		type: "hero",
		label: "Topo da página inicial",
		description: "Promessa do site, escolha entre empresa e profissional e os três níveis.",
		icon: "ph-flag-banner",
		needs: "courses",
		fields: [
			{ name: "headline1", label: "Título (linha 1)", kind: "text", localized: true, fallbackKey: "hero.headline1" },
			{ name: "headline2", label: "Título (linha 2)", kind: "text", localized: true, fallbackKey: "hero.headline2" },
			{ name: "leadCompany", label: "Texto para empresas", kind: "textarea", localized: true, fallbackKey: "hero.leadCompany" },
			{ name: "leadPerson", label: "Texto para profissionais", kind: "textarea", localized: true, fallbackKey: "hero.leadPerson" },
			// Palco fotográfico. Antes de o visitante escolher um nível, abre com a
			// "Fotografia" (o mesmo campo de sempre) e passa por mais três fotografias
			// reais da Academia; ao escolher um nível, fica a fotografia desse nível.
			// Campos novos com valor por omissão chegam também às páginas já publicadas.
			{ name: "imageDecide", label: "Fotografia do nível Decidir", kind: "image", fallback: "/assets/img/academia/fotos/conversa-recepcao.jpg" },
			{ name: "captionDecide", label: "Legenda do nível Decidir", kind: "text", localized: true, fallbackKey: "stage.captionDecide" },
			{ name: "imageManage", label: "Fotografia do nível Gerir", kind: "image", fallback: "/assets/img/academia/fotos/sessao-participantes.jpg" },
			{ name: "captionManage", label: "Legenda do nível Gerir", kind: "text", localized: true, fallbackKey: "stage.captionManage" },
			{ name: "imageExecute", label: "Fotografia do nível Executar", kind: "image", fallback: "/assets/img/academia/fotos/formandos-certificados.jpg" },
			{ name: "captionExecute", label: "Legenda do nível Executar", kind: "text", localized: true, fallbackKey: "stage.captionExecute" },
			{ name: "image", label: "Fotografia de abertura (antes de escolher o nível)", kind: "image", fallback: "/assets/img/academia/fotos/formandos-certificados.jpg", hint: "Abre o palco; depois passam mais três fotografias da Academia." },
			{ name: "caption", label: "Legenda da fotografia", kind: "text", localized: true, fallbackKey: "hero.caption" },
			// As páginas já publicadas guardam o selo vazio: vazio usa o texto por omissão,
			// e o selo só se esconde com o interruptor.
			{ name: "seal", label: "Selo sobre a fotografia", kind: "text", localized: true, fallbackKey: "hero.seal" },
			{ name: "showSeal", label: "Mostrar o selo", kind: "boolean", fallback: true },
		],
	},
	{
		type: "about",
		label: "Sobre nós",
		description: "Fotografias, texto de apresentação e destaques (missão, visão...).",
		icon: "ph-info",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "aboutPage.eyebrow" },
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "aboutPage.title" },
			{ name: "text", label: "Texto", kind: "textarea", localized: true, fallbackKey: "aboutPage.text" },
			{ name: "image1", label: "Fotografia principal", kind: "image", fallback: "/assets/img/academia/hero-group.jpg" },
			{ name: "image2", label: "Fotografia 2", kind: "image", fallback: "/assets/img/academia/event-talk.jpg" },
			{ name: "image3", label: "Fotografia 3", kind: "image", fallback: "/assets/img/academia/formacao-tablet.jpg" },
			{
				name: "imagePosition",
				label: "Posição das fotografias",
				kind: "select",
				fallback: "left",
				options: [
					{ value: "left", label: "À esquerda do texto" },
					{ value: "right", label: "À direita do texto" },
				],
			},
			{ name: "showButton", label: "Mostrar botão", kind: "boolean", fallback: true },
			{ name: "buttonLabel", label: "Texto do botão", kind: "text", localized: true, fallbackKey: "about.cta" },
			{ name: "buttonHref", label: "Link do botão", kind: "url", fallback: "/about" },
			{ name: "showVideo", label: "Mostrar vídeo institucional", kind: "boolean", fallback: false },
		],
		lists: [
			{
				name: "items",
				label: "Destaques",
				itemLabel: "Destaque",
				max: 3,
				fields: [
					{ name: "icon", label: "Ícone", kind: "image" },
					{ name: "title", label: "Título", kind: "text", localized: true },
					{ name: "text", label: "Texto", kind: "textarea", localized: true },
				],
				defaultItems: [
					{ icon: "/assets/img/icons/about/1.svg", title: messageText("aboutPage.mission"), text: messageText("aboutPage.itemText") },
					{ icon: "/assets/img/icons/about/2.svg", title: messageText("aboutPage.vision"), text: messageText("aboutPage.itemText") },
				],
			},
		],
	},
	{
		type: "categories",
		label: "Áreas de formação",
		description: "Grelha com as áreas de formação da academia.",
		icon: "ph-squares-four",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "category.eyebrow" },
			{ name: "title1", label: "Título (linha 1)", kind: "text", localized: true, fallbackKey: "category.title1" },
			{ name: "title2", label: "Título (linha 2)", kind: "text", localized: true, fallbackKey: "category.title2" },
		],
	},
	{
		type: "courses",
		label: "Programas por área",
		description: "Lista dos programas publicados, com filtro por área.",
		icon: "ph-book-open",
		needs: "courses",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "courses.eyebrow" },
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "courses.title" },
		],
	},
	{
		type: "counter",
		label: "Números",
		description: "Faixa com até quatro números de destaque.",
		icon: "ph-chart-bar",
		fields: [],
		lists: [
			{
				name: "items",
				label: "Números",
				itemLabel: "Número",
				max: 4,
				fields: [
					{ name: "icon", label: "Ícone", kind: "image" },
					{ name: "value", label: "Número", kind: "text" },
					{ name: "suffix", label: "Sufixo", kind: "text", hint: "Ex.: +, k, %" },
					{ name: "label", label: "Legenda", kind: "text", localized: true },
				],
				defaultItems: [
					{ icon: "/assets/img/icons/counter/peoples.svg", value: "118", suffix: "k", label: messageText("counter.students") },
					{ icon: "/assets/img/icons/counter/graduate-hat.svg", value: "150", suffix: "k", label: messageText("counter.learners") },
					{ icon: "/assets/img/icons/counter/expert.svg", value: "120", suffix: "+", label: messageText("counter.instructors") },
					{ icon: "/assets/img/icons/counter/satisfaction.svg", value: "96", suffix: "%", label: messageText("counter.satisfaction") },
				],
			},
		],
	},
	{
		type: "testimonials",
		label: "Testemunhos",
		description: "Carrossel com opiniões de formandos.",
		icon: "ph-chat-circle-text",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "testimonials.eyebrow" },
			{ name: "title", label: "Título (linha 1)", kind: "text", localized: true, fallbackKey: "testimonials.title" },
			{ name: "title2", label: "Título (linha 2)", kind: "text", localized: true, fallbackKey: "testimonials.title2" },
			{ name: "rating", label: "Avaliação média", kind: "text", fallback: "4.8" },
		],
		lists: [
			{
				name: "items",
				label: "Testemunhos",
				itemLabel: "Testemunho",
				max: 12,
				fields: [
					{ name: "photo", label: "Fotografia", kind: "image" },
					{ name: "name", label: "Nome", kind: "text" },
					{ name: "role", label: "Função / origem", kind: "text", localized: true },
					{ name: "quote", label: "Testemunho", kind: "textarea", localized: true },
				],
				defaultItems: [
					{ photo: "/assets/img/academia/formador-a.jpg", name: "Nuno Baptista", role: messageText("testimonials.country"), quote: messageText("testimonials.quote") },
					{ photo: "/assets/img/academia/formador-katy.jpg", name: "Maria Fernandes", role: messageText("testimonials.country"), quote: messageText("testimonials.quote") },
					{ photo: "/assets/img/academia/formador-fernando.jpg", name: "Paulo Domingos", role: messageText("testimonials.country"), quote: messageText("testimonials.quote") },
				],
			},
		],
	},
	{
		type: "cta",
		label: "Chamadas para acção",
		description: "Um ou dois cartões coloridos com botão.",
		icon: "ph-megaphone",
		fields: [],
		lists: [
			{
				name: "cards",
				label: "Cartões",
				itemLabel: "Cartão",
				max: 2,
				fields: [
					{ name: "title", label: "Título", kind: "text", localized: true },
					{ name: "highlight", label: "Título em destaque", kind: "text", localized: true },
					{ name: "text", label: "Texto", kind: "textarea", localized: true },
					{ name: "buttonLabel", label: "Texto do botão", kind: "text", localized: true },
					{ name: "buttonHref", label: "Link do botão", kind: "url" },
					{ name: "image", label: "Imagem", kind: "image" },
					{
						name: "color",
						label: "Cor",
						kind: "select",
						fallback: "blue",
						options: [
							{ value: "blue", label: "Midnight Green" },
							{ value: "green", label: "Verde Pumangol" },
						],
					},
				],
				defaultItems: [
					{
						title: messageText("cta.free"),
						highlight: messageText("cta.freeHighlight"),
						text: messageText("cta.text"),
						buttonLabel: messageText("cta.apply"),
						buttonHref: "/contact",
						image: "/assets/img/academia/formacao-portrait.jpg",
						color: "blue",
					},
					{
						title: messageText("cta.tutor"),
						highlight: messageText("cta.tutorHighlight"),
						text: messageText("cta.text"),
						buttonLabel: messageText("cta.register"),
						buttonHref: "/catalogo",
						image: "/assets/img/cta/2.jpg",
						color: "green",
					},
				],
			},
		],
	},
	{
		type: "introStats",
		label: "Números e parceria",
		description: "Prova logo a seguir ao topo: números da Academia e parceiro.",
		icon: "ph-chart-line-up",
		fields: [
			{ name: "partnerLabel", label: "Rótulo da parceria", kind: "text", localized: true, fallbackKey: "intro.partnerLabel" },
			{ name: "partnerName", label: "Parceiro", kind: "text", localized: true, fallbackKey: "intro.partnerName" },
		],
		lists: [
			{
				name: "stats",
				label: "Números",
				itemLabel: "Número",
				max: 3,
				fields: [
					{ name: "value", label: "Número", kind: "text" },
					{ name: "suffix", label: "Sufixo", kind: "text" },
					{ name: "label", label: "Legenda", kind: "text", localized: true },
				],
				defaultItems: [
					{ value: "14", suffix: "+", label: messageText("intro.stat1") },
					{ value: "2500", suffix: "+", label: messageText("intro.stat2") },
					{ value: "45000", suffix: "+", label: messageText("intro.stat3") },
				],
			},
		],
	},
	{
		type: "featuredPrograms",
		label: "Programas em destaque",
		description: "Os programas marcados como destaque no backoffice, com separadores por nível.",
		icon: "ph-stack",
		needs: "courses",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "featured.title" },
			{ name: "allLabel", label: "Texto da ligação final", kind: "text", localized: true, fallbackKey: "featured.all" },
			{ name: "allHref", label: "Ligação final", kind: "url", fallback: "/catalogo" },
		],
	},
	{
		type: "forCompanies",
		label: "Formação à medida, em passos",
		description: "Faixa com os passos do diagnóstico à medição, na linha do trajecto.",
		icon: "ph-buildings",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "empresas.title" },
			{ name: "text", label: "Texto", kind: "textarea", localized: true, fallbackKey: "empresas.text" },
			{ name: "buttonLabel", label: "Texto do botão", kind: "text", localized: true, fallbackKey: "empresas.cta", hint: "Para esconder os botões, desligue \"Mostrar botões\"." },
			{ name: "buttonHref", label: "Link do botão", kind: "url", fallback: "lead:proposal", hint: LEAD_HINT, leadTarget: true },
			{ name: "linkLabel", label: "Botão secundário", kind: "text", localized: true, fallbackKey: "empresas.link" },
			{ name: "linkHref", label: "Link secundário", kind: "url", fallback: "/parceiros", hint: LEAD_HINT, leadTarget: true },
			{ name: "micro", label: "Promessa junto ao botão", kind: "text", localized: true, fallbackKey: "lead.promise" },
			{ name: "context", label: "Tema que segue com o pedido", kind: "text", localized: true, fallbackKey: "empresas.context" },
			{ name: "showActions", label: "Mostrar botões", kind: "boolean", fallback: true },
		],
		lists: [
			{
				name: "steps",
				label: "Passos",
				itemLabel: "Passo",
				max: 5,
				fields: [
					{ name: "title", label: "Título", kind: "text", localized: true },
					{ name: "text", label: "Texto", kind: "text", localized: true },
					{ name: "image", label: "Imagem do passo", kind: "image", hint: "Opcional. Sem imagem em nenhum passo, a faixa fica só com texto." },
				],
				defaultItems: [1, 2, 3, 4].map((n) => ({
					title: messageText("empresas.s" + n + "Title"),
					text: messageText("empresas.s" + n + "Text"),
					image: STEP_IMAGES[n - 1],
				})),
			},
		],
	},
	{
		type: "trainersHighlight",
		label: "Formadores em destaque",
		description: "Fotografia, nome e área de cada formador. No telemóvel a lista desliza.",
		icon: "ph-chalkboard-teacher",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "trainersHome.title" },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true, fallbackKey: "trainersHome.lead" },
			{ name: "buttonLabel", label: "Texto da ligação final", kind: "text", localized: true, fallbackKey: "trainersHome.cta" },
			{ name: "buttonHref", label: "Ligação final", kind: "url", fallback: "/instructors" },
			{ name: "teaches", label: "Rótulo da área", kind: "text", localized: true, fallbackKey: "trainersHome.teaches" },
		],
		lists: [
			{
				name: "items",
				label: "Formadores",
				itemLabel: "Formador",
				max: 8,
				fields: [
					{ name: "name", label: "Nome", kind: "text" },
					{ name: "role", label: "Função", kind: "textarea", localized: true, hint: "Especialidade confirmada pelo formador. Vazio = não aparece." },
					{ name: "teaches", label: "Lecciona", kind: "textarea", localized: true },
					{ name: "photo", label: "Fotografia", kind: "image" },
					{ name: "href", label: "Link", kind: "url", fallback: "/instructors" },
				],
				defaultItems: [
					{
						name: "Andreas Galsterer",
						role: messageText("trainersHome.t1Role"),
						teaches: messageText("trainersHome.t1Teaches"),
						photo: "/assets/img/academia/formador-andreas.jpg",
						href: "/instructors",
					},
					{
						name: "Katy Martilíano",
						teaches: messageText("trainersHome.t2Teaches"),
						photo: "/assets/img/academia/formador-katy.jpg",
						href: "/instructors",
					},
					{
						name: "Fernando Fallé",
						teaches: messageText("trainersHome.t3Teaches"),
						photo: "/assets/img/academia/formador-fernando.jpg",
						href: "/instructors",
					},
					{
						name: "Miguel Soares",
						teaches: messageText("trainersHome.t4Teaches"),
						photo: "/assets/img/academia/formador-miguel.jpg",
						href: "/instructors",
					},
				],
			},
		],
	},
	{
		type: "futureCta",
		label: "Fecho de página",
		description: "Assinatura do site e as duas acções principais.",
		icon: "ph-rocket-launch",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "futureCta.title" },
			{ name: "highlight", label: "Título (linha 2)", kind: "text", localized: true, fallbackKey: "futureCta.highlight" },
			{ name: "text", label: "Texto", kind: "textarea", localized: true, fallbackKey: "futureCta.text" },
			{ name: "buttonLabel", label: "Texto do botão", kind: "text", localized: true, fallbackKey: "futureCta.cta" },
			{ name: "buttonHref", label: "Link do botão", kind: "url", fallback: "lead:conversation", hint: LEAD_HINT, leadTarget: true },
			{ name: "programsLabel", label: "Botão secundário", kind: "text", localized: true, fallbackKey: "futureCta.programs" },
			{ name: "programsHref", label: "Link secundário", kind: "url", fallback: "lead:proposal", hint: LEAD_HINT, leadTarget: true },
			{ name: "micro", label: "Promessa junto ao botão", kind: "text", localized: true, fallbackKey: "lead.promise" },
			{ name: "image", label: "Fotografia de fundo", kind: "image", fallback: "/assets/img/academia/fotos/formandos-certificados.jpg" },
			{ name: "showImage", label: "Mostrar a fotografia de fundo", kind: "boolean", fallback: true },
		],
	},
	{
		type: "latestNews",
		label: "Últimas notícias",
		description: "As notícias mais recentes publicadas no backoffice.",
		icon: "ph-newspaper",
		needs: "posts",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "news.eyebrow" },
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "news.titleStart" },
			{ name: "titleHighlight", label: "Título em destaque", kind: "text", localized: true, fallbackKey: "news.titleHighlight" },
			{
				name: "count",
				label: "Quantidade",
				kind: "select",
				fallback: "6",
				options: [
					{ value: "3", label: "3 notícias" },
					{ value: "6", label: "6 notícias" },
				],
			},
			{ name: "background", label: "Fundo", kind: "select", fallback: "default", options: backgroundOptions },
		],
	},
	{
		type: "newsList",
		label: "Lista de notícias",
		description: "Todas as notícias publicadas, com filtro por categoria e botão \"carregar mais\".",
		icon: "ph-list-bullets",
		needs: "allPosts",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "news.title" },
			{ name: "showHeading", label: "Mostrar o título", kind: "boolean", fallback: true, hint: "Desligue quando a página já tem um cabeçalho." },
			{
				name: "featureFirst",
				label: "Mostrar a primeira notícia em cartão grande",
				kind: "boolean",
				fallback: true,
				hint: "As notícias marcadas como destaque aparecem primeiro; depois as mais recentes.",
			},
			{ name: "showFilters", label: "Mostrar filtro por categoria", kind: "boolean", fallback: true },
			{
				name: "pageSize",
				label: "Notícias por carregamento",
				kind: "select",
				fallback: "9",
				options: [
					{ value: "6", label: "6 notícias" },
					{ value: "9", label: "9 notícias" },
					{ value: "12", label: "12 notícias" },
				],
			},
			{ name: "buttonLabel", label: "Texto do botão final", kind: "text", localized: true, fallbackKey: "news.cta" },
			{ name: "buttonHref", label: "Link do botão final", kind: "url", fallback: "/contact" },
		],
	},
	{
		type: "companyForm",
		label: "Formulário de empresas",
		description: "Texto de apresentação e formulário de pedido de formação à medida.",
		icon: "ph-buildings",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "partners.eyebrow" },
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "partners.title" },
			{ name: "lead", label: "Texto de introdução", kind: "textarea", localized: true, fallbackKey: "partners.lead" },
			{ name: "formTitle", label: "Título do formulário", kind: "text", localized: true, fallbackKey: "partners.formTitle" },
			{ name: "formText", label: "Texto do formulário", kind: "text", localized: true, fallbackKey: "partners.formText" },
		],
		lists: [
			{
				name: "benefits",
				label: "Vantagens",
				itemLabel: "Vantagem",
				max: 6,
				fields: [{ name: "text", label: "Texto", kind: "textarea", localized: true }],
				defaultItems: [
					{ text: messageText("partners.p1") },
					{ text: messageText("partners.p2") },
					{ text: messageText("partners.p3") },
				],
			},
		],
	},	{
		type: "imageText",
		label: "Imagem e texto",
		description: "Imagem ao lado de um texto, com botão opcional.",
		icon: "ph-image-square",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true },
			{ name: "title", label: "Título", kind: "text", localized: true },
			{ name: "body", label: "Texto", kind: "richtext", localized: true },
			{ name: "image", label: "Imagem", kind: "image" },
			{
				name: "imagePosition",
				label: "Posição da imagem",
				kind: "select",
				fallback: "left",
				options: [
					{ value: "left", label: "À esquerda" },
					{ value: "right", label: "À direita" },
				],
			},
			{ name: "buttonLabel", label: "Texto do botão", kind: "text", localized: true },
			{ name: "buttonHref", label: "Link do botão", kind: "url" },
			{ name: "background", label: "Fundo", kind: "select", fallback: "default", options: backgroundOptions },
		],
	},
	{
		type: "richText",
		label: "Texto livre",
		description: "Secção de texto formatado (títulos, listas, links, imagens).",
		icon: "ph-text-align-left",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true },
			{ name: "title", label: "Título", kind: "text", localized: true },
			{ name: "body", label: "Conteúdo", kind: "richtext", localized: true },
			{
				name: "width",
				label: "Largura",
				kind: "select",
				fallback: "narrow",
				options: [
					{ value: "narrow", label: "Estreita (leitura)" },
					{ value: "wide", label: "Largura total" },
				],
			},
			{ name: "background", label: "Fundo", kind: "select", fallback: "default", options: backgroundOptions },
		],
	},
	{
		type: "pageIntro",
		label: "Cabeçalho com acções",
		description: "Título, texto de apresentação e as duas acções principais da página.",
		icon: "ph-text-h-one",
		fields: [
			{ name: "tag", label: "Etiqueta", kind: "text", localized: true },
			{ name: "title", label: "Título", kind: "text", localized: true },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true },
			{ name: "button1Label", label: "Texto do botão principal", kind: "text", localized: true },
			{ name: "button1Href", label: "Link do botão principal", kind: "url", fallback: "lead:proposal", hint: LEAD_HINT, leadTarget: true },
			{ name: "button2Label", label: "Texto do botão secundário", kind: "text", localized: true },
			{ name: "button2Href", label: "Link do botão secundário", kind: "url", fallback: "lead:conversation", hint: LEAD_HINT, leadTarget: true },
			{ name: "button1Context", label: "Tema que segue com o pedido principal", kind: "text", localized: true },
			{ name: "button2Context", label: "Tema que segue com o pedido secundário", kind: "text", localized: true },
			{ name: "micro", label: "Promessa junto ao botão", kind: "text", localized: true, fallbackKey: "lead.promise" },
			{ name: "mobileBar", label: "Barra fixa no telemóvel com a acção principal", kind: "boolean", fallback: false },
			{ name: "image", label: "Imagem", kind: "image", hint: "Opcional. Vazio = cabeçalho só com texto." },
		],
	},
	{
		type: "offers",
		label: "Formas de trabalhar connosco",
		description: "Até três cartões com ícone, texto e ligação. O primeiro pode ficar em destaque.",
		icon: "ph-squares-four",
		fields: [{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "offers.title" }],
		lists: [
			{
				name: "items",
				label: "Cartões",
				itemLabel: "Cartão",
				max: 3,
				fields: [
					{
						name: "icon",
						label: "Ícone",
						kind: "select",
						fallback: "tailored",
						options: [
							{ value: "tailored", label: "À medida" },
							{ value: "executive", label: "Programas executivos" },
							{ value: "technical", label: "Formação técnica" },
						],
					},
					{ name: "title", label: "Título", kind: "text", localized: true },
					{ name: "text", label: "Texto", kind: "textarea", localized: true },
					{ name: "linkLabel", label: "Texto da ligação", kind: "text", localized: true },
					{ name: "href", label: "Link", kind: "url", hint: LEAD_HINT, leadTarget: true },
					{ name: "highlight", label: "Cartão em destaque", kind: "boolean", fallback: false },
				],
				defaultItems: [
					{ icon: "tailored", title: messageText("offers.o1Title"), text: messageText("offers.o1Text"), linkLabel: messageText("offers.o1Link"), href: "/parceiros", highlight: true },
					{ icon: "executive", title: messageText("offers.o2Title"), text: messageText("offers.o2Text"), linkLabel: messageText("offers.o2Link"), href: "/catalogo?oferta=executiva", highlight: false },
					{ icon: "technical", title: messageText("offers.o3Title"), text: messageText("offers.o3Text"), linkLabel: messageText("offers.o3Link"), href: "/catalogo?oferta=tecnica", highlight: false },
				],
			},
		],
	},
	{
		type: "needs",
		label: "Comece pela sua necessidade",
		description: "Lista de necessidades ou áreas; cada uma abre o catálogo já filtrado.",
		icon: "ph-list-checks",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "needs.title" },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true },
			{ name: "linkLabel", label: "Ligação final", kind: "text", localized: true, fallbackKey: "needs.link", hint: "Para esconder a ligação, desligue \"Mostrar ligação final\"." },
			{ name: "linkHref", label: "Link final", kind: "url", fallback: "/orientador" },
			{ name: "showLink", label: "Mostrar ligação final", kind: "boolean", fallback: true },
		],
		lists: [
			{
				name: "items",
				label: "Necessidades",
				itemLabel: "Necessidade",
				max: 8,
				fields: [
					{
						name: "icon",
						label: "Ícone",
						kind: "select",
						fallback: "search",
						options: [
							{ value: "lideranca", label: "Liderança" },
							{ value: "hsse", label: "HSSE" },
							{ value: "atendimento", label: "Atendimento" },
							{ value: "gestao", label: "Gestão" },
							{ value: "tecnologia", label: "Tecnologia" },
							{ value: "search", label: "Lupa" },
						],
					},
					{ name: "text", label: "Texto", kind: "text", localized: true },
					{ name: "href", label: "Link", kind: "url", hint: LEAD_HINT, leadTarget: true },
				],
				defaultItems: [
					{ icon: "lideranca", text: messageText("needs.n1"), href: "/catalogo?area=lideranca" },
					{ icon: "hsse", text: messageText("needs.n2"), href: "/catalogo?area=hsse" },
					{ icon: "atendimento", text: messageText("needs.n3"), href: "/catalogo?area=atendimento" },
					{ icon: "gestao", text: messageText("needs.n4"), href: "/catalogo?area=gestao" },
					{ icon: "tecnologia", text: messageText("needs.n5"), href: "/catalogo?area=tecnologia" },
					{ icon: "search", text: messageText("needs.n6"), href: "/parceiros" },
				],
			},
		],
	},
	{
		type: "catalogMagnet",
		label: "Receber o catálogo",
		description: "Capa do catálogo, vantagens e pedido por e-mail num só campo.",
		icon: "ph-book-open-text",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "magnet.title" },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true },
			{ name: "showPoints", label: "Mostrar vantagens", kind: "boolean", fallback: true },
		],
		lists: [
			{
				name: "points",
				label: "Vantagens",
				itemLabel: "Vantagem",
				max: 4,
				fields: [{ name: "text", label: "Texto", kind: "text", localized: true }],
				defaultItems: [1, 2, 3].map((n) => ({ text: messageText("magnet.p" + n) })),
			},
		],
	},
	{
		type: "ctaPanel",
		label: "Painel de chamada à acção",
		description: "Título, texto e um botão, sobre fundo suave.",
		icon: "ph-megaphone-simple",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true },
			{ name: "buttonLabel", label: "Texto do botão", kind: "text", localized: true },
			{ name: "buttonHref", label: "Link do botão", kind: "url", fallback: "lead:conversation", hint: LEAD_HINT, leadTarget: true },
			{ name: "context", label: "Tema que segue com o pedido", kind: "text", localized: true },
			{ name: "image", label: "Imagem", kind: "image", hint: "Opcional. Vazio = painel só com texto." },
		],
	},
	{
		type: "pageBanner",
		label: "Banner de página",
		description: "Faixa de topo com o título da página e o caminho de navegação.",
		icon: "ph-rectangle",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, hint: "Vazio = nome da página." },
			{ name: "backgroundImage", label: "Imagem de fundo", kind: "image", fallback: "/assets/img/academia/hero-stage.jpg" },
		],
	},
	{
		type: "video",
		label: "Vídeo",
		description: "Capa com botão de reprodução; o vídeo do YouTube só carrega depois do clique. Pode ter ao lado o essencial em texto.",
		icon: "ph-video",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "video.title" },
			{
				name: "youtube",
				label: "Link ou código do YouTube",
				kind: "text",
				fallback: "Z8PMsGDGL5U",
				hint: "Ex.: https://www.youtube.com/watch?v=XXXXXXXXXXX",
			},
			{
				name: "poster",
				label: "Imagem de capa",
				kind: "image",
				fallback: "/assets/img/about/sala-formacao.jpg",
				hint: "Mostrada antes de o visitante carregar no botão de reprodução.",
			},
			{ name: "sideTitle", label: "Frase antes dos pontos", kind: "text", localized: true, fallbackKey: "video.sideTitle" },
		],
		lists: [
			{
				name: "points",
				label: "O essencial em texto",
				itemLabel: "Ponto",
				max: 5,
				fields: [{ name: "text", label: "Texto", kind: "textarea", localized: true }],
				defaultItems: [],
			},
		],
	},
	{
		type: "features",
		label: "Destaques em carrossel",
		description: "Cartões com ícone, título e texto que deslizam automaticamente.",
		icon: "ph-cards",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true },
			{ name: "title", label: "Título", kind: "text", localized: true },
			{ name: "linkLabel", label: "Texto do link dos cartões", kind: "text", localized: true, fallbackKey: "features.learnMore" },
		],
		lists: [
			{
				name: "items",
				label: "Cartões",
				itemLabel: "Cartão",
				max: 12,
				fields: [
					{ name: "icon", label: "Ícone", kind: "image" },
					{ name: "title", label: "Título", kind: "text", localized: true },
					{ name: "text", label: "Texto", kind: "textarea", localized: true },
					{ name: "href", label: "Link (opcional)", kind: "url" },
				],
				defaultItems: [
					{ icon: "/assets/img/icons/features/clock.svg", title: messageText("features.why"), text: messageText("features.desc") },
					{ icon: "/assets/img/icons/features/certificate.svg", title: messageText("features.cert"), text: messageText("features.desc") },
					{ icon: "/assets/img/icons/features/graduation-hat.svg", title: messageText("features.admission"), text: messageText("features.desc") },
					{ icon: "/assets/img/icons/features/teacher.svg", title: messageText("features.lecturers"), text: messageText("features.desc") },
				],
			},
		],
	},
	{
		type: "catalog",
		label: "Catálogo de programas",
		description: "Todos os programas publicados, com pesquisa e filtros por oferta, nível e área.",
		icon: "ph-magnifying-glass",
		needs: "courses",
		fields: [
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "catalog.title" },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true, fallbackKey: "catalog.lead" },
			{ name: "showSearch", label: "Mostrar pesquisa", kind: "boolean", fallback: true },
			{ name: "showFilters", label: "Mostrar filtros (oferta, nível e área)", kind: "boolean", fallback: true },
		],
	},
	{
		type: "faq",
		label: "Perguntas frequentes",
		description: "Perguntas e respostas em acordeão.",
		icon: "ph-question",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true },
			{ name: "title", label: "Título", kind: "text", localized: true },
			{ name: "background", label: "Fundo", kind: "select", fallback: "default", options: backgroundOptions },
		],
		lists: [
			{
				name: "items",
				label: "Perguntas",
				itemLabel: "Pergunta",
				max: 20,
				fields: [
					{ name: "question", label: "Pergunta", kind: "text", localized: true },
					{ name: "answer", label: "Resposta", kind: "textarea", localized: true },
				],
				defaultItems: [1, 2, 3, 4, 5].map((n) => ({
					question: messageText(`faq.q${n}`),
					answer: messageText(`faq.a${n}`),
				})),
			},
		],
	},
	{
		type: "logos",
		label: "Logótipos",
		description: "Faixa de logótipos de parceiros ou clientes, com link opcional.",
		icon: "ph-handshake",
		fields: [
			{ name: "eyebrow", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "partners.eyebrow" },
			{ name: "title", label: "Título", kind: "text", localized: true },
			{ name: "grayscale", label: "Logótipos a cinzento (cor ao passar o rato)", kind: "boolean", fallback: true },
			{ name: "background", label: "Fundo", kind: "select", fallback: "default", options: backgroundOptions },
		],
		lists: [
			{
				name: "items",
				label: "Logótipos",
				itemLabel: "Logótipo",
				max: 24,
				fields: [
					{ name: "image", label: "Imagem", kind: "image" },
					{ name: "name", label: "Nome", kind: "text" },
					{ name: "href", label: "Link (opcional)", kind: "url" },
				],
				defaultItems: [],
			},
		],
	},
	{
		type: "journey",
		label: "O seu percurso",
		description: "As situações do visitante (empresa ou profissional) e o percurso de três passos de cada uma.",
		icon: "ph-path",
		fields: [
			{ name: "kicker", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "journey.kicker" },
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "journey.title" },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true, fallbackKey: "journey.lead" },
		],
	},
	{
		type: "areasShowcase",
		label: "Montra de áreas",
		description: "As cinco áreas de formação com imagem, descrição e programas de cada uma.",
		icon: "ph-squares-four",
		needs: "courses",
		fields: [
			{ name: "kicker", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "areasShow.kicker" },
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "needs.title" },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true, fallbackKey: "areasShow.lead" },
			{ name: "showGuide", label: "Mostrar as ligações finais (diagnóstico e orientador)", kind: "boolean", fallback: true },
		],
		lists: [
			{
				name: "items",
				label: "Áreas",
				itemLabel: "Área",
				max: 5,
				fields: [
					{ name: "need", label: "Necessidade (frase do visitante)", kind: "text", localized: true },
					{ name: "area", label: "Área do catálogo", kind: "select", fallback: "lideranca", options: areaOptions },
					{ name: "text", label: "Descrição", kind: "textarea", localized: true },
					{ name: "image", label: "Imagem", kind: "image", hint: "Vazio = imagem padrão da área." },
				],
				// A primeira área abre por omissão.
				defaultItems: [
					{ need: messageText("needs.n1"), area: "lideranca", text: messageText("areasShow.desc.lideranca") },
					{ need: messageText("needs.n2"), area: "hsse", text: messageText("areasShow.desc.hsse") },
					{ need: messageText("needs.n3"), area: "atendimento", text: messageText("areasShow.desc.atendimento") },
					{ need: messageText("needs.n4"), area: "gestao", text: messageText("areasShow.desc.gestao") },
					{ need: messageText("needs.n5"), area: "tecnologia", text: messageText("areasShow.desc.tecnologia") },
				],
			},
		],
	},
	{
		type: "gallery",
		label: "Galeria de fotografias",
		description: "Faixa de fotografias da Academia com legenda; cada uma amplia ao clicar.",
		icon: "ph-images",
		fields: [
			{ name: "kicker", label: "Frase de topo", kind: "text", localized: true, fallbackKey: "gallery.kicker" },
			{ name: "title", label: "Título", kind: "text", localized: true, fallbackKey: "gallery.title" },
			{ name: "lead", label: "Texto", kind: "textarea", localized: true, fallbackKey: "gallery.lead" },
			{
				name: "variant",
				label: "Disposição",
				kind: "select",
				fallback: "strip",
				options: [
					{ value: "strip", label: "Faixa que desliza" },
					{ value: "mosaic", label: "Mosaico" },
				],
			},
		],
		lists: [
			{
				name: "items",
				label: "Fotografias",
				itemLabel: "Fotografia",
				max: 12,
				fields: [
					{ name: "caption", label: "Legenda", kind: "text", localized: true },
					{ name: "image", label: "Fotografia", kind: "image" },
				],
				defaultItems: [
					{ caption: messageText("gallery.c1"), image: "/assets/img/about/edificio-talatona.jpg" },
					{ caption: messageText("gallery.c2"), image: "/assets/img/about/recepcao.jpg" },
					{ caption: messageText("gallery.c3"), image: "/assets/img/about/sala-formacao.jpg" },
					{ caption: messageText("gallery.c4"), image: "/assets/img/academia/fotos/sessao-participantes.jpg" },
					{ caption: messageText("gallery.c5"), image: "/assets/img/academia/fotos/sessao-conversa.jpg" },
					{ caption: messageText("gallery.c6"), image: "/assets/img/academia/fotos/formandos-certificados.jpg" },
					{ caption: messageText("gallery.c7"), image: "/assets/img/academia/fotos/grupo-escadas.jpg" },
					{ caption: messageText("gallery.c8"), image: "/assets/img/academia/hero-stage.jpg" },
				],
			},
		],
	},
];

export const blockDefinitionMap = new Map(blockDefinitions.map((def) => [def.type, def]));

// Grupos da janela "Adicionar bloco".
export const paletteGroups: { label: string; types: string[] }[] = [
	{ label: "Topo da página", types: ["hero", "pageIntro", "pageBanner"] },
	{ label: "Apresentação", types: ["introStats", "journey", "offers", "needs", "areasShowcase", "gallery", "about", "imageText", "richText", "video", "features"] },
	{ label: "Programas e notícias", types: ["featuredPrograms", "courses", "catalog", "categories", "trainersHighlight", "latestNews", "newsList"] },
	{ label: "Confiança e conversão", types: ["forCompanies", "catalogMagnet", "ctaPanel", "futureCta", "counter", "testimonials", "logos", "faq", "cta", "companyForm"] },
];

type EditablePage = {
	title: string;
	path: string;
	// Chave de messages.ts (pages.*) usada no banner quando o título fica vazio.
	pageKey: string;
	// Blocos sugeridos primeiro na janela "Adicionar bloco".
	suggested: string[];
	// Layout usado enquanto a página nunca foi publicada no backoffice.
	defaultBlocks: PageBlock[];
};

export type EditablePageSlug = "home" | "about" | "courses" | "news" | "partners";

// Páginas que o backoffice pode editar.
export const editablePages: Record<EditablePageSlug, EditablePage> = {
	about: {
		title: "Sobre",
		path: "/about",
		pageKey: "about",
		suggested: ["counter", "testimonials", "imageText", "logos", "cta"],
		defaultBlocks: [
			{ id: "default-video", type: "video", data: {} },
			{ id: "default-about", type: "about", data: { showButton: false } },
			{ id: "default-features", type: "features", data: {} },
		],
	},
	partners: {
		title: "Parceiros e empresas",
		path: "/parceiros",
		pageKey: "partners",
		suggested: ["forCompanies", "ctaPanel", "needs", "faq", "logos", "testimonials"],
		defaultBlocks: [
			{
				id: "default-intro",
				type: "pageIntro",
				data: {
					tag: messageText("companies.tag"),
					title: messageText("companies.title"),
					lead: messageText("companies.lead"),
					button1Label: messageText("lead.proposal.title"),
					button1Href: "lead:proposal",
					button2Label: messageText("companies.diagnosticCta"),
					button2Href: "lead:conversation",
					button1Context: messageText("companies.tag"),
					button2Context: messageText("companies.diagnosticContext"),
					mobileBar: true,
					image: "/assets/img/academia/fotos/sessao-conversa.jpg",
				},
			},
			{
				id: "default-steps",
				type: "forCompanies",
				data: { title: messageText("companies.howTitle"), showActions: false },
			},
			{
				id: "default-diagnostic",
				type: "ctaPanel",
				data: {
					image: "/assets/img/academia/temas/lideranca-b.jpg",
					title: messageText("companies.diagnosticTitle"),
					lead: messageText("companies.diagnosticLead"),
					buttonLabel: messageText("companies.diagnosticCta"),
					buttonHref: "lead:conversation",
					context: messageText("companies.diagnosticContext"),
				},
			},
			{
				id: "default-areas",
				type: "needs",
				data: {
					title: messageText("companies.areasTitle"),
					showLink: false,
					items: [
						{ icon: "hsse", text: messageText("areas.hsse.name"), href: "/catalogo?area=hsse" },
						{ icon: "lideranca", text: messageText("areas.lideranca.name"), href: "/catalogo?area=lideranca" },
						{ icon: "atendimento", text: messageText("areas.atendimento.name"), href: "/catalogo?area=atendimento" },
						{ icon: "gestao", text: messageText("areas.gestao.name"), href: "/catalogo?area=gestao" },
						{ icon: "tecnologia", text: messageText("areas.tecnologia.name"), href: "/catalogo?area=tecnologia" },
					],
				},
			},
			{
				id: "default-faq",
				type: "faq",
				data: {
					title: messageText("companies.faqTitle"),
					items: [1, 2, 3, 4].map((n) => ({
						question: messageText("companies.q" + n),
						answer: messageText("companies.a" + n),
					})),
				},
			},
		],
	},
	news: {
		title: "Notícias",
		path: "/noticias",
		pageKey: "news",
		suggested: ["catalogMagnet", "ctaPanel", "imageText", "richText", "faq"],
		defaultBlocks: [
			{
				id: "default-intro",
				type: "pageIntro",
				data: { title: messageText("knowledge.title"), lead: messageText("knowledge.lead") },
			},
			{ id: "default-news", type: "newsList", data: { showHeading: false } },
			{
				id: "default-magnet",
				type: "catalogMagnet",
				data: { title: messageText("magnet.catalogTitle"), lead: messageText("magnet.catalogLead"), showPoints: false },
			},
		],
	},
	courses: {
		title: "Catálogo de programas",
		path: "/catalogo",
		pageKey: "courses",
		suggested: ["catalogMagnet", "faq", "ctaPanel", "testimonials", "logos"],
		defaultBlocks: [
			{ id: "default-catalog", type: "catalog", data: {} },
			{
				id: "default-magnet",
				type: "catalogMagnet",
				data: { title: messageText("magnet.catalogTitle"), lead: messageText("magnet.catalogLead"), showPoints: false },
			},
		],
	},
	home: {
		pageKey: "home",
		suggested: ["journey", "areasShowcase", "gallery", "latestNews", "offers", "needs", "featuredPrograms", "forCompanies", "catalogMagnet", "faq"],
		title: "Página inicial",
		path: "/",
		defaultBlocks: [
			{ id: "default-hero", type: "hero", data: {} },
			{ id: "default-intro", type: "introStats", data: {} },
			{ id: "default-journey", type: "journey", data: {} },
			{ id: "default-offers", type: "offers", data: {} },
			// A montra de áreas usa as frases de "Comece pela sua necessidade".
			{ id: "default-areas", type: "areasShowcase", data: {} },
			{ id: "default-featured", type: "featuredPrograms", data: {} },
			{ id: "default-empresas", type: "forCompanies", data: {} },
			{ id: "default-trainers", type: "trainersHighlight", data: {} },
			{ id: "default-gallery", type: "gallery", data: {} },
			{ id: "default-news", type: "latestNews", data: { count: "3" } },
			{
				id: "default-video",
				type: "video",
				data: {
					title: messageText("video.homeTitle"),
					points: [1, 2, 3].map((n) => ({ text: messageText("video.point" + n) })),
				},
			},
			{ id: "default-magnet", type: "catalogMagnet", data: {} },
			{ id: "default-faq", type: "faq", data: { title: messageText("faq.title") } },
			{ id: "default-future", type: "futureCta", data: {} },
		],
	},
};

export function isEditablePage(slug: string): slug is EditablePageSlug {
	return Object.hasOwn(editablePages, slug);
}

// ---------- Validação (servidor) ----------

const MAX_BLOCKS = 40;
const MAX_TEXT = 300;
const MAX_TEXTAREA = 4000;

// lead:<acção> só é aceite nos campos marcados com leadTarget: os outros blocos
// mostram o valor num link normal, que o browser não sabe abrir.
function isSafeLink(value: string, allowLead: boolean) {
	if (value.startsWith("lead:")) return allowLead && isLeadKind(value.slice(5));
	return (
		value === "" ||
		value.startsWith("/") ||
		value.startsWith("#") ||
		/^(https?:|mailto:|tel:)/i.test(value)
	);
}

function invalidLinkMessage(field: FieldDef, url: string) {
	if (!/^lead:/i.test(url)) return `Link inválido em "${field.label}".`;
	return field.leadTarget
		? `Pedido desconhecido em "${field.label}": use lead:proposal, lead:conversation ou lead:catalogue.`
		: `"${field.label}" não abre pedidos: indique um link (/pagina ou https://...).`;
}

function isSafeImage(value: string) {
	return value === "" || value.startsWith("/") || /^https:\/\//i.test(value);
}

function cleanString(value: unknown, max: number) {
	return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanField(field: FieldDef, value: unknown): BlockValue | undefined {
	const max = field.kind === "textarea" ? MAX_TEXTAREA : MAX_TEXT;

	switch (field.kind) {
		case "text":
		case "textarea": {
			if (field.localized) {
				const source = (value ?? {}) as Partial<Localized>;
				return { pt: cleanString(source.pt, max), en: cleanString(source.en, max) };
			}
			return cleanString(value, max);
		}
		case "richtext": {
			const source = (value ?? {}) as { pt?: unknown; en?: unknown };
			const pt = source.pt ?? null;
			const en = source.en ?? null;
			if (!isValidRichText(pt as never) || !isValidRichText(en as never)) {
				throw new Error(`Conteúdo inválido em "${field.label}".`);
			}
			return { pt, en } as BlockValue;
		}
		case "image": {
			const url = cleanString(value, 1000);
			if (!isSafeImage(url)) throw new Error(`Imagem inválida em "${field.label}".`);
			return url;
		}
		case "url": {
			const url = cleanString(value, 1000);
			if (!isSafeLink(url, field.leadTarget === true)) throw new Error(invalidLinkMessage(field, url));
			return url;
		}
		case "select": {
			const option = cleanString(value, 60);
			if (!option) return undefined;
			if (!field.options?.some((item) => item.value === option)) {
				throw new Error(`Opção inválida em "${field.label}".`);
			}
			return option;
		}
		case "boolean":
			return typeof value === "boolean" ? value : undefined;
	}
}

function cleanRecord(fields: FieldDef[], source: Record<string, unknown>) {
	const result: Record<string, BlockValue> = {};
	for (const field of fields) {
		const value = cleanField(field, source[field.name]);
		if (value !== undefined) result[field.name] = value;
	}
	return result;
}

// Mantém apenas blocos, campos e valores conhecidos. Lança Error com mensagem para o utilizador.
export function sanitizeBlocks(input: unknown): PageBlock[] {
	if (!Array.isArray(input)) throw new Error("Formato de blocos inválido.");
	if (input.length > MAX_BLOCKS) throw new Error(`Máximo de ${MAX_BLOCKS} blocos por página.`);

	const ids = new Set<string>();
	const anchors = new Set<string>();
	return input.map((raw) => {
		const block = (raw ?? {}) as Partial<PageBlock>;
		const def = blockDefinitionMap.get(String(block.type));
		if (!def) throw new Error("Tipo de bloco desconhecido.");

		const id = cleanString(block.id, 64);
		if (!id || ids.has(id)) throw new Error("Identificador de bloco inválido.");
		ids.add(id);

		const source = (block.data ?? {}) as Record<string, unknown>;
		const data = cleanRecord(def.fields, source);

		for (const list of def.lists ?? []) {
			const items = source[list.name];
			if (items === undefined) continue;
			if (!Array.isArray(items) || items.length > list.max) {
				throw new Error(`"${list.label}" aceita no máximo ${list.max} itens.`);
			}
			data[list.name] = items.map((item) =>
				cleanRecord(list.fields, (item ?? {}) as Record<string, unknown>)
			);
		}

		const rawSettings = (block.settings ?? {}) as Record<string, unknown>;
		const settings: PageBlockSettings = {};
		if (rawSettings.hideOn === "mobile" || rawSettings.hideOn === "desktop") {
			settings.hideOn = rawSettings.hideOn;
		}
		const anchor = cleanString(rawSettings.anchor, 60);
		if (anchor) {
			if (!ANCHOR_PATTERN.test(anchor)) {
				throw new Error(`Âncora inválida em "${def.label}": use letras minúsculas, números e hífens.`);
			}
			if (RESERVED_ANCHORS.has(anchor)) {
				throw new Error(`A âncora "${anchor}" é usada pelo próprio site (em "${def.label}"): escolha outro nome.`);
			}
			if (anchors.has(anchor)) throw new Error(`A âncora "${anchor}" está repetida.`);
			anchors.add(anchor);
			settings.anchor = anchor;
		}

		return { id, type: def.type, hidden: block.hidden === true, settings, data };
	});
}

export const ANCHOR_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Ids que as secções do site já usam (e para onde apontam os passos dos
// percursos): uma âncora definida no backoffice não os pode repetir.
export const RESERVED_ANCHORS = new Set([
	"areas",
	"percurso",
	"galeria",
	"necessidades",
	"empresas",
	"noticias",
	"catalogo",
	"pedido",
	"intro",
	"destaque",
	"formadores",
	"conteudo",
]);

export const editablePageOrder: EditablePageSlug[] = ["home", "about", "courses", "news", "partners"];

// Extrai o id do YouTube de um link (watch, youtu.be, embed, shorts) ou aceita o próprio id.
export function youtubeId(value: string) {
	const input = value.trim();
	if (/^[\w-]{11}$/.test(input)) return input;
	const match = input.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/);
	return match ? match[1] : null;
}

// ---------- Leitura de valores (site e editor) ----------

export function isLocalized(value: unknown): value is Localized {
	return (
		typeof value === "object" &&
		value !== null &&
		!Array.isArray(value) &&
		"pt" in value &&
		(typeof (value as Localized).pt === "string" || typeof (value as Localized).en === "string")
	);
}

export function localizedText(value: unknown, locale: "pt" | "en") {
	if (typeof value === "string") return value;
	if (!isLocalized(value)) return "";
	return value[locale]?.trim() ? value[locale] : value.pt ?? "";
}
