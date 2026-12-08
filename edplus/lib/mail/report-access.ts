// Acesso de quem pediu um relatório em Excel (template "admin_report"), verificado
// de novo no momento em que o ficheiro é gerado. O pedido só confirma o acesso quando
// entra na fila; o worker pode gerá-lo horas depois (novas tentativas, RabbitMQ em baixo)
// e o administrador pode repetir um envio falhado semanas depois. Entretanto a conta
// pode ter sido bloqueada, apagada, mudado de perfil ou de e-mail: o livro é construído
// com os dados do momento e não deve sair para quem já não os pode ver.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { canRequestReport, isReportType } from "@/lib/reports";
import type { EmailJobPayloads } from "./jobs";

export const REPORT_ACCESS_REVOKED_MESSAGE = "Quem pediu este relatório já não tem acesso aos dados.";

// Erro definitivo: repetir a tentativa não muda nada enquanto o acesso não for reposto.
// `permanent` permite ao worker marcar o envio como falhado sem esperar pelas novas tentativas.
export class ReportAccessError extends Error {
	readonly permanent = true;

	constructor(message = REPORT_ACCESS_REVOKED_MESSAGE) {
		super(message);
		this.name = "ReportAccessError";
	}
}

type ReportPayload = Pick<EmailJobPayloads["admin_report"], "report" | "requestedBy">;

// Verdadeiro quando a conta que pediu o relatório existe, não está bloqueada, ainda tem
// o e-mail para onde o envio vai (`to`) e o perfil ainda pode pedir este relatório.
// Pedidos antigos, gravados sem `requestedBy`, são recusados: não há como saber quem os fez.
export async function reportRequesterHasAccess(payload: unknown, to?: string): Promise<boolean> {
	if (!payload || typeof payload !== "object") return false;
	const { report, requestedBy } = payload as Partial<ReportPayload>;
	if (!isReportType(report) || typeof requestedBy !== "string" || !requestedBy) return false;

	const [account] = await db
		.select({ email: user.email, role: user.role, banned: user.banned, banExpires: user.banExpires })
		.from(user)
		.where(eq(user.id, requestedBy))
		.limit(1);
	if (!account) return false;

	// Mesma regra de bloqueio da sessão do backoffice (lib/admin-auth.ts).
	const banActive = !!account.banned && (!account.banExpires || account.banExpires.getTime() > Date.now());
	if (banActive) return false;

	// O ficheiro só segue para o endereço que a conta tem hoje.
	if (to !== undefined && account.email.trim().toLowerCase() !== to.trim().toLowerCase()) return false;

	return canRequestReport(account.role, report);
}

// Lança ReportAccessError quando quem pediu o relatório já não tem acesso aos dados.
export async function assertReportRequesterAccess(payload: unknown, to?: string): Promise<void> {
	if (!(await reportRequesterHasAccess(payload, to))) throw new ReportAccessError();
}
