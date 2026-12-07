import Link from "next/link";
import type { ReactNode } from "react";

export type Breadcrumb = { label: string; href?: string };

// Cabeçalho de página: título (h1), descrição, migalhas e acções à direita.
export function PageHeader({
	title,
	description,
	breadcrumbs,
	badge,
	actions,
	children,
	className,
}: {
	title: ReactNode;
	description?: ReactNode;
	// Caminho até esta página (a última entrada é a própria e não leva ligação).
	breadcrumbs?: readonly Breadcrumb[];
	// Etiqueta ao lado do título (estado do registo, por exemplo).
	badge?: ReactNode;
	actions?: ReactNode;
	// Igual a `actions`: mantém a forma antiga <PageHeader>…botões…</PageHeader>.
	children?: ReactNode;
	className?: string;
}) {
	const slot = actions ?? children;

	return (
		<header className={className ? `admin-page-header ${className}` : "admin-page-header"}>
			<div className="admin-page-heading">
				{breadcrumbs?.length ? (
					<nav aria-label="Caminho">
						<ol className="admin-page-crumbs">
							{breadcrumbs.map((crumb, index) => (
								<li key={`${crumb.label}-${index}`}>
									{crumb.href && index < breadcrumbs.length - 1 ? (
										<Link href={crumb.href}>{crumb.label}</Link>
									) : (
										<span aria-current={index === breadcrumbs.length - 1 ? "page" : undefined}>{crumb.label}</span>
									)}
								</li>
							))}
						</ol>
					</nav>
				) : null}
				<div className="admin-page-title-row">
					<h1 className="admin-page-title">{title}</h1>
					{badge}
				</div>
				{description ? <p className="admin-page-description">{description}</p> : null}
			</div>
			{slot ? <div className="admin-page-actions">{slot}</div> : null}
		</header>
	);
}

// Bloco de um ecrã com título próprio (as secções do painel, por exemplo).
export function Section({
	title,
	description,
	actions,
	children,
	id,
	className,
}: {
	title: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
	id?: string;
	className?: string;
}) {
	return (
		<section id={id} className={className ? `bo-section ${className}` : "bo-section"}>
			<div className="bo-section-head">
				<div>
					<h2 className="bo-section-title">{title}</h2>
					{description ? <p className="bo-section-description">{description}</p> : null}
				</div>
				{actions ? <div className="bo-cluster">{actions}</div> : null}
			</div>
			{children}
		</section>
	);
}
