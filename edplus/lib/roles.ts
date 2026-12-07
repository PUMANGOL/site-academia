// Perfis de acesso. O campo user.role guarda um único destes valores (texto livre
// na base de dados; a validação é feita aqui, na aplicação).
// A ordem é a de apresentação: do perfil com mais acesso ao que não tem acesso.
export const USER_ROLES = [
	"admin",
	"commercial",
	"training",
	"editor",
	"viewer",
	"instructor",
	"student",
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const DEFAULT_USER_ROLE: UserRole = "student";

// Valida um valor vindo de fora (formulário, parâmetro de pesquisa, base de dados).
export function isUserRole(value: unknown): value is UserRole {
	return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}
