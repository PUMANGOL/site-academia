"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { findNavLocation } from "./nav";

// "Onde estamos" na barra de topo: grupo do menu e página, a partir do endereço.
// O caminho dentro de uma página (programa > editar) fica no PageHeader de cada ecrã.
export default function AdminBreadcrumbs() {
	const pathname = usePathname();
	const location = findNavLocation(pathname);

	if (!location) return <div className="admin-breadcrumbs" />;

	const onPage = pathname === location.href;

	return (
		<nav className="admin-breadcrumbs" aria-label="Secção actual">
			<ol>
				{location.group ? <li>{location.group}</li> : null}
				<li>{onPage ? <span>{location.label}</span> : <Link href={location.href}>{location.label}</Link>}</li>
			</ol>
		</nav>
	);
}
