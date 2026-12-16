import type { AreaSlug } from "@/lib/programme-meta";

// Registo único das imagens do site público.
//
// "real": fotografia da Academia (instalações, sessões, eventos).
// "ilustrativa": imagem gerada para um tema que ainda não tem fotografia real.
// Entra nos mesmos formatos e é substituída logo que exista fotografia: basta
// trocar o ficheiro (ou a entrada) aqui. A lista das geradas, com o pedido que
// as originou, está em docs/imagens.md.
//
// Os componentes não escrevem caminhos de imagem: importam daqui.
//
// Regras:
// - Uma fotografia real mostra o que a legenda diz e nunca leva um perfil, um
//   cargo ou uma citação por cima (não é um testemunho).
// - Uma imagem ilustrativa ilustra um tema: nunca um lugar, uma data, um evento,
//   uma empresa ou uma pessoa com nome. Sem logótipos, fardas ou postos que se
//   possam ler como operação da Pumangol.
// - A capa de um programa é só desse programa: nenhuma imagem serve dois.
// - "A Academia", "Contactos", a galeria e a cronologia só usam fotografias reais.

export type Picture = {
	src: string;
	width: number;
	height: number;
	alt: { pt: string; en: string };
	kind: "real" | "ilustrativa";
	// object-position para os recortes; por omissão, o centro.
	focus?: string;
};

const real = (
	src: string,
	width: number,
	height: number,
	pt: string,
	en: string,
	focus?: string
): Picture => ({ src, width, height, alt: { pt, en }, kind: "real", ...(focus ? { focus } : {}) });

const tema = (
	file: string,
	width: number,
	height: number,
	pt: string,
	en: string,
	focus?: string
): Picture => ({
	src: `/assets/img/academia/temas/${file}.jpg`,
	width,
	height,
	alt: { pt, en },
	kind: "ilustrativa",
	...(focus ? { focus } : {}),
});

const FOTOS = "/assets/img/academia/fotos";

// ---------- Fotografias reais ----------
export const fotos = {
	edificio: real(
		"/assets/img/about/edificio-talatona.jpg",
		1080,
		1080,
		"Fachada da Academia Pumangol em Talatona, com o logótipo na parede",
		"Front of the Academia Pumangol building in Talatona, with the logo on the wall"
	),
	recepcao: real(
		"/assets/img/about/recepcao.jpg",
		1080,
		1080,
		"Recepção da Academia, com duas poltronas vermelhas",
		"The Academy's reception, with two red armchairs"
	),
	sala: real(
		"/assets/img/about/sala-formacao.jpg",
		1080,
		1080,
		"Sala de formação da Academia, com cadeiras de palmatória",
		"A training room at the Academy, with tablet-arm chairs"
	),
	sessao: real(
		`${FOTOS}/sessao-participantes.jpg`,
		2400,
		1920,
		"Participantes a tomar notas numa sessão de formação",
		"Participants taking notes during a training session",
		"45% 40%"
	),
	sessaoConversa: real(
		`${FOTOS}/sessao-conversa.jpg`,
		2400,
		1920,
		"Dois participantes a discutir um exercício durante a sessão",
		"Two participants discussing an exercise during the session",
		"50% 35%"
	),
	certificados: real(
		`${FOTOS}/formandos-certificados.jpg`,
		2400,
		1920,
		"Formandos com os certificados na mão, em frente à Academia",
		"Trainees holding their certificates in front of the Academy",
		"50% 52%"
	),
	turma: real(
		`${FOTOS}/grupo-escadas.jpg`,
		2400,
		1920,
		"Turma reunida nas escadas da Academia",
		"A class gathered on the Academy's steps",
		"50% 45%"
	),
	conversa: real(
		`${FOTOS}/conversa-recepcao.jpg`,
		2400,
		1920,
		"Duas pessoas em conversa no intervalo de um programa",
		"Two people talking during a programme break",
		"36% 38%"
	),
	intervalo: real(
		`${FOTOS}/conversa-evento.jpg`,
		2400,
		1920,
		"Três participantes em conversa num intervalo",
		"Three participants talking during a break",
		"50% 35%"
	),
	participantePortatil: real(
		`${FOTOS}/participante-portatil.jpg`,
		1800,
		2250,
		"Participante com um computador portátil, a sorrir",
		"A participant holding a laptop, smiling",
		"55% 30%"
	),
	participantePlateia: real(
		`${FOTOS}/participante-plateia.jpg`,
		1686,
		2108,
		"Participante atenta na plateia",
		"A participant listening in the audience",
		"50% 28%"
	),
	painelNova: real(
		`${FOTOS}/formador-nadim-painel.jpg`,
		2400,
		1920,
		"Orador junto ao painel da conferência «Liderar em tempos de mudança permanente»",
		"A speaker beside the backdrop of the conference “Leading in times of permanent change”",
		"70% 40%"
	),
	palco: real(
		"/assets/img/academia/hero-stage.jpg",
		1008,
		1055,
		"Orador em palco na conferência «Liderar em tempos de mudança permanente»",
		"A speaker on stage at the conference “Leading in times of permanent change”",
		"60% 50%"
	),
	grupoNova: real(
		"/assets/img/academia/hero-group.jpg",
		1382,
		768,
		"Oradores e organização em frente ao painel da Academia Pumangol e da NOVA SBE Executive Education",
		"Speakers and organisers in front of the Academia Pumangol and NOVA SBE Executive Education backdrop"
	),
	plateia: real(
		"/assets/img/academia/event-audience.jpg",
		1080,
		440,
		"Plateia atenta durante uma conferência",
		"An attentive audience during a conference"
	),
} as const;

export type FotoKey = keyof typeof fotos;

// ---------- Imagens ilustrativas por área (três por área) ----------
export const temas: Record<AreaSlug, readonly Picture[]> = {
	hsse: [
		tema(
			"hsse-a",
			1216,
			832,
			"Formador de colete reflector a explicar um procedimento a três trabalhadores, junto a tanques de armazenagem",
			"An instructor in a high-visibility vest explaining a procedure to three workers beside storage tanks",
			"45% 40%"
		),
		tema(
			"hsse-b",
			1216,
			832,
			"Formando a apontar um extintor a um fogo de treino, com o formador ao lado",
			"A trainee aiming a fire extinguisher at a training fire, with the instructor beside him",
			"40% 50%"
		),
		tema(
			"hsse-c",
			1216,
			832,
			"Supervisor de capacete a preencher uma lista de verificação",
			"A supervisor in a hard hat filling in a checklist",
			"70% 45%"
		),
	],
	lideranca: [
		tema(
			"lideranca-a",
			1216,
			832,
			"Gestora a conduzir uma reunião de equipa junto a uma parede com notas",
			"A manager leading a team meeting beside a wall of notes",
			"48% 40%"
		),
		tema(
			"lideranca-b",
			1216,
			832,
			"Dois gestores numa conversa de acompanhamento, com cadernos abertos",
			"Two managers in a mentoring conversation, notebooks open",
			"45% 40%"
		),
		tema(
			"lideranca-c",
			1216,
			832,
			"Responsável a falar para a equipa de direcção, de pé, junto a um quadro",
			"A senior manager standing and speaking to the leadership team by a board",
			"55% 40%"
		),
	],
	atendimento: [
		tema(
			"atendimento-c",
			1216,
			832,
			"Dois formandos a treinar uma conversa com um cliente, com a formadora a observar",
			"Two trainees practising a customer conversation while the trainer watches",
			"50% 40%"
		),
		tema(
			"atendimento-b",
			1216,
			832,
			"Operador de loja a entregar um saco a uma cliente ao balcão",
			"A shop assistant handing a bag to a customer at the counter",
			"50% 42%"
		),
	],
	gestao: [
		tema(
			"gestao-a",
			1216,
			832,
			"Dois gestores a analisar gráficos impressos numa secretária",
			"Two managers reviewing printed charts at a desk",
			"50% 35%"
		),
		tema(
			"gestao-b",
			1216,
			832,
			"Mãos a apontar para gráficos de barras impressos numa mesa de reunião",
			"Hands pointing at printed bar charts on a meeting table"
		),
		tema(
			"gestao-c",
			1216,
			832,
			"Gestora a apresentar resultados num quadro de folhas com um gráfico de barras",
			"A manager presenting results on a flip chart with a bar chart",
			"55% 40%"
		),
	],
	tecnologia: [
		tema(
			"tecnologia-a",
			1216,
			832,
			"Técnico de operações a usar um tablet numa sala de controlo",
			"An operations technician using a tablet in a control room",
			"55% 40%"
		),
		tema(
			"tecnologia-b",
			1216,
			832,
			"Formanda a trabalhar num computador portátil numa sala de formação",
			"A trainee working on a laptop in a training room",
			"58% 38%"
		),
		tema(
			"tecnologia-c",
			1216,
			832,
			"Mãos a usar um tablet com caneta, ao lado de um portátil",
			"Hands using a tablet with a stylus beside a laptop"
		),
	],
};

// Imagem de cada área na montra "Comece pela sua necessidade".
export const montra: Record<AreaSlug, Picture> = {
	hsse: temas.hsse[0],
	lideranca: temas.lideranca[0],
	atendimento: temas.atendimento[0],
	gestao: temas.gestao[2],
	tecnologia: temas.tecnologia[0],
};

// ---------- Os quatro passos da formação à medida ----------
export const passos: readonly Picture[] = [
	tema(
		"passo-diagnostico",
		1216,
		832,
		"Consultor a tomar notas durante uma conversa com um director",
		"A consultant taking notes during a conversation with a director",
		"60% 40%"
	),
	tema(
		"passo-desenho",
		1216,
		832,
		"Mãos a ordenar cartões de cor numa linha de tempo sobre a mesa",
		"Hands arranging coloured cards into a timeline on a table"
	),
	fotos.sessao,
	tema(
		"passo-medicao",
		1216,
		832,
		"Gestor e consultor a analisar resultados num tablet",
		"A manager and a consultant reviewing results on a tablet",
		"50% 35%"
	),
];

// ---------- Retratos das situações (personas) ----------
// As chaves são os ids de app/components/journey/journeys.ts. Só imagens
// ilustrativas: o retrato de uma pessoa real nunca leva um perfil por cima.
export type PersonaKey = "need" | "diagnostic" | "compare" | "approve" | "executive" | "technical";
export const personas: Record<PersonaKey, Picture> = {
	need: tema(
		"persona-empresa",
		896,
		1152,
		"Directora de braços cruzados, confiante, com a equipa a trabalhar ao fundo",
		"A director with her arms crossed, confident, with her team working behind her",
		"50% 25%"
	),
	diagnostic: tema(
		"persona-diagnostico",
		896,
		1152,
		"Administrador pensativo, sentado a uma mesa de reuniões com um caderno",
		"A thoughtful board member seated at a meeting table with a notebook",
		"45% 25%"
	),
	compare: tema(
		"persona-rh",
		896,
		1152,
		"Responsável de recursos humanos a comparar duas brochuras à secretária",
		"A human resources officer comparing two brochures at her desk",
		"70% 25%"
	),
	approve: tema(
		"persona-aprova",
		896,
		1152,
		"Administrador a ler uma proposta à secretária",
		"A director reading a proposal at his desk",
		"50% 30%"
	),
	executive: tema(
		"persona-executivo",
		896,
		1152,
		"Executivo de casaco azul, com um caderno na mão, a chegar a uma sala de formação",
		"An executive in a blue blazer, notebook in hand, arriving at a training room",
		"52% 22%"
	),
	technical: tema(
		"persona-profissional",
		896,
		1152,
		"Técnico de fato-macaco, com o capacete debaixo do braço, a sorrir",
		"A technician in coveralls, hard hat under his arm, smiling",
		"50% 25%"
	),
};

// ---------- Assistente virtual ----------
// Retrato gerado: não é a fotografia de ninguém. O assistente apresenta-se
// sempre como assistente virtual.
const ASSISTENTE = "/assets/img/academia/assistente";
export const assistente = {
	rosto: {
		src: `${ASSISTENTE}/rosto.jpg`,
		width: 360,
		height: 360,
		alt: { pt: "Retrato do assistente virtual da Academia", en: "Portrait of the Academy's virtual assistant" },
		kind: "ilustrativa",
	},
	retrato: {
		src: `${ASSISTENTE}/retrato.jpg`,
		width: 1024,
		height: 1024,
		alt: {
			pt: "Assistente virtual da Academia, de fato, com as mãos abertas num gesto de acolhimento",
			en: "The Academy's virtual assistant, in a suit, hands open in a welcoming gesture",
		},
		kind: "ilustrativa",
		focus: "50% 20%",
	},
} as const satisfies Record<string, Picture>;

// ---------- Imagem própria de cada programa ----------
// Chave: slug do programa. Cada imagem mostra o tema desse programa e não serve
// mais nenhum (a função verificar-blocos confirma-o). Um programa sem entrada
// fica com a capa gráfica da área, nunca com a imagem de outro programa.
const prog = (slug: string, pt: string, en: string, focus?: string): Picture => ({
	src: `/assets/img/academia/programas/${slug}.jpg`,
	width: 1344,
	height: 768,
	alt: { pt, en },
	kind: "ilustrativa",
	...(focus ? { focus } : {}),
});

export const programas: Record<string, Picture> = {
	hsst: temas.hsse[2],
	"prevencao-incendios": temas.hsse[1],
	"primeiros-socorros-i": prog(
		"primeiros-socorros-i",
		"Formando a praticar compressões torácicas num manequim de reanimação, com o formador ao lado",
		"A trainee practising chest compressions on a resuscitation manikin, with the instructor beside him",
		"50% 55%"
	),
	"primeiros-socorros-ii": prog(
		"primeiros-socorros-ii",
		"Dois formandos a ligar o antebraço de um colega, com uma caixa de primeiros socorros aberta",
		"Two trainees bandaging a colleague's forearm, with an open first aid kit",
		"50% 50%"
	),
	"primeiros-socorros-iii": prog(
		"primeiros-socorros-iii",
		"Formando a colocar um colega em posição lateral de segurança num tapete de treino",
		"A trainee placing a colleague in the recovery position on a training mat",
		"60% 55%"
	),
	hazmat: prog(
		"hazmat",
		"Técnico de fato de protecção e viseira a inspeccionar bidões selados num armazém",
		"A technician in protective coveralls and a face shield inspecting sealed drums in a store",
		"62% 35%"
	),
	"transporte-hazmat": prog(
		"transporte-hazmat",
		"Motorista de colete reflector e capacete a fazer a inspecção de segurança de um camião-cisterna",
		"A driver in a high-visibility vest and hard hat doing a safety check of a tanker truck",
		"45% 50%"
	),
	"conducao-defensiva": prog(
		"conducao-defensiva",
		"Motorista de colete reflector ao volante de um camião, com o cinto posto",
		"A driver in a high-visibility vest at the wheel of a truck, seat belt on",
		"55% 40%"
	),
	"empilhador-24": prog(
		"empilhador-24",
		"Operador de empilhador a transportar uma palete num armazém, com um formador a observar",
		"A forklift operator moving a pallet in a warehouse while an instructor watches",
		"45% 45%"
	),
	"empilhador-16": prog(
		"empilhador-16",
		"Formador junto a um empilhador a explicar as regras de segurança a dois formandos",
		"An instructor beside a forklift explaining safety rules to two trainees",
		"50% 40%"
	),
	"lideranca-equipas": temas.lideranca[2],
	"inteligencia-emocional": prog(
		"inteligencia-emocional",
		"Gestor a ouvir com atenção dois colegas, sentados em poltronas",
		"A manager listening carefully to two colleagues, seated in armchairs",
		"50% 40%"
	),
	"motivacao-engajamento": prog(
		"motivacao-engajamento",
		"Colegas a celebrar um resultado, com um cumprimento de mãos no ar e aplausos",
		"Colleagues celebrating a result with a high-five and applause",
		"45% 35%"
	),
	"gestao-tempo": prog(
		"gestao-tempo",
		"Profissional a planear a semana numa agenda de papel, com um calendário de parede atrás",
		"A professional planning the week in a paper planner, a wall calendar behind",
		"55% 40%"
	),
	"trabalho-equipa": prog(
		"trabalho-equipa",
		"Equipa à volta de uma mesa a organizar cartões de cores, a sorrir",
		"A team around a table arranging coloured cards, smiling",
		"50% 45%"
	),
	clarity4d: prog(
		"clarity4d",
		"Participantes a separar cartões de quatro cores sobre uma mesa branca",
		"Participants sorting cards of four colours on a white table",
		"50% 50%"
	),
	"comunicacao-eficaz": prog(
		"comunicacao-eficaz",
		"Profissional a falar para um grupo de colegas, de pé, num escritório",
		"A professional speaking to a group of colleagues standing in an office",
		"50% 35%"
	),
	"gestao-conflitos": prog(
		"gestao-conflitos",
		"Gestor a mediar uma conversa entre dois colegas, à mesa",
		"A manager mediating a conversation between two colleagues at a table",
		"50% 40%"
	),
	"atendimento-cliente": prog(
		"atendimento-cliente",
		"Profissional de atendimento a receber um visitante ao balcão, com auscultadores",
		"A customer service professional welcoming a visitor at the desk, wearing a headset",
		"50% 35%"
	),
	"excelencia-atendimento": temas.atendimento[1],
	"gestao-reclamacoes": prog(
		"gestao-reclamacoes",
		"Profissional de atendimento a ouvir com atenção e a tomar notas",
		"A customer service professional listening carefully and taking notes",
		"40% 40%"
	),
	"customer-experience": prog(
		"customer-experience",
		"Cliente a sair de uma loja a sorrir, com um café na mão, despedindo-se do funcionário",
		"A customer leaving a shop smiling, coffee in hand, waving goodbye to the assistant",
		"35% 40%"
	),
	"financas-nao-financeiros": temas.gestao[0],
	"planeamento-estrategico": prog(
		"planeamento-estrategico",
		"Executivos à volta de uma mesa com um grande mapa de planeamento",
		"Executives around a table with a large planning map",
		"50% 40%"
	),
	"transformacao-digital": temas.tecnologia[2],
	"alfabetizacao-digital": temas.tecnologia[1],
	"excel-basico": prog(
		"excel-basico",
		"Profissional a trabalhar numa folha de cálculo num portátil",
		"A professional working on a spreadsheet on a laptop",
		"60% 40%"
	),
	"excel-intermedio": prog(
		"excel-intermedio",
		"Formador a apontar para um gráfico numa folha de cálculo projectada, com formandos de portátil",
		"A trainer pointing at a chart in a projected spreadsheet, trainees with laptops",
		"55% 40%"
	),
	"power-bi": prog(
		"power-bi",
		"Analista a apresentar um painel de indicadores num ecrã de parede",
		"An analyst presenting a dashboard on a wall screen",
		"50% 35%"
	),
};

// Imagem ilustrativa de um programa: só a sua.
export function programmePicture(slug: string): Picture | null {
	return Object.hasOwn(programas, slug) ? programas[slug] : null;
}

// ---------- Procura por endereço ----------
// Os campos de imagem do construtor de páginas guardam endereços. Quando o
// endereço é o de uma imagem do registo, <Foto> usa o texto alternativo, o
// recorte e o tipo (real ou ilustrativa) da entrada do registo.
let index: Map<string, Picture> | null = null;

function collect(value: unknown, into: Map<string, Picture>) {
	if (!value || typeof value !== "object") return;
	const candidate = value as Partial<Picture>;
	if (typeof candidate.src === "string" && candidate.alt && candidate.kind) {
		if (!into.has(candidate.src)) into.set(candidate.src, candidate as Picture);
		return;
	}
	for (const child of Object.values(value)) collect(child, into);
}

export function pictureBySrc(src: string | null | undefined): Picture | null {
	if (!src) return null;
	if (!index) {
		index = new Map();
		collect({ fotos, temas, montra, passos, personas, assistente, programas }, index);
	}
	return index.get(src) ?? null;
}
