"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import AdminModal from "@/app/backoffice/components/admin-modal";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownLabel,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import { Avatar } from "@/app/backoffice/components/ui/avatar";
import { usePermissions } from "@/app/backoffice/components/ui/permissions";

// Terminar sessão com confirmação: usado no menu do utilizador e no rodapé da barra lateral.
export function useSignOut() {
	const router = useRouter();
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [pending, setPending] = useState(false);

	const signOut = useCallback(async () => {
		setPending(true);
		try {
			await authClient.signOut();
		} finally {
			router.push("/backoffice/login");
			router.refresh();
		}
	}, [router]);

	return { confirmOpen, setConfirmOpen, pending, signOut };
}

export function SignOutModal({
	open,
	pending,
	onClose,
	onConfirm,
}: {
	open: boolean;
	pending: boolean;
	onClose: () => void;
	onConfirm: () => void;
}) {
	return (
		<AdminModal
			open={open}
			onClose={pending ? () => {} : onClose}
			title="Terminar sessão?"
			size="sm"
			footer={
				<>
					<button type="button" className="admin-btn admin-btn-outline" onClick={onClose} disabled={pending}>
						Cancelar
					</button>
					<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-danger" onClick={onConfirm} disabled={pending}>
						{pending ? "A terminar…" : "Terminar sessão"}
					</button>
				</>
			}
		>
			<p className="mb-0">Vai sair do backoffice e voltar à página de entrada.</p>
		</AdminModal>
	);
}

type AdminUserMenuProps = {
	userName: string;
	userEmail: string;
	// Rótulo do perfil ("Administrador"); por omissão o do perfil em sessão.
	roleLabel?: string;
};

export default function AdminUserMenu({ userName, userEmail, roleLabel }: AdminUserMenuProps) {
	const permissions = usePermissions();
	const { confirmOpen, setConfirmOpen, pending, signOut } = useSignOut();
	const role = roleLabel ?? permissions.roleLabel;

	return (
		<>
			<AdminDropdown
				label="Conta"
				trigger={
					<button type="button" className="admin-user-trigger" aria-label={`Conta de ${userName}`}>
						<Avatar name={userName} size="sm" />
						<span className="admin-user-trigger-text">
							<span>{userName}</span>
							<small>{role}</small>
						</span>
						<i className="ph ph-caret-down" aria-hidden />
					</button>
				}
			>
				<AdminDropdownLabel title={userName} subtitle={userEmail} />
				<AdminDropdownSeparator />
				<AdminDropdownItem href="/backoffice/perfil">
					<i className="ph ph-user-circle" aria-hidden />
					O meu perfil
				</AdminDropdownItem>
				<AdminDropdownItem href="/" target="_blank">
					<i className="ph ph-arrow-square-out" aria-hidden />
					Ver o site
				</AdminDropdownItem>
				{permissions.can("users.manage") ? (
					<AdminDropdownItem href="/backoffice/guia-visual">
						<i className="ph ph-palette" aria-hidden />
						Guia visual
					</AdminDropdownItem>
				) : null}
				<AdminDropdownSeparator />
				<AdminDropdownItem danger onSelect={() => setConfirmOpen(true)}>
					<i className="ph ph-sign-out" aria-hidden />
					Terminar sessão
				</AdminDropdownItem>
			</AdminDropdown>

			<SignOutModal
				open={confirmOpen}
				pending={pending}
				onClose={() => setConfirmOpen(false)}
				onConfirm={signOut}
			/>
		</>
	);
}
