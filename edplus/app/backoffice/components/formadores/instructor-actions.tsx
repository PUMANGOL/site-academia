"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteInstructor } from "@/app/actions/admin/instructors";
import { linkInstructorUser } from "@/app/actions/admin/users";
import {
	AdminDropdown,
	AdminDropdownItem,
	AdminDropdownSeparator,
} from "@/app/backoffice/components/admin-dropdown";
import AdminModal from "@/app/backoffice/components/admin-modal";
import { useFlash } from "@/app/backoffice/components/inscricoes/flash";
import { Alert, usePermissions } from "@/app/backoffice/components/ui";
import { ROLE_LABELS, toUserRole } from "@/lib/permissions";
import AccountPicker, { linkEffect } from "./account-picker";
import { useLinkableAccounts, type LinkableUser } from "./context";
import InstructorForm, { type InstructorFormValues } from "./instructor-form";

export type InstructorActionTarget = InstructorFormValues & {
	user: { id: string; name: string; email: string; role: string; banned: boolean } | null;
	courseList: { id: string; title: string }[];
};

type Dialog = "edit" | "account" | "unlink" | "delete" | null;

// Botão "Novo formador" do cabeçalho (só com instructors.manage).
export function NewInstructorButton() {
	const { can } = usePermissions();
	const [open, setOpen] = useState(false);

	if (!can("instructors.manage")) return null;

	return (
		<>
			<button type="button" className="admin-btn admin-btn-primary" onClick={() => setOpen(true)}>
				<i className="ph ph-plus" aria-hidden />
				Novo formador
			</button>
			{open ? <InstructorForm onClose={() => setOpen(false)} /> : null}
		</>
	);
}

// Acções de um formador: editar e eliminar (instructors.manage), ligar ou desligar a conta
// de acesso (users.manage, porque pode dar acesso ao backoffice). Quem só consulta fica
// com a ligação para a página pública.
export default function InstructorActions({ instructor }: { instructor: InstructorActionTarget }) {
	const { can } = usePermissions();
	const router = useRouter();
	const flash = useFlash();
	const linkable = useLinkableAccounts();
	const [pending, startTransition] = useTransition();
	const [dialog, setDialog] = useState<Dialog>(null);
	const [account, setAccount] = useState<LinkableUser | null>(null);
	const [error, setError] = useState("");

	const canManage = can("instructors.manage");
	const canLink = can("users.manage");
	const publicHref = `/instructors/${instructor.slug}`;
	const linked = instructor.user;

	function open(next: Dialog) {
		setError("");
		setAccount(null);
		setDialog(next);
	}

	function close() {
		if (pending) return;
		setDialog(null);
	}

	function link() {
		if (!account) return setError("Escolha a conta a ligar.");
		setError("");
		startTransition(async () => {
			const result = await linkInstructorUser(instructor.id, account.id);
			if (!result.ok) return setError(result.error);
			setDialog(null);
			flash.show({
				tone: "success",
				message: `Conta de ${account.name} ligada ao formador «${instructor.name}».`,
				detail: result.warning,
			});
			router.refresh();
		});
	}

	function unlink() {
		if (!linked) return;
		setError("");
		startTransition(async () => {
			const result = await linkInstructorUser(instructor.id, null);
			if (!result.ok) return setError(result.error);
			setDialog(null);
			flash.show({
				tone: "success",
				message: `Conta de ${linked.name} desligada do formador «${instructor.name}».`,
				detail: result.warning,
			});
			router.refresh();
		});
	}

	function remove() {
		setError("");
		startTransition(async () => {
			const result = await deleteInstructor(instructor.id);
			if (!result.ok) return setError(result.error);
			setDialog(null);
			// A linha (e o menu que abriu a confirmação) desaparece: o foco vai para o aviso.
			flash.show({
				tone: "success",
				message: `Formador «${instructor.name}» eliminado.`,
				detail: result.warning,
				focus: true,
			});
			router.refresh();
		});
	}

	if (!canManage && !canLink) {
		return (
			<Link
				href={publicHref}
				target="_blank"
				rel="noopener noreferrer"
				className="admin-btn admin-btn-outline admin-btn-sm"
				aria-label={`Ver a página pública de ${instructor.name} (abre noutro separador)`}
			>
				<i className="ph ph-arrow-square-out" aria-hidden />
				Ver no site
			</Link>
		);
	}

	const courses = instructor.courseList;

	return (
		<>
			<AdminDropdown
				label={`Acções de ${instructor.name}`}
				trigger={
					<button
						type="button"
						className="admin-btn admin-btn-ghost admin-btn-icon"
						aria-label={`Acções de ${instructor.name}`}
					>
						<i className="ph ph-dots-three" aria-hidden />
					</button>
				}
			>
				{canManage ? (
					<AdminDropdownItem onSelect={() => open("edit")}>
						<i className="ph ph-pencil-simple" aria-hidden />
						Editar
					</AdminDropdownItem>
				) : null}
				{canLink ? (
					<AdminDropdownItem onSelect={() => open("account")}>
						<i className="ph ph-user-circle-gear" aria-hidden />
						Conta de acesso
					</AdminDropdownItem>
				) : null}
				<AdminDropdownItem href={publicHref} target="_blank">
					<i className="ph ph-arrow-square-out" aria-hidden />
					Ver no site
				</AdminDropdownItem>
				{canManage ? (
					<>
						<AdminDropdownSeparator />
						<AdminDropdownItem danger onSelect={() => open("delete")}>
							<i className="ph ph-trash" aria-hidden />
							Eliminar
						</AdminDropdownItem>
					</>
				) : null}
			</AdminDropdown>

			{dialog === "edit" ? (
				<InstructorForm
					instructor={{
						...instructor,
						account: linked ? { name: linked.name, email: linked.email } : null,
					}}
					onClose={() => setDialog(null)}
				/>
			) : null}

			{/* Conta de acesso: ver a conta ligada, ligar uma (quando não há) ou desligá-la. */}
			<AdminModal
				open={dialog === "account"}
				onClose={close}
				title={`Conta de acesso de ${instructor.name}`}
				description="A conta com que o formador entra no backoffice para ver os programas que lecciona e os respectivos inscritos."
				closeOnBackdrop={false}
				footer={
					linked ? (
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={close}>
								Fechar
							</button>
							<button type="button" className="admin-btn admin-btn-danger-outline" onClick={() => open("unlink")}>
								<i className="ph ph-link-break" aria-hidden />
								Desligar a conta
							</button>
						</>
					) : (
						<>
							<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
								Cancelar
							</button>
							<button
								aria-busy={pending || undefined}
								type="button"
								className="admin-btn admin-btn-primary"
								onClick={link}
								disabled={pending || linkable.users.length === 0}
							>
								<i className="ph ph-link" aria-hidden />
								{pending ? "A ligar…" : "Ligar a conta"}
							</button>
						</>
					)
				}
			>
				{linked ? (
					<div className="bo-stack-sm">
						<dl className="bo-inscricoes-account">
							<div>
								<dt>Conta ligada</dt>
								<dd>{linked.name}</dd>
							</div>
							<div>
								<dt>E-mail</dt>
								<dd>{linked.email}</dd>
							</div>
							<div>
								<dt>Perfil de acesso</dt>
								<dd>
									{ROLE_LABELS[toUserRole(linked.role)]}
									{linked.banned ? " · conta bloqueada" : ""}
								</dd>
							</div>
						</dl>
						{toUserRole(linked.role) === "student" ? (
							<Alert tone="warning">
								Esta conta tem o perfil Estudante: não entra no backoffice. Altere-lhe o perfil para Formador em{" "}
								<Link href="/backoffice/utilizadores">Utilizadores</Link>.
							</Alert>
						) : null}
						<p className="bo-muted bo-text-13">
							Para ligar outra conta, desligue primeiro esta. Cada conta só pode estar ligada a um formador.
						</p>
					</div>
				) : (
					<div className="bo-stack-sm">
						<AccountPicker
							users={linkable.users}
							complete={linkable.complete}
							value={account}
							onChange={(value) => {
								setError("");
								setAccount(value);
							}}
						/>
						{account ? <Alert tone="info">{linkEffect(account)}</Alert> : null}
						{linkable.users.length > 0 && !account ? (
							<p className="bo-muted bo-text-13">
								Uma conta com o perfil Estudante passa a Formador ao ser ligada; as contas com outro perfil mantêm o que
								têm.
							</p>
						) : null}
						{error ? <Alert tone="danger">{error}</Alert> : null}
					</div>
				)}
			</AdminModal>

			<AdminModal
				open={dialog === "unlink"}
				onClose={close}
				title="Desligar a conta de acesso?"
				description={linked ? `${linked.name} (${linked.email}) deixa de estar associado ao formador «${instructor.name}».` : undefined}
				size="sm"
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-danger" onClick={unlink} disabled={pending}>
							{pending ? "A desligar…" : "Desligar a conta"}
						</button>
					</>
				}
			>
				<div className="bo-stack-sm">
					<p>
						{linked && toUserRole(linked.role) === "instructor"
							? "A conta mantém o perfil Formador, mas deixa de ver programas e inscritos no backoffice. Se a pessoa já não for formadora, altere-lhe depois o perfil em Utilizadores."
							: "A conta mantém o perfil de acesso que tem; só deixa de estar associada a este formador."}
					</p>
					<p className="bo-muted bo-text-13">O perfil público do formador e os programas que lecciona não mudam.</p>
					{error ? <Alert tone="danger">{error}</Alert> : null}
				</div>
			</AdminModal>

			<AdminModal
				open={dialog === "delete"}
				onClose={close}
				title="Eliminar o formador?"
				description={`O perfil público de ${instructor.name} sai do site. Esta acção não pode ser desfeita.`}
				footer={
					<>
						<button type="button" className="admin-btn admin-btn-outline" onClick={close} disabled={pending}>
							Cancelar
						</button>
						<button aria-busy={pending || undefined} type="button" className="admin-btn admin-btn-danger" onClick={remove} disabled={pending}>
							{pending ? "A eliminar…" : "Eliminar o formador"}
						</button>
					</>
				}
			>
				<div className="bo-stack-sm">
					{courses.length > 0 ? (
						<Alert
							tone="warning"
							title={
								courses.length === 1
									? "Este formador lecciona 1 programa"
									: `Este formador lecciona ${courses.length} programas`
							}
						>
							<p className="bo-inscricoes-gap-sm">
								Ao eliminar, {courses.length === 1 ? "o programa fica" : "os programas ficam"} sem este formador. Se quiser
								substituí-lo, atribua primeiro outro formador na ficha {courses.length === 1 ? "do programa" : "de cada programa"}.
							</p>
							<ul className="bo-inscricoes-losses">
								{courses.slice(0, 8).map((course) => (
									<li key={course.id}>
										<Link href={`/backoffice/cursos/${course.id}`}>{course.title}</Link>
									</li>
								))}
								{courses.length > 8 ? <li>e mais {courses.length - 8}</li> : null}
							</ul>
						</Alert>
					) : (
						<p>Este formador não está atribuído a nenhum programa.</p>
					)}
					{linked ? (
						<p className="bo-muted bo-text-13">
							A conta de {linked.name} não é eliminada
							{toUserRole(linked.role) === "instructor"
								? ": mantém o perfil Formador, mas deixa de ver programas no backoffice."
								: "."}
						</p>
					) : null}
					{error ? <Alert tone="danger">{error}</Alert> : null}
				</div>
			</AdminModal>
		</>
	);
}
