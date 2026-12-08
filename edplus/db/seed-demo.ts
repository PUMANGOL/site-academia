// DADOS DE DEMONSTRAÇÃO para o backoffice: utilizadores de cada perfil, estudantes,
// pedidos com cronologia, inscrições, notícias, registo de actividade e fila de
// e-mails. Serve para ver os painéis e as listagens com volume; NÃO é para
// ambientes com dados reais.
//
//   ALLOW_DEMO_SEED=1 npm run db:seed-demo
//
// Regras:
// - só corre com ALLOW_DEMO_SEED=1 (e recusa NODE_ENV=production);
// - nunca apaga registos; os registos criados usam e-mails *.demo@example.com
//   ou *@example.com/.org/.net e slugs começados por "demo-";
// - altera 10 programas existentes apenas quando ainda não têm data marcada
//   (data da edição, vagas e gratuitidade), para haver agenda e ocupação;
// - pode correr mais de uma vez: se os estudantes de demonstração já existirem,
//   não volta a criar dados;
// - os números são sempre os mesmos (gerador pseudo-aleatório com semente fixa);
//   as datas contam a partir do dia em que corre.

import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { eq, inArray, like, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import {
	addDays,
	luandaDay,
	luandaParts,
	luandaStartOfDay,
} from "@/lib/backoffice-period";
import { LEAD_NO_COMPANY, leadHeadcountLine, leadKindLabels, leadOutcomeLabels } from "@/lib/leads";
import { ROLE_LABELS } from "@/lib/permissions";
import { companyRequestStatusLabels } from "@/lib/reports";
import type { UserRole } from "@/lib/roles";
import {
	account,
	auditLog,
	categories,
	companyRequests,
	courseCategories,
	courseInstructors,
	courses,
	emailJobs,
	enrollments,
	instructorProfiles,
	posts,
	requestEvents,
	session,
	user,
} from "./schema";
import type { LeadKind, LeadOutcome, RichTextDoc } from "./schema/types";

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "Demo1234!";
const DEMO_DOMAIN = "demo@example.com";
const HOUR = 3_600_000;
const DAY = 86_400_000;

// ---------- Gerador pseudo-aleatório (semente fixa) ----------

function mulberry32(seed: number) {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const rand = mulberry32(20261203);
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const chance = (probability: number) => rand() < probability;
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];

function weighted<T>(options: readonly (readonly [T, number])[]): T {
	const total = options.reduce((sum, [, weight]) => sum + weight, 0);
	let cursor = rand() * total;
	for (const [value, weight] of options) {
		cursor -= weight;
		if (cursor <= 0) return value;
	}
	return options[options.length - 1][0];
}

function shuffle<T>(items: readonly T[]): T[] {
	const copy = [...items];
	for (let index = copy.length - 1; index > 0; index--) {
		const other = Math.floor(rand() * (index + 1));
		[copy[index], copy[other]] = [copy[other], copy[index]];
	}
	return copy;
}

// Identificadores e tokens não são dados de demonstração: são sempre aleatórios.
const authId = () => randomBytes(24).toString("base64url").slice(0, 32);

const ascii = (value: string) =>
	value
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ".")
		.replace(/^\.|\.$/g, "");

// ---------- Datas ----------

const NOW = new Date();
const TODAY = luandaDay(NOW);

// Instante de um dia de Luanda (dias em relação a hoje) a uma hora local.
const at = (dayOffset: number, hour: number, minute = 0) =>
	new Date(luandaStartOfDay(addDays(TODAY, dayOffset), hour).getTime() + minute * 60_000);

// Avança `hours` horas de atendimento (Segunda a Sexta, 08:00–17:00 de Luanda).
function addBusinessHours(start: Date, hours: number): Date {
	let remaining = hours * HOUR;
	let cursor = start.getTime();
	for (let guard = 0; guard < 500; guard++) {
		const day = luandaDay(cursor);
		const open = luandaStartOfDay(day, 8).getTime();
		const close = luandaStartOfDay(day, 17).getTime();
		if (luandaParts(cursor).weekday <= 5 && cursor < close) {
			const from = Math.max(cursor, open);
			if (remaining <= close - from) return new Date(from + remaining);
			remaining -= close - from;
		}
		cursor = luandaStartOfDay(addDays(day, 1), 8).getTime();
	}
	return new Date(cursor);
}

const HOUR_WEIGHTS: (readonly [number, number])[] = [
	[7, 2], [8, 6], [9, 10], [10, 12], [11, 11], [12, 7], [13, 6], [14, 9], [15, 10], [16, 9],
	[17, 6], [18, 4], [19, 3], [20, 3], [21, 2], [22, 1], [6, 0.5], [23, 0.4], [0, 0.2],
];

// Data de um pedido nos últimos `days` dias: mais pedidos nos meses recentes,
// menos ao fim-de-semana, concentrados no horário de trabalho.
function sampleMoment(days: number): Date {
	for (let guard = 0; guard < 1000; guard++) {
		const offset = chance(0.5) ? rand() * days : days * (1 - Math.sqrt(rand()));
		const moment = at(-Math.floor(offset), weighted(HOUR_WEIGHTS), int(0, 59));
		if (moment.getTime() > NOW.getTime() - 10 * 60_000) continue;
		if (luandaParts(moment).weekday >= 6 && !chance(0.22)) continue;
		return new Date(moment.getTime() + int(0, 59) * 1000);
	}
	return new Date(NOW.getTime() - DAY);
}

// ---------- Textos ----------

const FIRST_NAMES = [
	"Ana", "Paulo", "Marta", "João", "Teresa", "Manuel", "Luzia", "António", "Esperança", "Domingos",
	"Isabel", "Pedro", "Joana", "Carlos", "Madalena", "Francisco", "Rosa", "Miguel", "Engrácia", "José",
	"Catarina", "Adão", "Filomena", "Nelson", "Albertina", "Edson", "Sílvia", "Osvaldo", "Judite", "Hélder",
];
const LAST_NAMES = [
	"Domingos", "Manuel", "Kiala", "Neto", "Sebastião", "Francisco", "Mateus", "Cardoso", "Bento", "Lourenço",
	"Paulo", "Gaspar", "Miguel", "Tavares", "Quissanga", "Cabral", "Simão", "Ngola", "Baptista", "Zua",
	"Fernandes", "Luvualu", "Chipenda", "Macedo", "Kapingala", "Vieira", "Pinto", "Samba", "Dala", "André",
];
const COMPANIES = [
	"Kwanza Logística, Lda", "Transportes Planalto", "Grupo Mulemba", "Atlântico Sul Distribuição",
	"Imbondeiro Retalho", "Kalandula Energia", "Zenza Construções", "Lubango Agro-Industrial",
	"Namibe Pescas", "Cunene Combustíveis", "Bengo Cimentos", "Mussulo Hotelaria",
	"Catumbela Metalomecânica", "Palanca Telecomunicações", "Kissama Transportes", "Cazenga Comércio Geral",
	"Dande Engenharia", "Luena Mineração", "Cabinda Serviços Offshore", "Quiçama Ambiente",
	"Talatona Consultores", "Viana Indústria Alimentar", "Kifangondo Águas", "Huambo Seguros",
];
const JOB_TITLES = [
	"Directora de Recursos Humanos", "Gestor de Formação", "Responsável de HSSE", "Director de Operações",
	"Técnica de Recursos Humanos", "Administrador", "Chefe de Frota", "Gestora de Loja",
	"Coordenadora de Qualidade", "Director Comercial", "Supervisor de Posto",
];
const NEEDS = [
	"Formar 15 chefes de turno em liderança de equipas até ao fim do trimestre.",
	"Certificar os motoristas de pesados em condução defensiva.",
	"Plano anual de formação em HSSE para as equipas dos postos.",
	"Melhorar o atendimento ao cliente nas lojas de conveniência.",
	"Formação de primeiros socorros para as equipas de turno.",
	"Capacitar a equipa financeira em Excel e Power BI.",
	"Programa de desenvolvimento para as chefias intermédias.",
	"Reciclagem em transporte de matérias perigosas para 20 motoristas.",
	"Introdução à inteligência artificial para a equipa de gestão.",
	"Formação em gestão de reclamações para o apoio ao cliente.",
	"Operadores de empilhador: formação inicial e certificação.",
	"Workshop de gestão do tempo para a equipa comercial.",
];
const THEMES = [
	"Liderança para chefias intermédias", "Segurança na operação de postos", "Atendimento em loja",
	"Literacia digital para operacionais", "Gestão de frotas",
];
const SUBJECTS = [
	"Gostava de perceber qual é o programa mais indicado para a minha equipa.",
	"Precisamos de formação à medida para duas províncias.",
	"Qual é a próxima data disponível em Luanda?",
	"Podem fazer a formação nas nossas instalações?",
	"Queria saber os requisitos de inscrição.",
];
const NOTES = [
	"Liguei e falei com o contacto: pediu a proposta por e-mail.",
	"Enviada a proposta com duas opções de calendário.",
	"Sem resposta à primeira chamada; nova tentativa amanhã de manhã.",
	"Reunião marcada para apresentar o programa à direcção.",
	"Cliente pediu para ajustar o número de formandos.",
	"Enviado o programa detalhado e as condições.",
	"Aguarda aprovação do orçamento interno.",
	"Confirmou interesse; falta indicar os participantes.",
	"Pediu factura pró-forma em nome da empresa.",
	"Reencaminhado para a equipa de formação para confirmar datas.",
];
const REASONS: Record<LeadOutcome, string[]> = {
	won: ["Proposta adjudicada.", "Inscrição confirmada.", "Turma fechada para a empresa.", "Adjudicado para o próximo trimestre."],
	lost: [
		"Orçamento não aprovado este ano.",
		"Optou por outro fornecedor.",
		"Datas incompatíveis com a operação.",
		"Sem resposta após três contactos.",
	],
	unqualified: ["Contacto sem relação com formação.", "Pedido duplicado.", "Dados de contacto inválidos."],
};
const SMTP_ERRORS = [
	"550 5.1.1 Recipient address rejected: user unknown",
	"Connection timeout (ETIMEDOUT) ao ligar a smtp.office365.com:587",
	"432 4.3.2 Concurrent connections limit exceeded",
	"554 5.2.2 Mailbox full",
];

const paragraph = (text: string): RichTextDoc => ({
	type: "doc",
	content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

// ---------- Utilizadores da equipa (um por perfil) ----------

type Staff = { id: string; name: string; email: string; role: UserRole };

const STAFF: { key: string; name: string; role: UserRole; monthsAgo: number }[] = [
	{ key: "admin", name: "Administrador Demo", role: "admin", monthsAgo: 12 },
	{ key: "comercial", name: "Carla Mendes", role: "commercial", monthsAgo: 11 },
	{ key: "formacao", name: "Tomás Bartolomeu", role: "training", monthsAgo: 11 },
	{ key: "editor", name: "Luísa Kiala", role: "editor", monthsAgo: 10 },
	{ key: "direccao", name: "Helena Vunge", role: "viewer", monthsAgo: 10 },
	{ key: "formador", name: "Mateus Lukamba", role: "instructor", monthsAgo: 9 },
];

async function ensureStaff(): Promise<Record<string, Staff>> {
	// Importados só depois das verificações iniciais (precisam da DATABASE_URL).
	const { db } = await import("./index");
	const { auth } = await import("@/lib/auth");
	const result: Record<string, Staff> = {};
	for (const person of STAFF) {
		const email = `${person.key}.${DEMO_DOMAIN}`;
		let [row] = await db.select().from(user).where(eq(user.email, email)).limit(1);
		if (!row) {
			// Pelo better-auth, para a palavra-passe ficar guardada como o login espera.
			await auth.api.signUpEmail({
				body: { email, password: DEMO_PASSWORD, name: person.name, username: `${person.key}.demo` },
			});
			await db
				.update(user)
				.set({ role: person.role, createdAt: at(-person.monthsAgo * 30, 10, int(0, 59)) })
				.where(eq(user.email, email));
			[row] = await db.select().from(user).where(eq(user.email, email)).limit(1);
			console.log(`  + ${ROLE_LABELS[person.role]}: ${email}`);
		} else {
			console.log(`  = ${ROLE_LABELS[person.role]}: ${email} (já existia)`);
		}
		result[person.key] = { id: row.id, name: row.name, email, role: person.role };
	}
	return result;
}

// ---------- Programas com edição, vagas e gratuitidade ----------

// Só se aplica a programas que ainda não têm data marcada.
const COURSE_EDITIONS: { slug: string; start: number; end: number; seats: number | null; free: boolean }[] = [
	{ slug: "primeiros-socorros-i", start: 12, end: 13, seats: 30, free: true },
	{ slug: "excel-basico", start: 26, end: 27, seats: 30, free: true },
	{ slug: "lideranca-equipas", start: 47, end: 49, seats: 20, free: true },
	{ slug: "hsst", start: 75, end: 77, seats: 40, free: true },
	{ slug: "gestao-conflitos", start: -1, end: 1, seats: 18, free: true },
	{ slug: "conducao-defensiva", start: -40, end: -39, seats: 40, free: true },
	{ slug: "comunicacao-eficaz", start: -95, end: -94, seats: 25, free: true },
	{ slug: "gestao-risco", start: 33, end: 34, seats: null, free: false },
	{ slug: "power-bi", start: 58, end: 59, seats: 16, free: false },
	{ slug: "prevencao-incendios", start: -150, end: -149, seats: null, free: false },
];

// Inscritos em cada programa gratuito (perto de 180 no total).
const ENROLMENT_TARGETS: Record<string, number> = {
	"primeiros-socorros-i": 28,
	"excel-basico": 27,
	"lideranca-equipas": 13,
	hsst: 34,
	"gestao-conflitos": 16,
	"conducao-defensiva": 37,
	"comunicacao-eficaz": 23,
};

const INSTRUCTOR_COURSES = ["lideranca-equipas", "gestao-conflitos", "comunicacao-eficaz"];

const DEMO_COURSES: { slug: string; title: string; titleEn: string; status: "draft" | "archived"; category: string }[] = [
	{
		slug: "demo-negociacao-comercial",
		title: "Negociação Comercial (demonstração)",
		titleEn: "Commercial negotiation (demo)",
		status: "draft",
		category: "gestao",
	},
	{
		slug: "demo-gestao-frotas",
		title: "Gestão de Frotas (demonstração)",
		titleEn: "Fleet management (demo)",
		status: "draft",
		category: "hsse",
	},
	{
		slug: "demo-atendimento-telefonico",
		title: "Atendimento Telefónico (demonstração)",
		titleEn: "Telephone service (demo)",
		status: "archived",
		category: "atendimento",
	},
];

const DEMO_POSTS: { slug: string; title: string; titleEn: string; category: [string, string]; status: "published" | "draft" | "archived"; daysAgo: number; cover: string | null; featured?: boolean }[] = [
	{ slug: "demo-calendario-2027", title: "Calendário de formação do primeiro trimestre", titleEn: "First-quarter training calendar", category: ["Academia", "Academy"], status: "published", daysAgo: 6, cover: "/assets/img/about/formacao.jpg", featured: true },
	{ slug: "demo-primeiros-socorros-turma", title: "Nova turma de Primeiros Socorros com inscrições abertas", titleEn: "New First Aid class open for enrolment", category: ["Formação", "Training"], status: "published", daysAgo: 19, cover: "/assets/img/about/formacao2.jpg" },
	{ slug: "demo-conducao-defensiva-balanco", title: "Condução Defensiva: balanço da última edição", titleEn: "Defensive driving: review of the latest edition", category: ["Formação", "Training"], status: "published", daysAgo: 37, cover: null },
	{ slug: "demo-parceria-empresas", title: "Formação à medida para empresas: como funciona", titleEn: "Tailored training for companies: how it works", category: ["Parcerias", "Partnerships"], status: "published", daysAgo: 58, cover: "/assets/img/about/formacao3.jpg" },
	{ slug: "demo-lideranca-chefias", title: "Cinco competências de liderança para chefias de turno", titleEn: "Five leadership skills for shift supervisors", category: ["Academia", "Academy"], status: "published", daysAgo: 84, cover: null },
	{ slug: "demo-dia-seguranca", title: "Dia da Segurança reúne equipas de todo o país", titleEn: "Safety Day brings teams together from across the country", category: ["Eventos", "Events"], status: "published", daysAgo: 121, cover: "/assets/img/academia/event-audience.jpg" },
	{ slug: "demo-literacia-digital", title: "Literacia digital: por onde começar", titleEn: "Digital literacy: where to start", category: ["Formação", "Training"], status: "published", daysAgo: 163, cover: null },
	{ slug: "demo-catalogo-novidades", title: "Novidades do Catálogo de Formação", titleEn: "What is new in the Training Catalogue", category: ["Academia", "Academy"], status: "published", daysAgo: 214, cover: "/assets/img/about/formacao4.jpg" },
	{ slug: "demo-abertura-sala", title: "Nova sala de formação em Talatona", titleEn: "New training room in Talatona", category: ["Eventos", "Events"], status: "published", daysAgo: 288, cover: "/assets/img/about/edificio-talatona.jpg" },
	{ slug: "demo-atendimento-excelencia", title: "Excelência no atendimento: o que muda no posto", titleEn: "Service excellence: what changes at the station", category: ["Formação", "Training"], status: "draft", daysAgo: 3, cover: null },
	{ slug: "demo-entrevista-formador", title: "Entrevista: a experiência de um formador da Academia", titleEn: "Interview: a trainer's experience at the Academy", category: ["Academia", "Academy"], status: "draft", daysAgo: 52, cover: null },
	{ slug: "demo-campanha-2025", title: "Campanha de formação de 2025 (arquivo)", titleEn: "2025 training campaign (archive)", category: ["Eventos", "Events"], status: "archived", daysAgo: 340, cover: null },
];

// ---------- Execução ----------

async function main() {
	if (process.env.ALLOW_DEMO_SEED !== "1") {
		console.error(
			"Recusado: este comando cria DADOS DE DEMONSTRAÇÃO (utilizadores, pedidos, inscrições...).\n" +
				"Para correr numa base de dados de testes, defina ALLOW_DEMO_SEED=1."
		);
		process.exit(1);
	}
	if (process.env.NODE_ENV === "production") {
		console.error("Recusado: NODE_ENV=production. Os dados de demonstração não são para produção.");
		process.exit(1);
	}

	const target = (() => {
		try {
			const url = new URL(process.env.DATABASE_URL ?? "");
			return `${url.hostname}:${url.port || "5432"}${url.pathname}`;
		} catch {
			return "(DATABASE_URL inválida)";
		}
	})();
	console.log("=".repeat(72));
	console.log("ATENÇÃO: vão ser criados DADOS DE DEMONSTRAÇÃO (fictícios).");
	console.log(`Base de dados: ${target}`);
	console.log("Nada é apagado. Não usar numa base de dados com dados reais.");
	console.log("=".repeat(72));

	const { db } = await import("./index");

	const [tables] = (await db.execute(
		sql`select to_regclass('public.request_events') as events, to_regclass('public.audit_log') as audit`
	)) as unknown as { events: string | null; audit: string | null }[];
	if (!tables?.events || !tables.audit) {
		console.error("Faltam tabelas da migração 0011. Corra primeiro: npm run db:migrate");
		process.exit(1);
	}

	console.log("\nUtilizadores da equipa:");
	const staff = await ensureStaff();

	const [existing] = await db
		.select({ total: sql<number>`count(*)::int` })
		.from(user)
		.where(sql`${user.email} like ${`%.${DEMO_DOMAIN}`} and ${user.role} = 'student'`);
	if ((existing?.total ?? 0) > 0) {
		console.log(`\nOs dados de demonstração já existem (${existing.total} estudantes). Nada mais a fazer.`);
		printAccess();
		process.exit(0);
	}

	const passwordHash = await hashPassword(DEMO_PASSWORD);
	const assignees = [
		[staff.comercial, 0.7],
		[staff.admin, 0.3],
	] as const;

	const summary = await db.transaction(async (tx) => {
		// ----- Programas: edições, vagas e gratuitidade -----
		for (const edition of COURSE_EDITIONS) {
			await tx
				.update(courses)
				.set({
					startDate: addDays(TODAY, edition.start),
					endDate: addDays(TODAY, edition.end),
					seats: edition.seats,
					isFree: edition.free,
				})
				.where(sql`${courses.slug} = ${edition.slug} and ${courses.startDate} is null`);
		}

		const categoryRows = await tx.select({ id: categories.id, slug: categories.slug }).from(categories);
		for (const demo of DEMO_COURSES) {
			const [created] = await tx
				.insert(courses)
				.values({
					slug: demo.slug,
					title: { pt: demo.title, en: demo.titleEn },
					excerpt: { pt: "Programa criado para demonstração do backoffice.", en: "Programme created to demonstrate the back office." },
					imageUrl: "/assets/img/courses/1.jpg",
					durationMinutes: 16 * 60,
					offerType: demo.category === "gestao" ? "executive" : "technical",
					audienceLevels: ["manage", "execute"],
					status: demo.status,
					createdAt: at(-int(20, 120), 11),
				})
				.onConflictDoNothing({ target: courses.slug })
				.returning({ id: courses.id });
			const category = categoryRows.find((row) => row.slug === demo.category);
			if (created && category) {
				await tx.insert(courseCategories).values({ courseId: created.id, categoryId: category.id }).onConflictDoNothing();
			}
		}

		const courseRows = await tx
			.select({
				id: courses.id,
				slug: courses.slug,
				title: courses.title,
				status: courses.status,
				instructorId: courses.instructorId,
				startDate: courses.startDate,
				endDate: courses.endDate,
				modality: courses.modality,
				isFree: courses.isFree,
			})
			.from(courses);
		const bySlug = new Map(courseRows.map((row) => [row.slug, row]));
		const published = courseRows.filter((row) => row.status === "published");
		if (!published.length) throw new Error("Não há programas publicados. Corra primeiro: npm run db:seed");

		// ----- Formador ligado à conta e a três programas -----
		const [profile] = await tx
			.insert(instructorProfiles)
			.values({
				userId: staff.formador.id,
				slug: "demo-mateus-lukamba",
				name: staff.formador.name,
				headline: { pt: "Formador de liderança e comunicação", en: "Leadership and communication trainer" },
				bio: {
					pt: "Perfil de demonstração: formador com experiência em equipas operacionais e chefias intermédias.",
					en: "Demo profile: trainer with experience in operational teams and middle management.",
				},
				photoUrl: "/assets/img/academia/formador-a.jpg",
				createdAt: at(-260, 9),
			})
			.onConflictDoNothing({ target: instructorProfiles.slug })
			.returning({ id: instructorProfiles.id });
		const instructorId =
			profile?.id ??
			(await tx.select({ id: instructorProfiles.id }).from(instructorProfiles).where(eq(instructorProfiles.slug, "demo-mateus-lukamba")))[0].id;
		for (const slug of INSTRUCTOR_COURSES) {
			const course = bySlug.get(slug);
			if (!course) continue;
			// Mantém o formador que o programa já tinha (o site mostra as ligações quando existem).
			const links = [{ courseId: course.id, instructorId, sortOrder: 1 }];
			if (course.instructorId && course.instructorId !== instructorId) {
				links.unshift({ courseId: course.id, instructorId: course.instructorId, sortOrder: 0 });
			}
			await tx.insert(courseInstructors).values(links).onConflictDoNothing();
		}

		// ----- Estudantes (12 meses) -----
		const usedEmails = new Set<string>();
		const students = Array.from({ length: 60 }, () => {
			const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
			let email = `${ascii(name)}.${DEMO_DOMAIN}`;
			for (let suffix = 2; usedEmails.has(email); suffix++) email = `${ascii(name)}${suffix}.${DEMO_DOMAIN}`;
			usedEmails.add(email);
			// Mais registos nos meses recentes.
			const daysAgo = Math.floor(chance(0.45) ? rand() * 360 : 360 * (1 - Math.sqrt(rand())));
			const createdAt = at(-Math.max(1, daysAgo), int(8, 21), int(0, 59));
			return { id: authId(), name, email, createdAt };
		});
		await tx.insert(user).values(
			students.map((student, index) => ({
				id: student.id,
				name: student.name,
				email: student.email,
				emailVerified: false,
				role: "student",
				createdAt: student.createdAt,
				updatedAt: student.createdAt,
				// Uma conta bloqueada, para o indicador e a listagem.
				banned: index === 7,
				banReason: index === 7 ? "Conta de demonstração bloqueada: dados de registo inválidos." : null,
			}))
		);
		// Todas entram com a palavra-passe de demonstração.
		await tx.insert(account).values(
			students.map((student) => ({
				id: authId(),
				accountId: student.id,
				providerId: "credential",
				userId: student.id,
				password: passwordHash,
				createdAt: student.createdAt,
				updatedAt: student.createdAt,
			}))
		);
		// Último acesso de parte das contas (sessões já expiradas ou a expirar).
		const sessions = students
			.filter(() => chance(0.6))
			.map((student) => {
				const span = NOW.getTime() - student.createdAt.getTime();
				const seen = new Date(student.createdAt.getTime() + Math.floor(span * (0.4 + rand() * 0.6)));
				return {
					id: authId(),
					token: randomBytes(24).toString("base64url"),
					userId: student.id,
					createdAt: seen,
					updatedAt: seen,
					expiresAt: new Date(seen.getTime() + 7 * DAY),
					userAgent: "Mozilla/5.0 (demonstração)",
				};
			});
		if (sessions.length) await tx.insert(session).values(sessions);

		// ----- Inscrições -----
		const enrolmentRows: (typeof enrollments.$inferInsert)[] = [];
		for (const [slug, target] of Object.entries(ENROLMENT_TARGETS)) {
			const course = bySlug.get(slug);
			if (!course?.startDate) continue;
			const start = luandaStartOfDay(course.startDate, 9);
			const end = luandaStartOfDay(course.endDate ?? course.startDate, 17);
			const isPast = end < NOW;
			const isRunning = !isPast && start <= NOW;
			// As inscrições fecham na véspera do início (ou agora, se ainda não começou).
			const closes = Math.min(NOW.getTime() - HOUR, start.getTime() - 12 * HOUR);
			const eligible = shuffle(students).filter((student) => student.createdAt.getTime() < closes - HOUR);
			for (const student of eligible.slice(0, target)) {
				const opens = Math.max(student.createdAt.getTime() + 10 * 60_000, closes - 60 * DAY);
				const createdAt = new Date(opens + Math.floor(rand() * Math.max(1, closes - opens)));
				const completed = isPast && chance(0.85);
				enrolmentRows.push({
					userId: student.id,
					courseId: course.id,
					createdAt,
					status: completed ? "completed" : isPast || isRunning ? (chance(0.8) ? "in_progress" : "not_started") : "not_started",
					progress: completed ? 100 : isPast ? int(40, 90) : isRunning ? int(10, 60) : 0,
					completedAt: completed ? new Date(end.getTime() + int(1, 40) * HOUR) : null,
				});
			}
		}
		// Quem tem "em curso" tem progresso; quem não começou fica a zero.
		for (const row of enrolmentRows) if (row.status === "not_started") row.progress = 0;
		if (enrolmentRows.length) await tx.insert(enrollments).values(enrolmentRows).onConflictDoNothing();

		// ----- Pedidos (8 meses) com cronologia -----
		const popularity = shuffle(published).map((course, index) => [course, 1 / (index + 2) ** 0.8] as const);
		const titled = (course: (typeof published)[number]) => course.title.pt.trim();
		const contacts = Array.from({ length: 150 }, (_, index) => {
			const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
			const company = pick(COMPANIES);
			return {
				name,
				email: `${ascii(name)}${index + 1}@example.${pick(["com", "org", "net"])}`,
				company,
				jobTitle: pick(JOB_TITLES),
				phone: `+244 900 ${String(int(100, 999))} ${String(int(100, 999))}`,
			};
		});

		type Draft = typeof companyRequests.$inferInsert & { id: string; createdAt: Date };
		const requests: Draft[] = [];
		const events: (typeof requestEvents.$inferInsert)[] = [];
		const audits: (typeof auditLog.$inferInsert)[] = [];
		const leadAudits: (typeof auditLog.$inferInsert)[] = [];

		const moments = Array.from({ length: 260 }, () => sampleMoment(240)).sort((a, b) => a.getTime() - b.getTime());
		for (const createdAt of moments) {
			const kind = weighted<LeadKind>([
				["catalogue", 26],
				["proposal", 18],
				["enrolment", 16],
				["brochure", 14],
				["interest", 14],
				["conversation", 12],
			]);
			// Um terço dos pedidos vem de quem já tinha feito outro.
			const contact = requests.length > 20 && chance(0.3) ? contacts[int(0, Math.min(40, contacts.length - 1))] : pick(contacts);
			const course = weighted(popularity);
			const coursePage = `/courses/${course.slug}`;

			let origin: string | null = coursePage;
			let programme: string | null = titled(course);
			let courseId: string | null = course.id;
			const lines: string[] = [];
			let participants: number | null = null;
			let trainingAreas = programme;
			let companyName = LEAD_NO_COMPANY;
			let jobTitle: string | null = null;
			let phone: string | null = null;
			let contactName = contact.name;

			const noCourse = () => {
				programme = null;
				courseId = null;
			};

			if (kind === "catalogue") {
				origin = weighted([["/", 3], ["/catalogo", 4], ["/parceiros", 1], ["/orientador", 1], ["/noticias", 1]]);
				courseId = null;
				programme = chance(0.7) ? "Catálogo de Formação 2026" : null;
				trainingAreas = programme ?? leadKindLabels.catalogue;
				if (chance(0.3)) contactName = contact.email;
			} else if (kind === "brochure") {
				if (chance(0.15)) origin = "/catalogo";
				companyName = contact.company;
				jobTitle = contact.jobTitle;
			} else if (kind === "proposal") {
				origin = weighted([["/parceiros", 35], [coursePage, 30], ["/", 15], ["/orientador", 10], ["/contact", 10]]);
				if (origin !== coursePage) {
					noCourse();
					if (chance(0.25)) programme = pick(THEMES);
				}
				companyName = contact.company;
				jobTitle = chance(0.6) ? contact.jobTitle : null;
				phone = contact.phone;
				const headcount = weighted([
					[{ value: 10, label: "1 a 10" }, 4],
					[{ value: 30, label: "11 a 30" }, 4],
					[{ value: 31, label: "Mais de 30" }, 2],
				]);
				participants = headcount.value;
				lines.push(leadHeadcountLine(headcount.label));
				trainingAreas = pick(NEEDS);
			} else if (kind === "conversation") {
				origin = weighted([["/orientador", 40], ["/", 20], ["/contact", 15], [coursePage, 15], ["/about", 10]]);
				if (origin !== coursePage) noCourse();
				phone = contact.phone;
				lines.push(pick(SUBJECTS));
				lines.push(`Contacto em nome de: ${pick(["Uma empresa", "Um particular", "Uma instituição pública"])}`);
				lines.push(`Melhor período para o contacto: ${pick(["Manhã", "Tarde", "Fim do dia"])}`);
				if (chance(0.4)) lines.push(`WhatsApp: ${contact.phone}`);
				trainingAreas = programme ?? leadKindLabels.conversation;
			} else if (kind === "interest") {
				if (chance(0.2)) origin = "/calendario";
			} else {
				if (chance(0.1)) origin = "/calendario";
				phone = contact.phone;
				lines.push(`Quem paga a formação: ${pick(["Eu próprio", "A minha empresa"])}`);
			}

			// Estado conforme a idade do pedido.
			const ageDays = (NOW.getTime() - createdAt.getTime()) / DAY;
			const stage = weighted<"new" | "in_progress" | "closed">(
				ageDays > 21
					? [["closed", 86], ["in_progress", 10], ["new", 4]]
					: ageDays > 7
						? [["closed", 55], ["in_progress", 30], ["new", 15]]
						: ageDays > 2
							? [["closed", 20], ["in_progress", 40], ["new", 40]]
							: [["new", 80], ["in_progress", 20]]
			);

			const request: Draft = {
				id: randomUUID(),
				kind,
				programme,
				courseId,
				origin,
				companyName,
				contactName,
				jobTitle,
				email: contact.email,
				phone,
				participants,
				trainingAreas: trainingAreas ?? leadKindLabels[kind],
				modality: "undecided",
				message: lines.join("\n") || null,
				privacyConsent: true,
				status: "new",
				createdAt,
				updatedAt: createdAt,
			};
			requests.push(request);

			const who = `${contactName}`;
			const audit = (actor: Staff, action: string, text: string, when: Date, metadata: Record<string, unknown> = {}) =>
				leadAudits.push({
					actorId: actor.id,
					actorName: actor.name,
					actorRole: actor.role,
					action,
					entityType: "lead",
					entityId: request.id,
					summary: text,
					metadata,
					createdAt: when,
				});
			const event = (actor: Staff, type: "status" | "assigned" | "note" | "outcome", data: Record<string, unknown>, when: Date) => {
				events.push({ requestId: request.id, actorId: actor.id, actorName: actor.name, type, data, createdAt: when });
				request.handledBy = actor.id;
				request.updatedAt = when;
			};

			// Pedido novo: alguns já têm responsável, sem mais nada.
			if (stage === "new") {
				if (chance(0.15)) {
					const assignee = weighted(assignees);
					const when = addBusinessHours(createdAt, 0.5 + rand() * 6);
					if (when < NOW) {
						request.assignedTo = assignee.id;
						request.firstResponseAt = when;
						event(staff.admin, "assigned", { from: null, to: assignee.id, fromName: null, toName: assignee.name }, when);
						audit(staff.admin, "lead.assign", `Atribuiu o pedido de ${who} a ${assignee.name}.`, when, { to: assignee.id });
					}
				}
				continue;
			}

			// Primeira resposta: a maioria dentro do prazo de dois dias úteis.
			const delay = weighted([
				[() => 0.3 + rand() * 5.7, 55],
				[() => 6 + rand() * 12, 25],
				[() => 18 + rand() * 42, 20],
			])();
			const responded = addBusinessHours(createdAt, delay);
			if (responded >= NOW) continue;

			const assignee = chance(0.92) ? weighted(assignees) : null;
			const actor = assignee ?? staff.comercial;
			request.firstResponseAt = responded;
			request.status = "in_progress";
			if (assignee) {
				request.assignedTo = assignee.id;
				event(actor, "assigned", { from: null, to: assignee.id, fromName: null, toName: assignee.name }, responded);
				audit(actor, "lead.assign", `Atribuiu o pedido de ${who} a ${assignee.name}.`, responded, { to: assignee.id });
			}
			const started = new Date(responded.getTime() + 60_000);
			event(actor, "status", { from: "new", to: "in_progress" }, started);
			audit(actor, "lead.status", `Alterou o estado do pedido de ${who} para "${companyRequestStatusLabels.in_progress}".`, started, {
				from: "new",
				to: "in_progress",
			});

			let cursor = started;
			for (let note = int(0, 2); note > 0; note--) {
				const when = addBusinessHours(cursor, 1 + rand() * 14);
				if (when >= NOW) break;
				const text = pick(NOTES);
				event(actor, "note", { text }, when);
				if (chance(0.3)) audit(actor, "lead.note", `Adicionou uma nota ao pedido de ${who}.`, when);
				request.internalNotes = text;
				cursor = when;
			}

			if (stage !== "closed") continue;
			const closedAt = addBusinessHours(cursor, kind === "catalogue" ? 0.2 + rand() * 4 : 4 + rand() * 80);
			if (closedAt >= NOW) continue;

			const outcome = weighted<LeadOutcome | null>(
				kind === "proposal"
					? [["won", 32], ["lost", 38], ["unqualified", 12], [null, 18]]
					: kind === "conversation"
						? [["won", 22], ["lost", 30], ["unqualified", 25], [null, 23]]
						: kind === "enrolment"
							? [["won", 60], ["lost", 20], ["unqualified", 8], [null, 12]]
							: kind === "brochure"
								? [["won", 10], ["lost", 20], ["unqualified", 20], [null, 50]]
								: kind === "interest"
									? [["won", 15], ["lost", 10], [null, 75]]
									: [["won", 3], ["unqualified", 12], [null, 85]]
			);
			if (outcome) {
				const reason = pick(REASONS[outcome]);
				const when = new Date(closedAt.getTime() - 60_000);
				request.outcome = outcome;
				request.outcomeReason = reason;
				event(actor, "outcome", { outcome, reason }, when);
				audit(actor, "lead.outcome", `Registou o resultado "${leadOutcomeLabels[outcome]}" no pedido de ${who}.`, when, {
					outcome,
					reason,
				});
			}
			request.status = "closed";
			request.closedAt = closedAt;
			event(actor, "status", { from: "in_progress", to: "closed" }, closedAt);
			audit(actor, "lead.status", `Alterou o estado do pedido de ${who} para "${companyRequestStatusLabels.closed}".`, closedAt, {
				from: "in_progress",
				to: "closed",
			});
		}

		for (let index = 0; index < requests.length; index += 100) {
			await tx.insert(companyRequests).values(requests.slice(index, index + 100));
		}
		for (let index = 0; index < events.length; index += 500) {
			await tx.insert(requestEvents).values(events.slice(index, index + 500));
		}

		// ----- Notícias -----
		const postRows = DEMO_POSTS.map((post) => {
			const when = at(-post.daysAgo, int(9, 16), int(0, 59));
			return {
				slug: post.slug,
				title: { pt: post.title, en: post.titleEn },
				excerpt: {
					pt: "Texto de demonstração para ver a listagem e os indicadores de notícias.",
					en: "Demo text to preview the news list and indicators.",
				},
				category: { pt: post.category[0], en: post.category[1] },
				body: {
					pt: paragraph("Conteúdo de demonstração. Substitua por uma notícia real antes de publicar."),
					en: paragraph("Demo content. Replace it with a real article before publishing."),
				},
				coverImageUrl: post.cover,
				isFeatured: Boolean(post.featured),
				status: post.status,
				publishedAt: post.status === "published" ? when : null,
				authorId: staff.editor.id,
				createdAt: new Date(when.getTime() - int(2, 72) * HOUR),
				updatedAt: when,
			};
		});
		await tx.insert(posts).values(postRows).onConflictDoNothing({ target: posts.slug });

		// ----- Registo de actividade -----
		const log = (actor: Staff, action: string, entityType: string, entityId: string | null, text: string, when: Date, metadata: Record<string, unknown> = {}) =>
			audits.push({ actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, entityType, entityId, summary: text, metadata, createdAt: when });

		for (const person of Object.values(staff)) {
			if (person.id === staff.admin.id) continue;
			log(staff.admin, "user.create", "user", person.id, `Criou a conta de ${person.name} com o perfil ${ROLE_LABELS[person.role]}.`, at(-int(250, 330), 10, int(0, 59)), { role: person.role });
		}
		const bannedStudent = students[7];
		log(staff.admin, "user.ban", "user", bannedStudent.id, `Bloqueou a conta de ${bannedStudent.name}.`, at(-int(3, 20), 15, 12), {
			reason: "Dados de registo inválidos.",
		});
		log(staff.formacao, "instructor.create", "instructor", instructorId, `Criou o formador "${staff.formador.name}".`, at(-260, 9, 5));
		log(staff.admin, "instructor.link", "instructor", instructorId, `Ligou a conta de ${staff.formador.name} ao formador "${staff.formador.name}".`, at(-259, 11, 40), {
			userId: staff.formador.id,
		});
		for (const edition of COURSE_EDITIONS) {
			const course = bySlug.get(edition.slug);
			if (!course) continue;
			log(staff.formacao, "course.update", "course", course.id, `Editou o programa "${course.title.pt}".`, at(Math.min(-2, edition.start - int(30, 60)), int(9, 16), int(0, 59)), {
				fields: ["startDate", "endDate", "seats"],
			});
		}
		for (const demo of DEMO_COURSES) {
			const course = bySlug.get(demo.slug);
			if (course) log(staff.formacao, "course.create", "course", course.id, `Criou o programa "${demo.title}".`, at(-int(20, 120), 11, int(0, 59)));
		}
		const insertedPosts = await tx.select({ id: posts.id, slug: posts.slug }).from(posts).where(like(posts.slug, "demo-%"));
		for (const post of DEMO_POSTS) {
			const row = insertedPosts.find((item) => item.slug === post.slug);
			if (!row) continue;
			log(staff.editor, "post.create", "post", row.id, `Criou a notícia "${post.title}".`, at(-post.daysAgo - 1, 10, int(0, 59)));
			if (post.status === "published") {
				log(staff.editor, "post.status", "post", row.id, `Publicou a notícia "${post.title}".`, at(-post.daysAgo, 16, int(0, 59)), { to: "published" });
			}
		}
		for (const daysAgo of [2, 9, 16, 30, 44, 61, 93]) {
			log(staff.direccao, "report.request", "report", null, `Pediu o relatório "${pick(["Pedidos do site", "Inscrições", "Cursos e ocupação"])}".`, at(-daysAgo, 8, int(5, 55)));
		}
		for (const daysAgo of [1, 8, 15, 29, 57]) {
			log(staff.comercial, "lead.export", "lead", null, `Exportou ${int(40, 180)} pedidos para Excel.`, at(-daysAgo, 17, int(0, 40)), { format: "xlsx" });
		}
		log(staff.admin, "email.retry", "email", null, "Repetiu o envio de um e-mail falhado.", at(-4, 9, 31));
		// Das acções sobre pedidos, fica uma amostra (as restantes estão na cronologia de cada pedido).
		audits.push(...shuffle(leadAudits).slice(0, 70));
		audits.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime());
		const pastAudits = audits.filter((row) => (row.createdAt as Date) < NOW);
		await tx.insert(auditLog).values(pastAudits);

		// ----- Fila de e-mails (todos os estados) -----
		// Destinatários sempre em example.com; published_at preenchido, para que um
		// worker ligado a esta base de dados não volte a publicar os pendentes.
		const jobs: (typeof emailJobs.$inferInsert)[] = [];
		const sent = (created: Date) => new Date(created.getTime() + int(3, 90) * 1000);
		const recent = requests.filter((row) => row.kind !== "catalogue").slice(-16);
		recent.forEach((row, index) => {
			const fresh = NOW.getTime() - row.createdAt.getTime() < 6 * HOUR;
			const state = fresh ? "pending" : index % 7 === 3 ? "failed" : "sent";
			const base = {
				status: state,
				priority: 4,
				attempts: state === "sent" ? 1 : state === "failed" ? 5 : 0,
				publishedAt: new Date(row.createdAt.getTime() + 1000),
				sentAt: state === "sent" ? sent(row.createdAt) : null,
				lastError: state === "failed" ? pick(SMTP_ERRORS) : null,
				createdAt: row.createdAt,
			} as const;
			jobs.push({
				...base,
				template: "company_request_received",
				to: row.email,
				payload: { name: row.contactName, companyName: row.companyName, kind: row.kind, programme: row.courseId ? row.programme : null },
				dedupeKey: `company_request_received:${row.id}`,
			});
			jobs.push({
				...base,
				status: state === "failed" ? "sent" : state,
				attempts: state === "pending" ? 0 : 1,
				sentAt: state === "pending" ? null : sent(row.createdAt),
				lastError: null,
				template: "company_request_notification",
				to: `academia.${DEMO_DOMAIN}`,
				payload: {
					requestId: row.id,
					kind: row.kind,
					programme: row.programme ?? null,
					origin: row.origin ?? null,
					companyName: row.companyName,
					contactName: row.contactName,
					jobTitle: row.jobTitle ?? null,
					email: row.email,
					phone: row.phone ?? null,
					sector: null,
					participants: row.participants ?? null,
					trainingAreas: row.trainingAreas,
					modality: "undecided",
					message: row.message ?? null,
					createdAt: row.createdAt.toISOString(),
				},
				dedupeKey: `company_request_notification:${row.id}`,
			});
		});
		const sample = bySlug.get("primeiros-socorros-i") ?? published[0];
		const mailCourse = {
			title: sample.title.pt,
			slug: sample.slug,
			startDate: sample.startDate,
			endDate: sample.endDate,
			modality: sample.modality,
		};
		const extra: { template: string; to: string; payload: Record<string, unknown>; state: "sent" | "pending" | "processing" | "failed"; hoursAgo: number; retry?: boolean }[] = [
			...[2, 20, 50, 110, 300, 700, 1300].map((hoursAgo, index) => ({
				template: "catalog",
				to: contacts[index].email,
				payload: { requestedAt: new Date(NOW.getTime() - hoursAgo * HOUR).toISOString() },
				state: index === 4 ? ("failed" as const) : ("sent" as const),
				hoursAgo,
			})),
			...[5, 30, 100, 260, 500, 900].map((hoursAgo, index) => ({
				template: "enrollment_confirmation",
				to: students[index].email,
				payload: { name: students[index].name, courses: [mailCourse] },
				state: "sent" as const,
				hoursAgo,
			})),
			...[1, 26, 170].map((hoursAgo, index) => ({
				template: "password_reset",
				to: students[index + 10].email,
				payload: { name: students[index + 10].name, url: "https://example.com/reset-password?token=demo" },
				state: index === 2 ? ("failed" as const) : ("sent" as const),
				hoursAgo,
			})),
			...[3, 51].map((hoursAgo, index) => ({
				template: "admin_report",
				to: staff.direccao.email,
				payload: {
					name: staff.direccao.name,
					report: index ? "enrollments" : "companyRequests",
					filters: {},
					filterSummary: [],
					requestedAt: new Date(NOW.getTime() - hoursAgo * HOUR).toISOString(),
					// Quem pediu: sem este id, um reenvio seria recusado (lib/mail/report-access.ts).
					requestedBy: staff.direccao.id,
				},
				state: "sent" as const,
				hoursAgo,
			})),
			...[22, 23].map((hoursAgo, index) => ({
				template: "course_reminder",
				to: students[index + 20].email,
				payload: { name: students[index + 20].name, course: mailCourse },
				state: "sent" as const,
				hoursAgo,
			})),
			{ template: "course_feedback", to: students[30].email, payload: { name: students[30].name, course: mailCourse, feedbackUrl: "https://example.com/feedback" }, state: "failed", hoursAgo: 70 },
			{ template: "catalog", to: contacts[20].email, payload: { requestedAt: NOW.toISOString() }, state: "processing", hoursAgo: 0.05 },
			{ template: "enrollment_confirmation", to: students[31].email, payload: { name: students[31].name, courses: [mailCourse] }, state: "processing", hoursAgo: 0.1 },
			{ template: "course_reminder", to: students[32].email, payload: { name: students[32].name, course: mailCourse }, state: "pending", hoursAgo: 0.4, retry: true },
			{ template: "catalog", to: contacts[21].email, payload: { requestedAt: NOW.toISOString() }, state: "pending", hoursAgo: 1.5, retry: true },
			{ template: "password_reset", to: students[33].email, payload: { name: students[33].name, url: "https://example.com/reset-password?token=demo" }, state: "pending", hoursAgo: 0.2 },
		];
		for (const job of extra) {
			const createdAt = new Date(NOW.getTime() - job.hoursAgo * HOUR);
			jobs.push({
				template: job.template,
				to: job.to,
				payload: job.payload,
				status: job.state,
				priority: job.template === "password_reset" ? 10 : 4,
				attempts: job.state === "sent" ? 1 : job.state === "failed" ? 5 : job.retry ? 2 : job.state === "processing" ? 1 : 0,
				publishedAt: new Date(createdAt.getTime() + 1000),
				sentAt: job.state === "sent" ? sent(createdAt) : null,
				lastError: job.state === "failed" || job.retry ? pick(SMTP_ERRORS) : null,
				createdAt,
			});
		}
		await tx.insert(emailJobs).values(jobs).onConflictDoNothing();

		return {
			students: students.length,
			sessions: sessions.length,
			enrolments: enrolmentRows.length,
			requests: requests.length,
			events: events.length,
			posts: postRows.length,
			audits: pastAudits.length,
			emails: jobs.length,
		};
	});

	// Os estudantes criados aqui não passam pelo better-auth: confirma que as contas ficaram ligadas.
	const [linked] = await db
		.select({ total: sql<number>`count(*)::int` })
		.from(account)
		.where(inArray(account.userId, db.select({ id: user.id }).from(user).where(like(user.email, `%.${DEMO_DOMAIN}`))));

	console.log("\nDados de demonstração criados:");
	console.log(`  estudantes ............ ${summary.students} (${summary.sessions} com último acesso)`);
	console.log(`  inscrições ............ ${summary.enrolments}`);
	console.log(`  pedidos ............... ${summary.requests} (${summary.events} registos de cronologia)`);
	console.log(`  notícias .............. ${summary.posts}`);
	console.log(`  registo de actividade . ${summary.audits}`);
	console.log(`  e-mails na fila ....... ${summary.emails}`);
	console.log(`  contas com palavra-passe: ${linked?.total ?? 0}`);
	printAccess();
	process.exit(0);
}

function printAccess() {
	console.log("\nAcesso (em /backoffice/login):");
	for (const person of STAFF) {
		console.log(`  ${ROLE_LABELS[person.role].padEnd(22)} ${person.key}.${DEMO_DOMAIN}`);
	}
	console.log(
		process.env.DEMO_PASSWORD
			? "  Palavra-passe: a indicada em DEMO_PASSWORD."
			: `  Palavra-passe (por omissão; defina DEMO_PASSWORD para outra): ${DEMO_PASSWORD}`
	);
	console.log("  Os estudantes (*.demo@example.com) usam a mesma palavra-passe, em /login.");
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
