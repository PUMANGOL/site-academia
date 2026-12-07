// Peças comuns do módulo "Sistema" (utilizadores, perfis, e-mails, actividade, perfil).
// Sem "use client" nem dependências do servidor: serve as páginas e os componentes de cliente.

import { formatNumber } from "@/app/backoffice/components/ui/format";
import { BACKOFFICE_ROLES, ROLE_LABELS } from "@/lib/permissions";
import { USER_ROLES, type UserRole } from "@/lib/roles";

export const USERS_PATH = "/backoffice/utilizadores";
export const ROLES_PATH = "/backoffice/perfis";
export const EMAILS_PATH = "/backoffice/emails";
export const ACTIVITY_PATH = "/backoffice/actividade";
export const PROFILE_PATH = "/backoffice/perfil";

// Ícone de cada perfil: ajuda a distinguir os perfis numa lista longa (o nome vai sempre ao lado).
export const ROLE_ICONS: Record<UserRole, string> = {
	admin: "ph-shield-star",
	commercial: "ph-briefcase",
	training: "ph-chalkboard-teacher",
	editor: "ph-pencil-line",
	viewer: "ph-eye",
	instructor: "ph-presentation",
	student: "ph-student",
};

// Perfis da equipa (com acesso ao backoffice) e o perfil de quem só usa o site.
export const STAFF_ROLES: readonly UserRole[] = BACKOFFICE_ROLES;
export const roleOptions = (roles: readonly UserRole[] = USER_ROLES) =>
	roles.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

// "1 conta" / "12 contas".
export function plural(value: number, one: string, many: string): string {
	return `${formatNumber(value)} ${value === 1 ? one : many}`;
}

// Resumo do browser e do sistema a partir do User-Agent ("Edge em Windows").
// Basta para a pessoa reconhecer as suas sessões; não pretende identificar o aparelho.
export function describeUserAgent(userAgent: string | null | undefined): string {
	if (!userAgent) return "Aparelho desconhecido";
	const ua = userAgent;
	const browser = /Edg\//.test(ua)
		? "Edge"
		: /OPR\/|Opera/.test(ua)
			? "Opera"
			: /Firefox\//.test(ua)
				? "Firefox"
				: /Chrome\//.test(ua)
					? "Chrome"
					: /Safari\//.test(ua)
						? "Safari"
						: /node|undici|curl|axios|python/i.test(ua)
							? "Aplicação sem browser (script ou integração)"
							: "Browser desconhecido";
	const system = /Windows/.test(ua)
		? "Windows"
		: /Android/.test(ua)
			? "Android"
			: /iPhone|iPad|iPod/.test(ua)
				? "iOS"
				: /Mac OS X|Macintosh/.test(ua)
					? "macOS"
					: /Linux/.test(ua)
						? "Linux"
						: null;
	return system ? `${browser} em ${system}` : browser;
}

// Aparelho móvel, para o ícone da sessão.
export function isMobileUserAgent(userAgent: string | null | undefined): boolean {
	return !!userAgent && /Android|iPhone|iPad|iPod|Mobile/.test(userAgent);
}

// Endereço IP para mostrar: sem os zeros à esquerda e com a sequência de zeros mais longa
// abreviada ("::"). Devolve null para endereços sem informação (local ou não identificado).
export function describeIpAddress(ip: string | null | undefined): string | null {
	const value = ip?.trim();
	if (!value) return null;
	if (/^127\./.test(value) || value === "0.0.0.0") return null;
	if (!value.includes(":")) return value;
	const groups = value.split(":").map((group) => group.replace(/^0+(?=.)/, "").toLowerCase());
	if (groups.length !== 8) return value.toLowerCase();
	// Sequência de grupos "0" mais longa (pelo menos dois) passa a "::".
	let bestStart = -1;
	let bestLength = 1;
	for (let start = 0; start < 8; start += 1) {
		let length = 0;
		while (start + length < 8 && groups[start + length] === "0") length += 1;
		if (length > bestLength) {
			bestStart = start;
			bestLength = length;
		}
	}
	const short =
		bestStart < 0
			? groups.join(":")
			: `${groups.slice(0, bestStart).join(":")}::${groups.slice(bestStart + bestLength).join(":")}`;
	if (short === "::" || short === "::1") return null;
	const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(short);
	return mapped ? describeIpAddress(mapped[1]) : short;
}
