import type { OfferType } from "@/db/schema/types";
import type { AreaSlug } from "@/lib/programme-meta";
import type { AssistantFacts, FaqFact, ProgrammeFact } from "./types";

// Motor por regras do assistente virtual: funções puras, sem IA generativa.
// 1. Normaliza a frase (minúsculas, sem acentos nem pontuação).
// 2. Reconhece primeiro uma lista fechada de temas, com sinónimos em PT e EN.
// 3. Sem tema, até 5 termos (só letras) seguem para a pesquisa no servidor.
//    A frase inteira nunca sai do navegador: pode ter dados pessoais.

export type Topic =
	| "what"
	| "dates"
	| "location"
	| "hours"
	| "price"
	| "enrol"
	| "certification"
	| "payment"
	| "format"
	| "duration"
	| "contacts"
	| "catalogue"
	| "companies"
	| "trainers"
	| "partnership"
	| "person"
	| "jobs"
	| "greeting"
	| "thanks"
	| "consultant"
	| "response";

export function normalize(text: string) {
	return text
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim();
}

export function tokenize(text: string) {
	const normalized = normalize(text);
	return normalized ? normalized.split(" ") : [];
}

// Palavras vazias (PT e EN): ficam fora dos termos de pesquisa e das comparações.
const STOP = new Set(
	(
		"a o os as um uma uns umas de do da dos das d em no na nos nas num numa por pelo pela pelos pelas para pra pro " +
		"com sem sob sobre entre ate apos e ou mas nem que quem qual quais como se me te lhe lhes vos eu tu ele ela eles elas " +
		"voce voces meu minha meus minhas seu sua seus suas teu tua nosso nossa nossos nossas vosso vossa vossos vossas este esta estes estas " +
		"esse essa esses essas isto isso aquilo aqui ai ali la ha haver tem tens temos tenho ter tinha ser sou es sao era " +
		"estar estou estao foi vai vao ir pode podem posso podes poderia gostaria queria quero quer preciso precisa saber sei " +
		"favor obrigado obrigada ola oi bom boa dia tarde noite ja nao sim mais menos muito muita muitos muitas pouco tambem " +
		"so apenas agora entao assim algum alguma alguns algumas todo toda todos todas outro outra outros outras cada " +
		"qualquer porque pois quando onde quanto quanta quantos quantas acerca informacao informacoes info duvida duvidas " +
		"pergunta perguntas ajuda ajudar coisa coisas fazer faz fazem dar dao vez vezes " +
		"the an of to in on at for with without and or but is are am was were be been do does did i you we they he she it " +
		"me my your our their this that these those there here can could would should will shall may might must have has " +
		"had what which who whom how where when why about from by as if so not no yes any some all more most very much many " +
		"please thanks thank hello hi hey want need like know get information question questions help"
	).split(" ")
);

// Palavras genéricas do catálogo: não distinguem um programa de outro.
const GENERIC = new Set(
	(
		"curso cursos formacao formacoes programa programas course courses training trainings programme programmes " +
		"program programs academia academy pumangol site tema temas"
	).split(" ")
);

// loose: frases largas, que só contam quando são a frase inteira ou quase
// (veja-se alone()).
type Rule = { phrases?: string[]; loose?: string[]; combos?: string[][]; words?: string[] };

// Ordem de prioridade: frases primeiro (em todos os temas), depois
// combinações, depois palavras soltas. Dentro de cada passagem ganha o tema
// que aparece primeiro nesta lista.
const ORDER: Topic[] = [
	"person",
	"consultant",
	"jobs",
	"certification",
	"response",
	"price",
	"payment",
	"dates",
	"duration",
	"format",
	"enrol",
	"location",
	"hours",
	"contacts",
	"catalogue",
	"trainers",
	"partnership",
	"companies",
	"what",
	"greeting",
	"thanks",
];

const RULES: Record<Topic, Rule> = {
	person: {
		phrases: [
			"e uma pessoa", "es uma pessoa", "e pessoa", "es pessoa", "e humano", "es humano", "e humana", "es humana",
			"e um robo", "es um robo", "e um bot", "es um bot", "e uma ia", "es uma ia",
			"es uma maquina", "e uma maquina", "estou a falar com uma pessoa", "estou a falar com um robo",
			"estou a falar com alguem", "falo com uma pessoa", "falo com um robo", "pessoa real",
			"es um assistente virtual", "e um assistente virtual",
			"are you human", "are you a person", "are you real", "are you a bot", "are you a robot", "are you an ai",
			"is this a bot", "is this a person", "is this a human", "am i talking to a person", "am i talking to a human",
			"am i talking to a bot", "real person", "is it a person", "is it a human", "is it a bot",
			"are you a real person", "estou a falar com uma maquina", "are you a virtual assistant",
			"is this a virtual assistant",
		],
		// "Assistente virtual, quanto custa o Excel?" pergunta o preço e "Este
		// certificado é real?" pergunta pelo certificado: estas só contam sozinhas.
		loose: ["assistente virtual", "virtual assistant", "e real", "es real", "is this real"],
		// "humano", "human" e "máquina" ficam só nas frases: "recursos humanos",
		// "capital humano" e "operador de máquinas" não são perguntas sobre o assistente.
		words: ["robo", "robot", "bot", "chatbot"],
	},
	consultant: {
		phrases: [
			"falar com um consultor", "falar com consultor", "falar com alguem", "falar com uma pessoa",
			"falar com um humano", "falar com pessoa", "quero ser contactado", "quero ser contactada", "ligar me",
			"liguem me", "contactem me", "talk to a person", "talk to someone", "talk to a human", "speak to a person",
			"speak to someone", "speak to a human", "talk to a consultant", "speak to a consultant", "call me",
			"contact me",
		],
		words: ["consultor", "consultores", "consultora", "consultant", "consultants"],
	},
	jobs: {
		phrases: [
			"vaga de emprego", "vagas de emprego", "trabalhar na academia", "trabalhar convosco", "trabalhar para voces",
			"work for you", "work at the academy", "work with you",
		],
		words: [
			"emprego", "empregos", "estagio", "estagios", "estagiario", "estagiaria", "recrutamento", "curriculo", "cv",
			"job", "jobs", "internship", "internships", "career", "careers", "hiring", "vacancy", "vacancies", "recruitment",
		],
	},
	certification: {
		words: [
			"certificado", "certificados", "certificacao", "certificacoes", "certifica", "certificam", "certificar",
			"certificada", "certificadas", "diploma", "diplomas", "reconhecido", "reconhecida", "reconhecidos",
			"reconhecidas", "reconhecimento", "acreditado", "acreditada", "acreditacao", "homologado", "homologada",
			"certificate", "certificates", "certification", "certified", "accredited", "accreditation", "recognised",
			"recognized", "recognition",
		],
	},
	response: {
		phrases: [
			"demora a resposta", "demoram a responder", "demora a responder", "tempo de resposta", "quando respondem",
			"quando me respondem", "prazo de resposta", "response time", "how long to reply", "how long to respond",
			"when will you reply", "when do you reply", "how soon will you reply",
		],
	},
	price: {
		phrases: ["quanto custa", "quanto custam", "quanto e", "quanto pago", "quanto fica", "quanto ficam", "how much"],
		combos: [
			["quanto", "pagar"],
			["quanto", "pago"],
		],
		words: [
			"custa", "custam", "custar", "custo", "custos", "preco", "precos", "valor", "valores", "propina", "propinas",
			"mensalidade", "mensalidades", "investimento", "gratuito", "gratuita", "gratuitos", "gratuitas", "gratis",
			"pago", "paga", "price", "prices", "pricing", "cost", "costs", "fee", "fees", "tuition", "free",
		],
	},
	payment: {
		words: [
			"pagamento", "pagamentos", "pagar", "pagos", "pagam", "transferencia", "multicaixa",
			"prestacoes", "prestacao", "factura", "facturas", "fatura", "recibo", "payment", "payments", "pay", "paying",
			"paid", "invoice", "instalments", "installments",
		],
	},
	dates: {
		phrases: ["proxima edicao", "proximas edicoes", "next edition", "next editions"],
		words: [
			"quando", "data", "datas", "calendario", "edicao", "edicoes", "proxima", "proximas", "comeca", "comecam",
			"inicio", "inicia", "iniciam", "arranca", "arrancam", "when", "date", "dates", "calendar", "schedule",
			"edition", "editions", "start", "starts", "starting", "begin", "begins",
		],
	},
	duration: {
		phrases: ["quanto tempo", "quantas horas", "carga horaria", "how long", "how many hours"],
		words: ["duracao", "dura", "duram", "durar", "duration", "length"],
	},
	format: {
		phrases: ["a distancia", "in person", "face to face", "e learning"],
		words: [
			"presencial", "presenciais", "online", "distancia", "remoto", "remota", "hibrido", "hibrida", "hibridos",
			"virtual", "virtuais", "elearning", "remote", "hybrid", "onsite", "classroom",
		],
	},
	enrol: {
		phrases: [
			"como me inscrevo", "onde me inscrevo", "onde me posso inscrever", "onde posso inscrever", "como participar",
			"sign up", "how do i enrol", "how do i enroll", "how do i register",
		],
		words: [
			"inscrever", "inscrevo", "inscreve", "inscrevem", "inscricao", "inscricoes", "inscrevi", "matricula",
			"matriculas", "matricular", "candidatar", "candidatura", "candidaturas", "aderir", "vaga", "vagas", "participar",
			"enrol", "enroll", "enrolment", "enrollment", "register", "registration", "signup", "apply", "application",
			"join", "seat", "seats",
		],
	},
	location: {
		phrases: ["onde decorre", "onde decorrem", "onde e", "onde fica", "onde ficam", "onde sao", "onde estao"],
		words: [
			"onde", "localizacao", "localizacoes", "morada", "endereco", "local", "situados", "situada", "fica", "ficam",
			"mapa", "talatona", "luanda", "where", "address", "location", "located", "map", "directions",
		],
	},
	hours: {
		phrases: ["a que horas", "horario de atendimento", "opening hours", "office hours", "what time", "open on"],
		// "abertos" fica de fora: "há cursos abertos?" pergunta por edições, não pelo horário.
		words: ["horario", "horarios", "funcionamento", "abrem", "fecham", "encerram", "expediente", "hours"],
	},
	contacts: {
		phrases: ["e mail"],
		// "número" fica de fora: "número de formandos" não é um contacto.
		words: [
			"contacto", "contactos", "contactar", "contato", "contatos", "telefone", "telefones", "telemovel", "ligar",
			"email", "mail", "correio", "whatsapp", "contact", "contacts", "phone", "telephone", "call", "reach",
		],
	},
	catalogue: {
		words: ["catalogo", "catalogos", "brochura", "brochuras", "pdf", "catalogue", "catalog", "brochure", "brochures"],
	},
	trainers: {
		phrases: ["quem ensina", "quem da", "quem lecciona", "quem leciona", "who teaches"],
		words: [
			"formador", "formadores", "formadora", "formadoras", "professor", "professores", "professora", "instrutor",
			"instrutores", "docente", "docentes", "oradores", "trainer", "trainers", "teacher", "teachers", "instructor",
			"instructors", "faculty", "lecturer", "lecturers",
		],
	},
	partnership: {
		phrases: ["nova sbe", "nova school"],
		words: ["parceria", "parcerias", "parceiro", "parceiros", "sbe", "partnership", "partnerships", "partner", "partners"],
	},
	companies: {
		phrases: ["a medida", "in company"],
		words: [
			"empresa", "empresas", "equipa", "equipas", "colaboradores", "funcionarios", "trabalhadores", "organizacao",
			"organizacoes", "proposta", "propostas", "corporativo", "corporativa", "incompany", "company", "companies",
			"team", "teams", "staff", "employees", "workforce", "organisation", "organization", "tailored", "bespoke",
			"proposal", "corporate",
		],
	},
	what: {
		phrases: [
			"que formacao", "que formacoes", "que cursos", "quais cursos", "que programas", "quais programas",
			"what courses", "which courses", "what training", "what programmes", "what programs", "what do you offer",
		],
		words: [
			"cursos", "curso", "formacoes", "formacao", "programas", "programa", "oferta", "ofertas", "disponiveis",
			"existem", "existe", "area", "areas", "courses", "course", "training", "trainings", "programmes", "programme",
			"programs", "program", "offer", "offering", "available",
		],
	},
	greeting: {
		phrases: ["bom dia", "boa tarde", "boa noite", "good morning", "good afternoon", "good evening"],
		words: ["ola", "oi", "saudacoes", "hello", "hi", "hey", "hiya", "greetings"],
	},
	thanks: {
		phrases: ["muito obrigado", "muito obrigada", "thank you"],
		words: ["obrigado", "obrigada", "obg", "agradeco", "agradecido", "agradecida", "valeu", "thanks", "thank", "thx", "cheers"],
	},
};

export type TopicMatch = { topic: Topic; matched: string[] };

// Uma frase larga conta sozinha: fora as suas palavras, a frase tem no máximo
// mais 3, todas vazias ("é real?", "isto é real?", "olá, assistente virtual").
function alone(tokens: string[], phrase: string) {
	const own = phrase.split(" ");
	const rest = tokens.filter((token) => !own.includes(token));
	return rest.length <= 3 && rest.every((token) => STOP.has(token));
}

export function detectTopic(tokens: string[]): TopicMatch | null {
	if (!tokens.length) return null;
	const text = ` ${tokens.join(" ")} `;
	const words = new Set(tokens);
	for (const topic of ORDER) {
		const rule = RULES[topic];
		const phrase =
			rule.phrases?.find((item) => text.includes(` ${item} `)) ??
			rule.loose?.find((item) => text.includes(` ${item} `) && alone(tokens, item));
		if (phrase) return { topic, matched: phrase.split(" ") };
	}
	for (const topic of ORDER) {
		const combo = RULES[topic].combos?.find((items) => items.every((item) => words.has(item)));
		if (combo) return { topic, matched: combo };
	}
	for (const topic of ORDER) {
		const word = RULES[topic].words?.find((item) => words.has(item));
		if (word) return { topic, matched: [word] };
	}
	return null;
}

// Todas as palavras de um tema (para não as mandar como termos de pesquisa).
function topicWords(topic: Topic) {
	const rule = RULES[topic];
	return [
		...(rule.words ?? []),
		...[...(rule.phrases ?? []), ...(rule.loose ?? [])].flatMap((phrase) => phrase.split(" ")),
		...(rule.combos ?? []).flat(),
	];
}

// Singular aproximado, para comparar "formações" com "formação" ou "conflitos" com "conflito".
export function stem(word: string) {
	if (word.length > 4 && (word.endsWith("oes") || word.endsWith("aes"))) return `${word.slice(0, -3)}ao`;
	if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
	return word;
}

// Palavras com significado (sem as vazias).
export function contentWords(tokens: string[]) {
	return tokens.filter((token) => token.length > 1 && !STOP.has(token));
}

// Até 5 termos para a pesquisa no servidor: só letras, de 3 a 24 caracteres,
// sem palavras vazias nem genéricas, sem repetições.
export function searchTerms(tokens: string[], skip: readonly string[] = []) {
	const terms: string[] = [];
	for (const token of tokens) {
		if (!/^[a-z]{3,24}$/.test(token)) continue;
		if (STOP.has(token) || GENERIC.has(token) || skip.includes(token)) continue;
		if (!terms.includes(token)) terms.push(token);
		if (terms.length === 5) break;
	}
	return terms;
}

function titleWords(programme: ProgrammeFact) {
	return new Set(
		[...tokenize(programme.title.pt), ...tokenize(programme.title.en)]
			.filter((token) => token.length >= 3 && !STOP.has(token) && !GENERIC.has(token))
			.map(stem)
	);
}

// Programas cujo título a frase menciona ("quanto custa o excel?"). Ficam só os
// de maior coincidência; mais de quatro empatados é ambíguo e não conta.
export function mentionedProgrammes(tokens: string[], programmes: readonly ProgrammeFact[]) {
	const words = new Set(contentWords(tokens).filter((token) => token.length >= 3).map(stem));
	if (!words.size) return [];
	let best = 0;
	let found: ProgrammeFact[] = [];
	for (const programme of programmes) {
		let score = 0;
		for (const word of titleWords(programme)) if (words.has(word)) score += 1;
		if (!score) continue;
		if (score > best) {
			best = score;
			found = [programme];
		} else if (score === best) {
			found.push(programme);
		}
	}
	return found.length > 4 ? [] : found;
}

// Pergunta frequente publicada mais parecida com a frase.
export function matchFaq(tokens: string[], faq: readonly FaqFact[]) {
	const words = new Set(contentWords(tokens).map(stem));
	if (!words.size) return null;
	let best: { item: FaqFact; hits: number; ratio: number } | null = null;
	for (const item of faq) {
		for (const text of [item.q.pt, item.q.en]) {
			const question = new Set(contentWords(tokenize(text)).map(stem));
			if (!question.size) continue;
			let hits = 0;
			for (const word of question) if (words.has(word)) hits += 1;
			const ratio = hits / question.size;
			if (!best || ratio > best.ratio || (ratio === best.ratio && hits > best.hits)) best = { item, hits, ratio };
		}
	}
	return best;
}

// Primeira pergunta frequente cuja pergunta contém uma destas palavras.
export function findFaq(faq: readonly FaqFact[], keys: readonly string[]) {
	return (
		faq.find((item) => {
			const words = new Set([...tokenize(item.q.pt), ...tokenize(item.q.en)]);
			return keys.some((key) => words.has(key));
		}) ?? null
	);
}

const AREA_WORDS: Record<AreaSlug, string[]> = {
	hsse: ["hsse", "hse", "seguranca", "safety", "saude", "health", "higiene", "hygiene"],
	lideranca: ["lideranca", "leadership", "liderar", "lider", "lideres", "leader", "leaders", "chefia", "chefias"],
	atendimento: ["atendimento", "cliente", "clientes", "customer", "customers"],
	gestao: ["gestao", "management", "negocios", "business", "financas", "finance", "estrategia", "strategy"],
	tecnologia: ["tecnologia", "technology", "digital", "informatica", "computer", "computers"],
};

// Área do catálogo pedida pela frase ("cursos de liderança"): só quando a
// frase não tem mais nada além do nome da área.
export function askedArea(terms: readonly string[]): AreaSlug | null {
	if (!terms.length) return null;
	const areas = (Object.keys(AREA_WORDS) as AreaSlug[]).filter((area) =>
		terms.every((term) => AREA_WORDS[area].includes(term))
	);
	return areas.length === 1 ? areas[0] : null;
}

const OFFER_WORDS: Record<OfferType, string[]> = {
	executive: ["executivo", "executivos", "executiva", "executivas", "executive", "executives"],
	technical: ["tecnica", "tecnicas", "tecnico", "tecnicos", "operacional", "operacionais", "technical", "operational"],
};

// Tipo de oferta pedido pela frase ("programas executivos"), nas mesmas condições.
export function askedOffer(terms: readonly string[]): OfferType | null {
	if (!terms.length) return null;
	const offers = (Object.keys(OFFER_WORDS) as OfferType[]).filter((offer) =>
		terms.every((term) => OFFER_WORDS[offer].includes(term))
	);
	return offers.length === 1 ? offers[0] : null;
}

export type Plan =
	| { kind: "topic"; topic: Topic; programmes: ProgrammeFact[] }
	| { kind: "area"; area: AreaSlug }
	| { kind: "offer"; offer: OfferType }
	| { kind: "faq"; item: FaqFact }
	| { kind: "search"; terms: string[] }
	| { kind: "none" };

// O que fazer com uma frase escrita pelo visitante.
export function plan(text: string, facts: AssistantFacts | null): Plan {
	const tokens = tokenize(text);
	if (!tokens.length) return { kind: "none" };
	// Uma pergunta frequente publicada quase igual responde-se com o texto publicado.
	const faq = facts ? matchFaq(tokens, facts.faq) : null;
	if (faq && faq.hits >= 3 && faq.ratio >= 0.75) return { kind: "faq", item: faq.item };
	const found = detectTopic(tokens);
	const programmes = facts ? mentionedProgrammes(tokens, facts.programmes) : [];
	if (found && found.topic !== "what") return { kind: "topic", topic: found.topic, programmes };
	const terms = searchTerms(tokens, found ? topicWords(found.topic) : []);
	const area = askedArea(terms);
	if (area) return { kind: "area", area };
	const offer = askedOffer(terms);
	if (offer) return { kind: "offer", offer };
	// "Que formação existe?" só quando a frase não traz um assunto; com um
	// assunto ("cursos de excel"), procura-se o assunto.
	if (found && !terms.length) return { kind: "topic", topic: "what", programmes: [] };
	if (faq && faq.hits >= 2 && faq.ratio >= 0.5) return { kind: "faq", item: faq.item };
	if (terms.length) return { kind: "search", terms };
	return { kind: "none" };
}
