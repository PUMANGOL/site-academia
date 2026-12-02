"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/app/i18n/I18nProvider";
import { isAuthPath } from "@/lib/auth-paths";

// Botão fixo "Falar connosco": leva ao pedido de proposta, tratado pela equipa da Academia.
export default function TalkFab() {
	const pathname = usePathname();
	const { t } = useI18n();

	// Em /contact o formulário já está à vista.
	if (pathname?.startsWith("/backoffice") || pathname === "/contact" || isAuthPath(pathname)) {
		return null;
	}

	// Na ficha de um programa, o pedido já segue com esse programa escolhido.
	const course = pathname?.match(/^\/courses\/([a-z0-9-]+)$/);
	const href = pathname === "/" ? "/#contacto" : course ? `/contact?programa=${course[1]}` : "/contact";

	return (
		<Link href={href} className="ap-talk">
			<i className="ph ph-chats-circle" aria-hidden />
			<span>{t("talk.label")}</span>
		</Link>
	);
}
