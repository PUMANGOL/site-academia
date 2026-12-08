import Link from "next/link";
import { Section } from "@/app/backoffice/components/ui";
import type {
	CommercialDashboard,
	ContentDashboard,
	SystemDashboardView,
	TrainingDashboardView,
} from "@/db/queries/backoffice";
import { FIRST_RESPONSE_SLA_LABEL, formatAge } from "@/lib/backoffice-period";
import { count, links } from "./helpers";

// O que precisa de atenção agora, para os perfis que podem agir. Sai dos dados que as
// secções já carregaram (não há consultas a mais) e cada ponto leva à lista filtrada.

export type AttentionItem = {
	key: string;
	// "danger": algo falhou ou passou do prazo. "warning": está à espera de alguém.
	tone: "danger" | "warning";
	icon: string;
	title: string;
	detail: string;
	href: string;
};

// Quantos pontos se mostram: o painel aponta o essencial, as secções têm o resto.
const MAX_ITEMS = 3;


// E-mails à espera há mais de uma hora sugerem que a fila parou.
const STALE_QUEUE_MINUTES = 60;

export function buildAttention(input: {
	// Cada bloco só chega quando o perfil pode agir sobre ele (…manage) e os dados existem.
	commercial?: CommercialDashboard | null;
	training?: TrainingDashboardView | null;
	content?: ContentDashboard | null;
	emails?: SystemDashboardView["emails"];
	now: Date;
}): AttentionItem[] {
	const { commercial, training, content, emails, now } = input;
	const items: AttentionItem[] = [];

	if (commercial) {
		const { backlog } = commercial.kpis;
		if (backlog.new > 0) {
			const oldest = backlog.oldestNewAt ? formatAge(backlog.oldestNewAt, now) : null;
			items.push({
				key: "leads-new",
				tone: backlog.overdue > 0 ? "danger" : "warning",
				icon: "ph-hourglass-medium",
				title:
					backlog.new === 1
						? `1 pedido por tratar${oldest ? `, recebido ${oldest}` : ""}`
						: `${count(backlog.new, "pedido", "pedidos")} por tratar${oldest ? `, o mais antigo ${oldest}` : ""}`,
				detail:
					backlog.overdue > 0
						? `${backlog.overdue === 1 ? "1 já passou" : `${backlog.overdue} já passaram`} o prazo de ${FIRST_RESPONSE_SLA_LABEL} sem primeira resposta.`
						: `Nenhum passou o prazo de ${FIRST_RESPONSE_SLA_LABEL} sem primeira resposta.`,
				href: links.leadsNew,
			});
		}
		if (backlog.unassigned > 0) {
			items.push({
				key: "leads-unassigned",
				tone: "warning",
				icon: "ph-user-minus",
				title: `${count(backlog.unassigned, "pedido", "pedidos")} sem responsável`,
				detail: "Atribua-os para que alguém os acompanhe até ao fecho.",
				href: links.leadsUnassigned,
			});
		}
	}

	if (training) {
		// Contadas na base de dados (todas), não na lista curta de próximas edições.
		const atRisk = training.editionsAtRisk;
		if (atRisk > 0) {
			items.push({
				key: "editions-low",
				tone: "warning",
				icon: "ph-calendar-blank",
				title:
					atRisk === 1
						? "1 edição começa em menos de duas semanas com menos de metade das vagas ocupadas"
						: `${atRisk} edições começam em menos de duas semanas com menos de metade das vagas ocupadas`,
				detail: "Veja as inscrições e decida se a data se mantém.",
				href: links.editions,
			});
		}
		if (training.courses.withPastEdition > 0) {
			const past = training.courses.withPastEdition;
			// A ligação abre o separador "Sem edição marcada", que junta estes programas aos que
			// nunca tiveram data (não há lista só dos de data passada). O texto diz quantos a
			// lista tem e como reconhecer os que o alerta conta, para os números baterem.
			const listed = training.courses.withoutDate;
			items.push({
				key: "editions-past",
				tone: "warning",
				icon: "ph-calendar-x",
				title:
					past === 1
						? "1 programa publicado com a data da edição já passada"
						: `${past} programas publicados com a data da edição já passada`,
				detail:
					listed > past
						? `Na lista de ${count(listed, "programa", "programas")} sem edição marcada, ${past === 1 ? "é o assinalado" : "são os assinalados"} «Já realizada». Marque a próxima edição ou retire a data, para o site não mostrar uma edição terminada.`
						: "Marque a próxima edição ou retire a data, para o site não mostrar uma edição terminada.",
				href: links.editionsUnscheduled,
			});
		}
	}

	if (content) {
		if (content.pagesWithDraft > 0) {
			items.push({
				key: "pages-draft",
				tone: "warning",
				icon: "ph-layout",
				title: `${count(content.pagesWithDraft, "página", "páginas")} com rascunho por publicar`,
				detail: "Há alterações guardadas que o site ainda não mostra.",
				href: links.pages,
			});
		}
		if (content.posts.staleDrafts > 0) {
			const stale = content.posts.staleDrafts;
			items.push({
				key: "posts-stale",
				tone: "warning",
				icon: "ph-note-pencil",
				title:
					stale === 1
						? "1 notícia em rascunho parada há mais de 30 dias"
						: `${stale} notícias em rascunho paradas há mais de 30 dias`,
				detail: stale === 1 ? "Publique-a ou arquive-a." : "Publique-as ou arquive-as.",
				href: links.postsStale,
			});
		}
	}

	if (emails) {
		if (emails.failed > 0) {
			items.push({
				key: "emails-failed",
				tone: "danger",
				icon: "ph-warning-circle",
				title: emails.failed === 1 ? "1 e-mail falhado" : `${emails.failed} e-mails falhados`,
				detail: "Veja o erro de cada envio e tente de novo.",
				href: links.emailsFailed,
			});
		}
		if (emails.pending > 0 && (emails.oldestPendingMinutes ?? 0) >= STALE_QUEUE_MINUTES && emails.oldestPendingAt) {
			items.push({
				key: "emails-stale",
				tone: "warning",
				icon: "ph-envelope-simple",
				title: `${count(emails.pending, "e-mail", "e-mails")} à espera de envio, o mais antigo ${formatAge(emails.oldestPendingAt, now)}`,
				detail: "A fila costuma esvaziar em minutos: confirme que o envio está a funcionar.",
				href: links.emailsPending,
			});
		}
	}

	// Primeiro o que falhou ou passou do prazo; dentro de cada tom vale a ordem das secções.
	return [...items.filter((item) => item.tone === "danger"), ...items.filter((item) => item.tone === "warning")].slice(
		0,
		MAX_ITEMS
	);
}

export function AttentionBlock({ items }: { items: readonly AttentionItem[] }) {
	return (
		<Section
			id="atencao"
			title="A precisar de atenção"
			description={items.length > 0 ? "O que convém resolver primeiro, com ligação à lista respectiva." : undefined}
			className="bo-painel-section bo-painel-first"
		>
			{items.length === 0 ? (
				<p className="bo-painel-clear">
					<i className="ph ph-check-circle" aria-hidden />
					Nada precisa da sua atenção neste momento.
				</p>
			) : (
				<ul className="bo-painel-attention">
					{items.map((item) => (
						<li key={item.key}>
							<Link href={item.href} className={`bo-painel-attention-item is-${item.tone}`}>
								<span className="bo-painel-attention-icon" aria-hidden>
									<i className={`ph ${item.icon}`} />
								</span>
								<span className="bo-painel-attention-body">
									<span className="bo-painel-attention-kind">{item.tone === "danger" ? "Urgente" : "A acompanhar"}</span>
									<strong className="bo-painel-attention-title">{item.title}</strong>
									<span className="bo-painel-attention-detail">{item.detail}</span>
								</span>
								<i className="ph ph-arrow-right bo-painel-attention-arrow" aria-hidden />
							</Link>
						</li>
					))}
				</ul>
			)}
		</Section>
	);
}
