"use client";

import { useState } from "react";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownLabel,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { Alert, Can, Field, usePermissions } from "@/app/backoffice/components/ui";

// Exemplos interactivos do guia visual: janelas, menus e o que depende do perfil.

export function ModalDemo() {
	const [open, setOpen] = useState<"confirm" | "form" | "long" | null>(null);
	const [saved, setSaved] = useState(false);
	const close = () => setOpen(null);

	return (
		<>
			<div className="bo-guide-row">
				<button type="button" className="admin-btn admin-btn-outline" onClick={() => setOpen("confirm")}>
					Confirmação (sm)
				</button>
				<button type="button" className="admin-btn admin-btn-outline" onClick={() => setOpen("form")}>
					Formulário (md)
				</button>
				<button type="button" className="admin-btn admin-btn-outline" onClick={() => setOpen("long")}>
					Conteúdo longo (lg)
				</button>
			</div>
			{saved ? (
				<Alert tone="success" className="bo-guide-gap">
					Responsável atribuído (exemplo: nada foi gravado).
				</Alert>
			) : null}

			<AdminModal
				open={open === "confirm"}
				onClose={close}
				title="Arquivar o programa?"
				description="O programa deixa de aparecer no catálogo. As inscrições e os pedidos ficam guardados."
				size="sm"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close}>
							Cancelar
						</button>
						<button type="button" className="admin-btn admin-btn-danger" onClick={close}>
							Arquivar
						</button>
					</>
				}
			>
				<p>Pode voltar a publicá-lo mais tarde, a partir da lista de programas.</p>
			</AdminModal>

			<AdminModal
				open={open === "form"}
				onClose={close}
				title="Atribuir responsável"
				description="Quem fica a acompanhar este pedido até ao fecho."
				closeOnBackdrop={false}
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close}>
							Cancelar
						</button>
						<button
							type="button"
							className="admin-btn admin-btn-primary"
							onClick={() => {
								setSaved(true);
								close();
							}}
						>
							Atribuir
						</button>
					</>
				}
			>
				<div className="admin-form-stack">
					<Field label="Responsável" htmlFor="guia-responsavel" required>
						<select id="guia-responsavel" className="admin-input form-select" defaultValue="marta" data-autofocus>
							<option value="marta">Marta Cardoso — Gestora comercial</option>
							<option value="helder">Hélder Domingos — Gestor comercial</option>
							<option value="">Sem responsável</option>
						</select>
					</Field>
					<Field
						label="Nota para a equipa"
						htmlFor="guia-nota"
						hint="Fica registada na cronologia do pedido."
					>
						<textarea
							id="guia-nota"
							className="admin-input"
							rows={3}
							aria-describedby="guia-nota-ajuda"
							placeholder="Ex.: ligar depois das 14h, falar com a directora de recursos humanos."
						/>
					</Field>
				</div>
			</AdminModal>

			<AdminModal
				open={open === "long"}
				onClose={close}
				title="Condições da edição"
				size="lg"
				footer={
					<button type="button" className="admin-btn admin-btn-primary" onClick={close}>
						Fechar
					</button>
				}
			>
				{Array.from({ length: 9 }, (_, index) => (
					<p key={index}>
						{index + 1}. A edição realiza-se com um mínimo de oito participantes. As inscrições fecham cinco
						dias úteis antes da data de início e a confirmação segue por e-mail para o contacto indicado no
						pedido. O cabeçalho e o rodapé desta janela ficam fixos; só o texto se desloca.
					</p>
				))}
			</AdminModal>
		</>
	);
}

export function DropdownDemo() {
	const [last, setLast] = useState("");

	return (
		<>
			<div className="bo-guide-row">
				<AdminDropdown
					align="start"
					label="Acções do pedido"
					trigger={
						<button type="button" className="admin-btn admin-btn-outline">
							Acções
							<i className="ph ph-caret-down" aria-hidden />
						</button>
					}
				>
					<AdminDropdownLabel title="Pedido de proposta" subtitle="Transportes Kwanza, Lda" />
					<AdminDropdownSeparator />
					<AdminDropdownItem onSelect={() => setLast("Abrir")}>
						<i className="ph ph-arrow-square-out" aria-hidden />
						Abrir
					</AdminDropdownItem>
					<AdminDropdownItem onSelect={() => setLast("Atribuir a mim")}>
						<i className="ph ph-user-plus" aria-hidden />
						Atribuir a mim
					</AdminDropdownItem>
					<AdminDropdownItem disabled>
						<i className="ph ph-envelope-simple" aria-hidden />
						Responder por e-mail
					</AdminDropdownItem>
					<AdminDropdownSeparator />
					<AdminDropdownItem danger onSelect={() => setLast("Fechar como perdido")}>
						<i className="ph ph-x-circle" aria-hidden />
						Fechar como perdido
					</AdminDropdownItem>
				</AdminDropdown>

				<AdminDropdown
					label="Mais acções"
					trigger={
						<button type="button" className="admin-btn admin-btn-ghost admin-btn-icon" aria-label="Mais acções">
							<i className="ph ph-dots-three" aria-hidden />
						</button>
					}
				>
					<AdminDropdownItem onSelect={() => setLast("Editar")}>
						<i className="ph ph-pencil-simple" aria-hidden />
						Editar
					</AdminDropdownItem>
					<AdminDropdownItem onSelect={() => setLast("Duplicar")}>
						<i className="ph ph-copy" aria-hidden />
						Duplicar
					</AdminDropdownItem>
					<AdminDropdownItem danger onSelect={() => setLast("Eliminar")}>
						<i className="ph ph-trash" aria-hidden />
						Eliminar
					</AdminDropdownItem>
				</AdminDropdown>

				<span className="bo-muted bo-text-13" role="status">
					{last ? `Escolheu: ${last}` : "Setas para percorrer, Escape para fechar."}
				</span>
			</div>
		</>
	);
}

export function PermissionsDemo() {
	const { roleLabel, permissions } = usePermissions();

	return (
		<div className="bo-stack-sm">
			<p className="bo-muted">
				Perfil em sessão: <strong>{roleLabel}</strong>, com {permissions.length} permissões.
			</p>
			<div className="bo-guide-row">
				<Can permission="leads.manage" fallback={<span className="bo-chip">Não trata pedidos: botão escondido</span>}>
					<button type="button" className="admin-btn admin-btn-primary admin-btn-sm">
						Só para quem trata pedidos
					</button>
				</Can>
				<Can
					anyOf={["courses.manage", "courses.own"]}
					fallback={<span className="bo-chip">Sem acesso a programas</span>}
				>
					<button type="button" className="admin-btn admin-btn-outline admin-btn-sm">
						Só para quem gere ou lecciona programas
					</button>
				</Can>
			</div>
		</div>
	);
}
