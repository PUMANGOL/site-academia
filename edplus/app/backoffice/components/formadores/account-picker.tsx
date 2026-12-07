"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { searchLinkableAccounts } from "@/app/actions/admin/instructors";
import { Avatar, EmptyState } from "@/app/backoffice/components/ui";
import { ROLE_LABELS, toUserRole } from "@/lib/permissions";
import type { LinkableUser } from "./context";

// Quantas contas se mostram de cada vez; com mais, pede-se para afinar a pesquisa.
const VISIBLE = 40;

// Minúsculas e sem acentos, para a pesquisa ("goncalves" encontra "Gonçalves").
function fold(value: string): string {
	return value
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase();
}

// O que acontece ao perfil de acesso da conta quando é ligada a um formador
// (regra de linkInstructorUser: só as contas de estudante passam a Formador).
export function linkEffect(user: Pick<LinkableUser, "name" | "role">): string {
	const role = toUserRole(user.role);
	if (role === "student") {
		return `${user.name} tem o perfil Estudante: ao ligar a conta passa a Formador e pode entrar no backoffice, onde vê só os programas que lecciona e os respectivos inscritos.`;
	}
	if (role === "instructor") {
		return `${user.name} já tem o perfil Formador: passa a ver no backoffice os programas deste formador e os respectivos inscritos.`;
	}
	return `${user.name} mantém o perfil ${ROLE_LABELS[role]}: ligar a conta não lhe altera as permissões.`;
}

// Escolha de uma conta de utilizador (sem formador associado) numa lista pesquisável.
// A lista recebida chega para quase sempre; quando veio cortada (`complete` false), a
// pesquisa também pergunta ao servidor, para que nenhuma conta fique de fora.
export default function AccountPicker({
	users,
	complete = true,
	value,
	onChange,
	allowNone = false,
	legend = "Conta de acesso",
}: {
	users: readonly LinkableUser[];
	complete?: boolean;
	// Conta escolhida; null = nenhuma.
	value: LinkableUser | null;
	onChange: (user: LinkableUser | null) => void;
	// Mostra a opção "Sem conta de acesso" (na criação de um formador).
	allowNone?: boolean;
	legend?: string;
}) {
	const id = useId();
	const [query, setQuery] = useState("");
	// Resultado da pesquisa no servidor para o texto `for` (só com a lista cortada).
	const [remote, setRemote] = useState<{ for: string; users: LinkableUser[]; error?: string } | null>(null);

	const words = useMemo(() => fold(query).split(/\s+/).filter(Boolean), [query]);
	const trimmed = query.trim();
	const searchRemote = !complete && trimmed.length >= 2;

	useEffect(() => {
		if (!searchRemote) return;
		let cancelled = false;
		// Espera que a pessoa pare de escrever antes de perguntar ao servidor.
		const timer = setTimeout(async () => {
			let next: { for: string; users: LinkableUser[]; error?: string };
			try {
				const result = await searchLinkableAccounts(trimmed);
				next = result.ok ? { for: trimmed, users: result.users } : { for: trimmed, users: [], error: result.error };
			} catch {
				// Sem ligação ao servidor: a lista local continua a servir; avisa-se.
				next = { for: trimmed, users: [], error: "Não foi possível procurar as restantes contas. Tente de novo." };
			}
			if (!cancelled) setRemote(next);
		}, 300);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [searchRemote, trimmed]);

	const searching = searchRemote && remote?.for !== trimmed;

	const matches = useMemo(() => {
		const local = words.length
			? users.filter((user) => {
					const text = fold(`${user.name} ${user.email}`);
					return words.every((word) => text.includes(word));
				})
			: [...users];
		if (!searchRemote || remote?.for !== trimmed) return local;
		const seen = new Set(local.map((user) => user.id));
		return [...local, ...remote.users.filter((user) => !seen.has(user.id))];
	}, [users, words, searchRemote, remote, trimmed]);

	// A conta escolhida fica sempre à vista, mesmo fora dos primeiros resultados.
	const shown = matches.slice(0, VISIBLE);
	const list = value && !shown.some((user) => user.id === value.id) ? [value, ...shown] : shown;

	if (users.length === 0) {
		return (
			<EmptyState
				icon="ph-user-circle-dashed"
				title="Não há contas por ligar"
				description="Todas as contas existentes já estão associadas a um formador. Crie primeiro a conta da pessoa em Utilizadores."
				action={
					<Link href="/backoffice/utilizadores" className="admin-btn admin-btn-outline admin-btn-sm">
						Abrir Utilizadores
					</Link>
				}
				compact
			/>
		);
	}

	let status: string;
	if (searching) status = "A procurar contas…";
	else if (searchRemote && remote?.error) status = remote.error;
	else if (matches.length === 0) status = "Nenhuma conta corresponde à pesquisa.";
	else if (!complete && !words.length)
		status = `Há demasiadas contas sem formador associado para as mostrar todas; a mostrar as primeiras ${shown.length}. Escreva o nome ou o e-mail para procurar entre todas.`;
	else if (matches.length > VISIBLE)
		status = `${matches.length} contas; a mostrar as primeiras ${VISIBLE}. Escreva o nome ou o e-mail para encontrar as restantes.`;
	else status = `${matches.length} ${matches.length === 1 ? "conta" : "contas"} sem formador associado.`;

	return (
		<fieldset className="bo-inscricoes-picker">
			<legend className="admin-label">{legend}</legend>
			<div className="bo-input-icon">
				<i className="ph ph-magnifying-glass" aria-hidden />
				<input
					id={`${id}-pesquisa`}
					type="search"
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Procurar por nome ou e-mail"
					aria-label="Procurar conta por nome ou e-mail"
					className="admin-input"
					autoComplete="off"
				/>
			</div>
			<p className="admin-help" role="status">
				{status}
			</p>
			<div className="bo-inscricoes-picker-list">
				{allowNone ? (
					<label className={`bo-inscricoes-picker-item${value === null ? " is-checked" : ""}`}>
						<input
							type="radio"
							className="form-check-input"
							name={`${id}-conta`}
							checked={value === null}
							onChange={() => onChange(null)}
						/>
						<span className="bo-inscricoes-picker-none" aria-hidden>
							<i className="ph ph-prohibit" />
						</span>
						<span>
							<span className="bo-strong">Sem conta de acesso</span>
							<span className="bo-cell-sub">O formador aparece no site, mas não entra no backoffice.</span>
						</span>
					</label>
				) : null}
				{list.map((user) => (
					<label key={user.id} className={`bo-inscricoes-picker-item${value?.id === user.id ? " is-checked" : ""}`}>
						<input
							type="radio"
							className="form-check-input"
							name={`${id}-conta`}
							checked={value?.id === user.id}
							onChange={() => onChange(user)}
						/>
						<Avatar name={user.name} size="sm" />
						<span>
							<span className="bo-strong">{user.name}</span>
							<span className="bo-cell-sub">
								{user.email} · {ROLE_LABELS[toUserRole(user.role)]}
							</span>
						</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}
