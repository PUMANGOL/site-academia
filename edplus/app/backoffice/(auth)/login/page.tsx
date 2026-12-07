import { redirect } from "next/navigation";
import AdminLoginForm from "@/app/backoffice/components/admin-login-form";
import { getBackofficeSession, getCurrentSession } from "@/lib/admin-auth";
import { safeBackofficeRedirect } from "./redirect";

export const metadata = {
	title: "Entrar — Backoffice Academia Pumangol",
};

export default async function BackofficeLoginPage({
	searchParams,
}: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const params = await searchParams;
	const redirectTo = safeBackofficeRedirect(params.redirect);

	// Qualquer perfil com acesso ao backoffice segue para o destino.
	if (await getBackofficeSession()) redirect(redirectTo);

	// Sessão iniciada no site com uma conta sem acesso (estudante): explica-se porquê.
	const current = await getCurrentSession();

	return <AdminLoginForm redirectTo={redirectTo} signedInWithoutAccess={current?.user.email ?? null} />;
}
