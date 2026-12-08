import Link from "next/link";
import { notFound } from "next/navigation";
import { LeadActions, LeadNoteForm } from "@/app/backoffice/components/pedidos/lead-actions";
import { LEADS_PATH, leadHrefWith, parseLeadList } from "@/app/backoffice/components/pedidos/params";
import {
	LeadOutcomeBadge,
	LeadStatusBadge,
	leadStatusLabels,
	phoneDigits,
	responseState,
} from "@/app/backoffice/components/pedidos/parts";
import {
	Alert,
	Avatar,
	DefinitionList,
	PageHeader,
	Panel,
	ProgressBar,
	StatusBadge,
	Timeline,
	buildHref,
	formatNumber,
	type DefinitionItem,
	type StatusTone,
	type TimelineItem,
} from "@/app/backoffice/components/ui";
import {
	UNKNOWN_ORIGIN_LABEL,
	getAssignableStaff,
	getLead,
	getLeadNeighbours,
	isSiteOriginPath,
	type LeadDetail,
	type LeadEvent,
} from "@/db/queries/backoffice";
import type { CompanyRequestStatus } from "@/db/schema/requests";
import type { LeadOutcome } from "@/db/schema/types";
import { requirePermission } from "@/lib/admin-auth";
import {
	FIRST_RESPONSE_SLA_BUSINESS_HOURS,
	FIRST_RESPONSE_SLA_LABEL,
	formatAge,
	formatBusinessDuration,
	formatDateTime,
} from "@/lib/backoffice-period";
import { leadOutcomeLabels } from "@/lib/leads";
import { ROLE_LABELS, can, toUserRole } from "@/lib/permissions";
import { trainingModalityLabels } from "@/lib/reports";

export const metadata = {
	title: "Pedido",
};

export const dynamic = "force-dynamic";

const text = (value: unknown) => (typeof value === "string" && value ? value : null);
const statusLabel = (value: unknown) => leadStatusLabels[value as CompanyRequestStatus] ?? String(value ?? "—");
const outcomeLabel = (value: unknown) => leadOutcomeLabels[value as LeadOutcome] ?? String(value ?? "—");

const outcomeLook: Record<LeadOutcome, { icon: string; tone: StatusTone }> = {
	won: { icon: "ph-trophy", tone: "success" },
	lost: { icon: "ph-x-circle", tone: "danger" },
	unqualified: { icon: "ph-prohibit", tone: "neutral" },
};

// Uma frase por registo da cronologia: o que mudou, por quem e quando.
function timelineItem(event: LeadEvent): TimelineItem {
	const meta = `${event.actorName ?? "Conta removida"} · ${formatDateTime(event.createdAt)}`;
	const base = { id: event.id, meta };
	const data = event.data;

	switch (event.type) {
		case "status": {
			if (data.from === "closed") {
				return { ...base, title: `Pedido reaberto: voltou a «${statusLabel(data.to)}»`, icon: "ph-arrow-counter-clockwise", tone: "warning" };
			}
			return {
				...base,
				title: `Estado alterado de «${statusLabel(data.from)}» para «${statusLabel(data.to)}»`,
				icon: data.to === "closed" ? "ph-check-circle" : "ph-arrows-clockwise",
				tone: data.to === "closed" ? "neutral" : data.to === "in_progress" ? "warning" : "info",
			};
		}
		case "assigned": {
			const toName = text(data.toName);
			const fromName = text(data.fromName);
			if (data.to) {
				return {
					...base,
					title: `Atribuído a ${toName ?? "outra pessoa"}${fromName ? ` (antes: ${fromName})` : ""}`,
					icon: "ph-user-plus",
					tone: "info",
				};
			}
			return { ...base, title: `Responsável retirado${fromName ? ` (era ${fromName})` : ""}`, icon: "ph-user-minus" };
		}
		case "outcome": {
			if (data.outcome) {
				const look = outcomeLook[data.outcome as LeadOutcome] ?? outcomeLook.unqualified;
				return {
					...base,
					title: `Resultado registado: ${outcomeLabel(data.outcome).toLowerCase()}`,
					text: text(data.reason) ?? undefined,
					icon: look.icon,
					tone: look.tone,
				};
			}
			return {
				...base,
				title: data.reopened
					? `O resultado «${outcomeLabel(data.previous)}» deixou de valer com a reabertura`
					: `Resultado retirado (era «${outcomeLabel(data.previous)}»)`,
				icon: "ph-eraser",
			};
		}
		default:
			return {
				...base,
				title: data.field === "internal_notes" ? "Nota interna" : "Nota",
				text: text(data.text) ?? undefined,
				icon: "ph-note-pencil",
			};
	}
}

const emailTemplates: Record<string, string> = {
	company_request_notification: "Aviso à equipa da Academia",
	company_request_received: "Confirmação a quem fez o pedido",
};

const emailStatus: Record<string, { label: string; tone: StatusTone }> = {
	pending: { label: "Na fila", tone: "info" },
	processing: { label: "A enviar", tone: "info" },
	sent: { label: "Enviado", tone: "success" },
	failed: { label: "Falhou", tone: "danger" },
};

function requestItems(lead: LeadDetail): DefinitionItem[] {
	const parts = lead.messageParts;
	const programme = lead.courseTitle ?? lead.programme;
	const need = lead.trainingAreas && lead.trainingAreas !== lead.programme && lead.trainingAreas !== lead.courseTitle;

	return [
		{ label: "Tipo de pedido", value: lead.kindLabel },
		{
			label: "Programa",
			value: programme ? (
				<>
					<span className="bo-strong">{programme}</span>
					{lead.courseId ? (
						<span className="bo-pedidos-links">
							<Link href={`/backoffice/cursos/${lead.courseId}`}>
								<i className="ph ph-graduation-cap" aria-hidden />
								Abrir o programa no backoffice
							</Link>
							{lead.courseSlug ? (
								<a href={`/courses/${lead.courseSlug}`} target="_blank" rel="noopener noreferrer">
									<i className="ph ph-arrow-square-out" aria-hidden />
									Ver no site
									<span className="sr-only"> (abre noutro separador)</span>
								</a>
							) : null}
						</span>
					) : (
						<span className="bo-cell-sub">Texto escrito no pedido; não corresponde a um programa do catálogo.</span>
					)}
				</>
			) : (
				<span className="bo-muted">Sem programa indicado</span>
			),
		},
		...(need ? [{ label: "Áreas ou necessidade", value: <span className="bo-pedidos-prewrap">{lead.trainingAreas}</span> }] : []),
		{ label: "Formandos", value: lead.participants ?? <span className="bo-muted">Não indicado</span> },
		...(lead.modality && lead.modality !== "undecided"
			? [{ label: "Modalidade", value: trainingModalityLabels[lead.modality] ?? lead.modality }]
			: []),
		...(lead.sector ? [{ label: "Sector", value: lead.sector }] : []),
		...(parts.profile ? [{ label: "Contacto em nome de", value: parts.profile }] : []),
		...(parts.payer ? [{ label: "Quem paga", value: parts.payer }] : []),
		...(parts.contactPeriod ? [{ label: "Melhor altura para contacto", value: parts.contactPeriod }] : []),
		{
			label: "Mensagem",
			value: parts.text ? (
				<span className="bo-pedidos-prewrap">{parts.text}</span>
			) : (
				<span className="bo-muted">O pedido não traz mensagem.</span>
			),
		},
		{
			label: "Página de origem",
			// Só um caminho do próprio site vira ligação. Outro valor (a server action pública
			// aceita qualquer texto) aparece como texto simples, para ninguém de fora pôr no
			// backoffice uma ligação à sua escolha com ar de página da Academia.
			value: isSiteOriginPath(lead.origin) ? (
				<>
					{lead.originLabel}
					<span className="bo-pedidos-links">
						<a href={lead.origin} target="_blank" rel="noopener noreferrer">
							<i className="ph ph-arrow-square-out" aria-hidden />
							{lead.origin}
							<span className="sr-only"> (abre noutro separador)</span>
						</a>
					</span>
				</>
			) : lead.origin ? (
				<>
					{UNKNOWN_ORIGIN_LABEL}
					<span className="bo-muted bo-pedidos-origin-raw">
						Valor recebido, que não é uma página do site: {lead.origin}
					</span>
				</>
			) : (
				<span className="bo-muted">Sem origem registada</span>
			),
		},
		{ label: "Recebido", value: `${formatDateTime(lead.createdAt)} (${formatAge(lead.createdAt)})` },
		{
			label: "Última alteração",
			value:
				lead.updatedAt === lead.createdAt && !lead.handledBy
					? "Ainda ninguém alterou o pedido"
					: `${formatDateTime(lead.updatedAt)}${lead.handledBy ? `, por ${lead.handledBy.name}` : ""}`,
		},
		{ label: "Consentimento de privacidade", value: lead.privacyConsent ? "Dado no formulário" : "Não registado" },
	];
}

export default async function LeadPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const session = await requirePermission("leads.view");
	const role = session.user.role;
	const canManage = can(role, "leads.manage");

	const [{ id }, query] = await Promise.all([params, searchParams]);
	const lead = await getLead(id);
	if (!lead) notFound();

	// Os filtros da lista vêm no endereço: servem para voltar a ela e para o anterior/seguinte.
	const list = parseLeadList(query);
	const [staff, neighbours] = await Promise.all([
		canManage ? getAssignableStaff() : Promise.resolve([]),
		getLeadNeighbours(lead.id, list.filters, { by: list.sort.key, direction: list.sort.direction }),
	]);
	const backHref = buildHref(LEADS_PATH, list.query);

	const now = new Date();
	const response = responseState(lead, now);
	const phone = phoneDigits(lead.phone);
	const whatsapp = phoneDigits(lead.messageParts.whatsapp) ?? phone;
	const mailSubject = `Academia Pumangol — ${lead.kindLabel}${lead.courseTitle ?? lead.programme ? `: ${lead.courseTitle ?? lead.programme}` : ""}`;
	const mailto = `mailto:${lead.email}?subject=${encodeURIComponent(mailSubject)}`;

	// A nota antiga ("Notas internas") aparece à parte quando não está já na cronologia.
	const legacyNote =
		lead.internalNotes && !lead.events.some((event) => event.type === "note" && event.data.text === lead.internalNotes)
			? lead.internalNotes
			: null;

	const timeline: TimelineItem[] = [
		...lead.events.map(timelineItem),
		{
			id: "recebido",
			title: "Pedido recebido pelo site",
			meta: `${lead.originLabel} · ${formatDateTime(lead.createdAt)}`,
			icon: "ph-tray-arrow-down",
			tone: "info",
		},
	];

	const progress = Math.min(response.hours, FIRST_RESPONSE_SLA_BUSINESS_HOURS);

	return (
		<div className="bo-pedidos">
			<PageHeader
				title={lead.contactName}
				badge={
					<span className="bo-pedidos-badges">
						<LeadStatusBadge status={lead.status} />
						{lead.outcome ? <LeadOutcomeBadge outcome={lead.outcome} /> : null}
					</span>
				}
				description={`${lead.kindLabel}${lead.company ? ` · ${lead.company}` : ""} · recebido a ${formatDateTime(lead.createdAt)}`}
				breadcrumbs={[{ label: "Pedidos", href: backHref }, { label: lead.contactName }]}
				actions={
					<>
						{neighbours && neighbours.total > 1 ? (
							<nav className="bo-pedidos-pager" aria-label="Pedido anterior e seguinte na lista">
								{neighbours.previousId ? (
									<Link
										href={leadHrefWith(neighbours.previousId, list.query)}
										className="admin-btn admin-btn-outline admin-btn-icon"
										rel="prev"
										aria-label="Pedido anterior na lista"
									>
										<i className="ph ph-caret-left" aria-hidden />
									</Link>
								) : (
									<span className="admin-btn admin-btn-outline admin-btn-icon is-disabled" aria-hidden>
										<i className="ph ph-caret-left" />
									</span>
								)}
								<span className="bo-pedidos-pager-position">
									{formatNumber(neighbours.position)} de {formatNumber(neighbours.total)}
								</span>
								{neighbours.nextId ? (
									<Link
										href={leadHrefWith(neighbours.nextId, list.query)}
										className="admin-btn admin-btn-outline admin-btn-icon"
										rel="next"
										aria-label="Pedido seguinte na lista"
									>
										<i className="ph ph-caret-right" aria-hidden />
									</Link>
								) : (
									<span className="admin-btn admin-btn-outline admin-btn-icon is-disabled" aria-hidden>
										<i className="ph ph-caret-right" />
									</span>
								)}
							</nav>
						) : null}
						<Link href={backHref} className="admin-btn admin-btn-outline">
							<i className="ph ph-arrow-left" aria-hidden />
							Voltar à lista
						</Link>
					</>
				}
			/>

			{/* Só se avisa quando se chegou da lista com filtros: um pedido aberto por uma ligação
			    directa (painel, e-mail, outro módulo) não "pertence" a nenhuma lista. */}
			{!neighbours && Object.keys(list.query).length > 0 ? (
				<Alert tone="neutral" className="bo-pedidos-outside">
					Este pedido não faz parte da lista com os filtros que estavam aplicados (pode ter mudado de estado ou de
					responsável). «Voltar à lista» mantém esses filtros.
				</Alert>
			) : null}

			<div className="bo-grid-aside bo-pedidos-detail">
				{/* Contacto e tratamento vêm primeiro no documento: numa só coluna (telemóvel, tablet)
				    ficam no topo, antes da cronologia; em ecrã largo o CSS põe-nos na coluna da direita. */}
				<div className="bo-stack bo-pedidos-aside">
					<Panel title="Contacto">
						<div className="bo-pedidos-contact">
							<div className="bo-pedidos-contact-head">
								<Avatar name={lead.contactName} size="lg" />
								<div>
									<p className="bo-pedidos-contact-name">{lead.contactName}</p>
									<p className="bo-muted bo-text-13">
										{[lead.jobTitle, lead.company].filter(Boolean).join(" · ") || "Cargo e empresa não indicados"}
									</p>
								</div>
							</div>
							<DefinitionList
								layout="stacked"
								items={[
									{ label: "E-mail", value: <a href={mailto}>{lead.email}</a> },
									{
										label: "Telefone",
										value: lead.phone ? (
											phone ? (
												<a href={`tel:${phone.tel}`}>{lead.phone}</a>
											) : (
												lead.phone
											)
										) : (
											<span className="bo-muted">Não indicado</span>
										),
									},
									...(lead.messageParts.whatsapp
										? [{ label: "WhatsApp indicado no pedido", value: lead.messageParts.whatsapp }]
										: []),
								]}
							/>
							<div className="bo-pedidos-contact-actions">
								{/* Um só botão principal por ecrã: o passo seguinte do tratamento (em «Tratamento»). */}
								<a href={mailto} className="admin-btn admin-btn-outline">
									<i className="ph ph-envelope-simple" aria-hidden />
									Responder por e-mail
								</a>
								{phone ? (
									<a href={`tel:${phone.tel}`} className="admin-btn admin-btn-outline">
										<i className="ph ph-phone" aria-hidden />
										Ligar
									</a>
								) : null}
								{whatsapp?.whatsapp ? (
									<a
										href={`https://wa.me/${whatsapp.whatsapp}`}
										className="admin-btn admin-btn-outline"
										target="_blank"
										rel="noopener noreferrer"
									>
										<i className="ph ph-whatsapp-logo" aria-hidden />
										WhatsApp
										<span className="sr-only"> (abre noutro separador)</span>
									</a>
								) : null}
							</div>
							{lead.account ? (
								<p className="bo-pedidos-contact-note">
									<i className="ph ph-identification-badge" aria-hidden />
									<span>
										Este e-mail tem conta no site: <strong>{lead.account.name}</strong> (
										{ROLE_LABELS[toUserRole(lead.account.role)]}).
									</span>
								</p>
							) : null}
						</div>
					</Panel>

					<Panel title="Tratamento" id="tratamento" className="bo-pedidos-treatment">
						<div className="bo-stack-sm">
							<DefinitionList
								items={[
									{ label: "Estado", value: <LeadStatusBadge status={lead.status} /> },
									{
										label: "Responsável",
										value: lead.assignee?.name ?? <span className="bo-muted">Sem responsável</span>,
									},
									{
										label: "Resultado",
										value: lead.outcome ? (
											<LeadOutcomeBadge outcome={lead.outcome} />
										) : (
											<span className="bo-muted">{lead.status === "closed" ? "Fechado sem resultado" : "Ainda por registar"}</span>
										),
									},
									...(lead.outcome
										? [
												{
													label: "Motivo",
													value: lead.outcomeReason ? (
														<span className="bo-pedidos-prewrap">{lead.outcomeReason}</span>
													) : (
														<span className="bo-muted">Não indicado</span>
													),
												},
											]
										: []),
									...(lead.closedAt ? [{ label: "Fechado a", value: formatDateTime(lead.closedAt) }] : []),
								]}
							/>
							{canManage ? (
								<LeadActions
									me={{ id: session.user.id }}
									staff={staff.map((person) => ({
										id: person.id,
										name: person.name,
										roleLabel: ROLE_LABELS[toUserRole(person.role)],
									}))}
									lead={{
										id: lead.id,
										contactName: lead.contactName,
										status: lead.status,
										outcome: lead.outcome,
										outcomeReason: lead.outcomeReason,
										assigneeId: lead.assignee?.id ?? null,
										assigneeName: lead.assignee?.name ?? null,
									}}
								/>
							) : (
								<p className="admin-help">
									O seu perfil consulta os pedidos, mas não os altera. O tratamento cabe aos perfis Administrador e
									Gestor comercial.
								</p>
							)}
						</div>
					</Panel>

					<Panel title="Primeira resposta" description={`Objectivo: ${FIRST_RESPONSE_SLA_LABEL} depois de o pedido chegar.`}>
						<div className="bo-stack-sm">
							{response.kind === "answered" ? (
								<>
									<ProgressBar
										label="Tempo até à primeira resposta"
										value={progress}
										max={FIRST_RESPONSE_SLA_BUSINESS_HOURS}
										valueLabel={response.text}
										tone={response.within ? "success" : "warning"}
									/>
									<p className="bo-pedidos-sla">
										<StatusBadge
											tone={response.within ? "success" : "warning"}
											icon={response.within ? "ph-check-circle" : "ph-clock-countdown"}
										>
											{response.within ? "Dentro do prazo" : "Fora do prazo"}
										</StatusBadge>
										<span>Primeira resposta a {formatDateTime(lead.firstResponseAt)}.</span>
									</p>
								</>
							) : (
								<>
									<ProgressBar
										label="Tempo decorrido sem resposta"
										value={progress}
										max={FIRST_RESPONSE_SLA_BUSINESS_HOURS}
										valueLabel={response.hours === 0 ? "Ainda não começou a contar" : response.text}
										tone={response.overdue ? "danger" : "brand"}
									/>
									<p className="bo-pedidos-sla">
										<StatusBadge
											tone={response.overdue ? "danger" : "info"}
											icon={response.overdue ? "ph-warning" : "ph-hourglass-medium"}
										>
											{response.overdue ? "Prazo ultrapassado" : "Por responder"}
										</StatusBadge>
										<span>
											{response.overdue
												? `O prazo terminou há ${formatBusinessDuration(response.hours - FIRST_RESPONSE_SLA_BUSINESS_HOURS)}.`
												: `Faltam ${formatBusinessDuration(response.remaining)} para o fim do prazo.`}
										</span>
									</p>
								</>
							)}
							<p className="admin-help">
								Conta só o horário de atendimento (de Segunda a Sexta, das 8h às 17h: os {FIRST_RESPONSE_SLA_LABEL}{" "}
								do prazo são {FIRST_RESPONSE_SLA_BUSINESS_HOURS} horas de atendimento). Vale como primeira resposta a
								primeira vez que a equipa muda o estado, atribui um responsável ou regista um resultado; uma nota, só
								por si, não conta.
							</p>
						</div>
					</Panel>
				</div>

				<div className="bo-stack bo-pedidos-main">
					<Panel title="Dados do pedido" description="O que a pessoa escreveu no formulário do site.">
						<DefinitionList items={requestItems(lead)} className="bo-pedidos-dl" />
					</Panel>

					<Panel
						title="Cronologia"
						description="Notas e alterações, da mais recente para a mais antiga: quem, o quê e quando."
						id="cronologia"
					>
						<div className="bo-stack-sm">
							{canManage ? <LeadNoteForm leadId={lead.id} /> : null}
							{legacyNote ? (
								<Alert tone="neutral" title="Notas internas (registadas antes da cronologia)" icon="ph-note">
									<p className="bo-pedidos-prewrap">{legacyNote}</p>
								</Alert>
							) : null}
							<Timeline items={timeline} label="Cronologia do pedido" />
						</div>
					</Panel>

					<Panel
						title="Outros pedidos do mesmo e-mail"
						description={lead.email}
						flush={lead.related.length > 0}
					>
						{lead.related.length === 0 ? (
							<p className="bo-muted">É o único pedido feito com este e-mail.</p>
						) : (
							<ul className="bo-list">
								{lead.related.map((item) => (
									<li key={item.id}>
										<div className="bo-list-main">
											<Link href={leadHrefWith(item.id, list.query)} className="bo-list-title">
												{item.kindLabel}
											</Link>
											<span className="bo-list-meta">
												{item.programme ?? "Sem programa indicado"} · {formatDateTime(item.createdAt)}
											</span>
										</div>
										<span className="bo-list-aside bo-pedidos-badges">
											<LeadStatusBadge status={item.status} />
											{item.outcome ? <LeadOutcomeBadge outcome={item.outcome} /> : null}
										</span>
									</li>
								))}
							</ul>
						)}
					</Panel>

					{lead.emails.length > 0 ? (
						<Panel
							title="E-mails automáticos deste pedido"
							description="Enviados pelo site quando o pedido chegou."
							flush
						>
							<ul className="bo-list">
								{lead.emails.map((email) => {
									const status = emailStatus[email.status] ?? { label: email.status, tone: "neutral" as const };
									return (
										<li key={email.id}>
											<div className="bo-list-main">
												<span className="bo-list-title">{emailTemplates[email.template] ?? "E-mail automático"}</span>
												<span className="bo-list-meta">
													Para {email.to} · {email.sentAt ? `enviado a ${formatDateTime(email.sentAt)}` : `criado a ${formatDateTime(email.createdAt)}`}
												</span>
											</div>
											<span className="bo-list-aside">
												<StatusBadge tone={status.tone}>{status.label}</StatusBadge>
											</span>
										</li>
									);
								})}
							</ul>
						</Panel>
					) : null}
				</div>
			</div>
		</div>
	);
}
