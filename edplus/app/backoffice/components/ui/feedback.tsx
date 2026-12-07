import type { ReactNode } from "react";
import type { StatusTone } from "./status-badge";

const alertIcons: Record<StatusTone, string> = {
	neutral: "ph-info",
	info: "ph-info",
	success: "ph-check-circle",
	warning: "ph-warning",
	danger: "ph-warning-circle",
};

// Aviso em linha. Os erros e avisos anunciam-se logo (role="alert"); o resto com role="status".
export function Alert({
	tone = "info",
	title,
	children,
	icon,
	className,
}: {
	tone?: StatusTone;
	title?: string;
	children?: ReactNode;
	// Ícone Phosphor (classe "ph-..."); por omissão o do tom.
	icon?: string;
	className?: string;
}) {
	const classes = ["bo-alert", tone !== "info" ? `bo-alert-${tone}` : "", className ?? ""].filter(Boolean).join(" ");

	return (
		<div className={classes} role={tone === "danger" || tone === "warning" ? "alert" : "status"}>
			<i className={`ph ${icon ?? alertIcons[tone]}`} aria-hidden />
			<div className="bo-alert-body">
				{title ? <strong className="bo-alert-title">{title}</strong> : null}
				{children}
			</div>
		</div>
	);
}

// Campo de formulário: rótulo, controlo, ajuda e erro com as ligações de acessibilidade certas.
// O controlo (filho) deve usar o mesmo `id` de `htmlFor` e aria-describedby={`${htmlFor}-ajuda`}
// ou {`${htmlFor}-erro`} quando existirem.
export function Field({
	label,
	htmlFor,
	hint,
	error,
	required = false,
	children,
	className,
}: {
	label: string;
	htmlFor: string;
	hint?: ReactNode;
	error?: ReactNode;
	required?: boolean;
	children: ReactNode;
	className?: string;
}) {
	return (
		<div className={className ? `bo-field ${className}` : "bo-field"}>
			<label className="admin-label" htmlFor={htmlFor}>
				{label}
				{required ? (
					<span className="bo-required" aria-hidden>
						*
					</span>
				) : null}
			</label>
			{children}
			{error ? (
				<p className="bo-field-error" id={`${htmlFor}-erro`} role="alert">
					<i className="ph ph-warning-circle" aria-hidden />
					{error}
				</p>
			) : hint ? (
				<p className="admin-help" id={`${htmlFor}-ajuda`}>
					{hint}
				</p>
			) : null}
		</div>
	);
}
