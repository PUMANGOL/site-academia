import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { nextCookies } from "better-auth/next-js";
import { admin, username } from "better-auth/plugins";
import { adminAc, userAc } from "better-auth/plugins/admin/access";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { EMAIL_PRIORITY } from "@/lib/mail/jobs";
import { enqueueEmail } from "@/lib/mail/queue";
import { DEFAULT_USER_ROLE, USER_ROLES } from "@/lib/roles";

// Papéis do plugin de administração do better-auth (criar, banir e desbloquear contas a partir
// das acções do servidor): só o perfil "admin" os pode usar. Os outros perfis ficam
// declarados sem permissões, para o plugin recusar valores de perfil desconhecidos.
// O que cada perfil faz no backoffice decide-se em lib/permissions.ts, não aqui.
const adminPluginRoles = Object.fromEntries(
	USER_ROLES.map((role) => [role, role === "admin" ? adminAc : userAc])
);

// Na Vercel, cada deployment tem o seu endereço (VERCEL_URL), o ramo tem um endereço fixo
// (VERCEL_BRANCH_URL) e o projecto tem o de produção. O better-auth só confia no baseURL e
// recusa a entrada vinda dos outros ("Invalid origin"). Juntam-se apenas os endereços deste
// projecto que a própria Vercel publica, nunca um padrão como *.vercel.app.
const vercelOrigins = [
	process.env.VERCEL_URL,
	process.env.VERCEL_BRANCH_URL,
	process.env.VERCEL_PROJECT_PRODUCTION_URL,
]
	.filter((host): host is string => Boolean(host))
	.map((host) => `https://${host}`);

const adminPlugin = admin({
	defaultRole: DEFAULT_USER_ROLE,
	adminRoles: ["admin"],
	roles: adminPluginRoles,
	bannedUserMessage:
		"A sua conta foi suspensa. Contacte a Academia Pumangol para mais informações.",
});

// O backoffice usa o plugin de administração só no servidor (auth.api.createUser, banUser e
// unbanUser em app/actions/admin/users.ts), onde as regras da Academia são verificadas e cada
// alteração fica no registo de actividade. Os mesmos endpoints publicados em /api/auth/admin/*
// deixavam um administrador saltar essas regras (mudar o próprio perfil, deixar o backoffice
// sem administradores, dar o perfil Formador sem ficha de formador, apagar contas), sem
// deixar rasto, e entrar como outra pessoa. Ficam todos desligados por HTTP (respondem 404):
// as chamadas auth.api.* no servidor não passam pelo router e continuam a funcionar.
// A lista sai do próprio plugin, para incluir também endpoints que versões futuras acrescentem.
const adminHttpPaths = Object.values(adminPlugin.endpoints)
	.map((endpoint): string => endpoint.path)
	.filter((path) => path.startsWith("/admin/"));

export const auth = betterAuth({
	appName: "Academia Pumangol",
	secret: process.env.BETTER_AUTH_SECRET,
	// Sem BETTER_AUTH_URL (pré-visualizações), usa o endereço do próprio deployment: as ligações
	// enviadas por e-mail (repor palavra-passe) deixam de apontar para localhost.
	baseURL:
		process.env.BETTER_AUTH_URL ||
		(process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"),
	trustedOrigins: vercelOrigins,
	disabledPaths: adminHttpPaths,
	database: drizzleAdapter(db, {
		provider: "pg",
		schema: {
			user: schema.user,
			session: schema.session,
			account: schema.account,
			verification: schema.verification,
		},
	}),
	emailAndPassword: {
		enabled: true,
		minPasswordLength: 8,
		resetPasswordTokenExpiresIn: 60 * 60,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url }) => {
			await enqueueEmail({
				template: "password_reset",
				to: user.email,
				payload: { name: user.name, url },
				priority: EMAIL_PRIORITY.urgent,
			});
		},
	},
	user: {
		additionalFields: {
			role: {
				type: "string",
				required: false,
				defaultValue: DEFAULT_USER_ROLE,
				input: false,
			},
		},
	},
	plugins: [
		username(),
		adminPlugin,
		nextCookies(),
	],
});
