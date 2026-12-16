"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import SiteLogo from "@/app/components/site-logo";

export default function Preloader() {
	const pathname = usePathname();
	const [visible, setVisible] = useState(true);
	const [leaving, setLeaving] = useState(false);

	useEffect(() => {
		const hide = setTimeout(() => setLeaving(true), 1600);
		return () => clearTimeout(hide);
	}, []);

	useEffect(() => {
		if (!leaving) return;
		const gone = setTimeout(() => setVisible(false), 420);
		return () => clearTimeout(gone);
	}, [leaving]);

	// O ecrã de entrada só abre a página inicial, uma vez por sessão (o script do
	// <head> marca html[data-ap-entrada] nas visitas seguintes e o CSS esconde-o);
	// nas outras páginas, e no backoffice, não se mostra.
	if (!visible || pathname !== "/") return null;

	return (
		<div
			className={`preloader_wrap ap-loader${leaving ? " is-out" : ""}`}
			role="status"
			aria-live="polite"
			aria-label="A carregar"
		>
			<div aria-hidden="true">
				<SiteLogo height={62} inverted priority className="ap-loader-logo" />
			</div>
		</div>
	);
}
