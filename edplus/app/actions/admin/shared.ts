// Utilitários comuns às server actions do backoffice. Este ficheiro NÃO é "use server":
// nada do que aqui está fica exposto como acção chamável pelo browser.

import { db } from "@/db";
import type { Localized } from "@/db/schema";
import { NOT_AUTHORISED_MESSAGE } from "@/lib/admin-auth";
import { isUniqueViolation, reportDbError } from "@/lib/content";

// Transacção do Drizzle (o argumento de db.transaction).
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Resultado de uma acção: { ok: true, ...dados } ou { ok: false, error, field? }.
// `field` indica o campo do formulário a que o erro diz respeito, quando há um.
export type ActionFailure = { ok: false; error: string; field?: string };
export type ActionResult<T extends object = object> = ({ ok: true } & T) | ActionFailure;

// Erro com mensagem para o utilizador (validação ou regra de negócio). Tudo o resto
// que for lançado é tratado como falha técnica e nunca chega à interface.
export class ActionError extends Error {
	field?: string;

	constructor(message: string, field?: string) {
		super(message);
		this.name = "ActionError";
		this.field = field;
	}
}

export function fail(error: string, field?: string): ActionFailure {
	return field ? { ok: false, error, field } : { ok: false, error };
}

// Converte o que foi lançado na resposta da acção: mensagens de ActionError e
// "Não autorizado." seguem tal e qual; o resto fica no log e devolve `fallback`.
export function actionFailure(scope: string, error: unknown, fallback: string): ActionFailure {
	if (error instanceof ActionError) return fail(error.message, error.field);
	if (error instanceof Error && error.message === NOT_AUTHORISED_MESSAGE) {
		return fail(NOT_AUTHORISED_MESSAGE);
	}
	return fail(reportDbError(scope, error, fallback));
}

export { isUniqueViolation };

type PgError = { code?: string; cause?: PgError };

// O Drizzle embrulha o erro do Postgres em `cause`. 23503 = chave estrangeira.
export function isForeignKeyViolation(error: unknown) {
	const outer = error as PgError | undefined;
	return outer?.code === "23503" || outer?.cause?.code === "23503";
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
	return typeof value === "string" && UUID_PATTERN.test(value);
}

// Os dados de uma acção vêm do browser: os tipos do TypeScript não os garantem.
export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Texto limpo, ou undefined quando o campo não foi enviado ("manter o que está").
export function optionalText(value: unknown, max: number): string | undefined {
	if (value === undefined || value === null) return undefined;
	return String(value).trim().slice(0, max);
}

// Junta os textos enviados ao valor guardado: o idioma que não veio mantém-se.
export function mergeLocalized(current: Localized, pt: string | undefined, en: string | undefined): Localized {
	return { pt: pt ?? current.pt, en: en ?? current.en };
}

// Aspas para os nomes nas frases do registo de actividade.
export function quoted(value: string) {
	return `"${value}"`;
}
