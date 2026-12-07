"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { FlashProvider } from "@/app/backoffice/components/inscricoes/flash";

// Dados partilhados pelo ecrã dos formadores: as contas que ainda se podem ligar a um
// formador. Vão uma só vez para o browser (não uma cópia por linha da tabela).

export type LinkableUser = { id: string; name: string; email: string; role: string };

export type LinkableAccounts = {
	// Contas sem formador associado. Vazia para quem não gere utilizadores.
	users: readonly LinkableUser[];
	// false quando a lista foi cortada (há mais contas do que as enviadas): a escolha
	// passa então a procurar também no servidor.
	complete: boolean;
};

const FormadoresContext = createContext<LinkableAccounts>({ users: [], complete: true });

export function FormadoresProvider({
	linkableUsers,
	complete = true,
	children,
}: {
	linkableUsers: readonly LinkableUser[];
	complete?: boolean;
	children: ReactNode;
}) {
	const value = useMemo(() => ({ users: linkableUsers, complete }), [linkableUsers, complete]);
	return (
		<FormadoresContext.Provider value={value}>
			<FlashProvider>{children}</FlashProvider>
		</FormadoresContext.Provider>
	);
}

export function useLinkableAccounts(): LinkableAccounts {
	return useContext(FormadoresContext);
}
