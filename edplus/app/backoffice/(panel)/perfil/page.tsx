import PageHeader from "@/app/backoffice/components/page-header";
import ProfileTabs from "@/app/components/account/profile-tabs";
import { requireBackoffice } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function BackofficePerfilPage() {
	// O perfil próprio é de qualquer pessoa com acesso ao backoffice.
	const session = await requireBackoffice();

	return (
		<div>
			<PageHeader title="Perfil" description="Dados pessoais e segurança da conta" />
			<ProfileTabs
				userName={session.user.name}
				userEmail={session.user.email}
				userUsername={(session.user as { username?: string | null }).username}
			/>
		</div>
	);
}
