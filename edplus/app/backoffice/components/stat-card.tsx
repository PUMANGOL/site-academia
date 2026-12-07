import type { ReactNode } from "react";
import { KpiCard, type KpiDelta, type KpiTone } from "./ui/kpi";
import type { ValueFormat } from "./ui/format";

// Tons antigos (os nomes não correspondem às cores: "orange" é o verde da marca,
// "yellow" o cinzento). Mantidos para os ecrãs existentes.
export type StatTone = KpiTone;

// Indicador dos ecrãs existentes. Os ecrãs novos usam KpiCard/KpiGrid do kit, que
// acrescentam a variação com direcção e a linha miniatura; aqui `trend` continua a
// ser texto livre, mostrado como nota positiva.
export default function StatCard({
	label,
	value,
	icon,
	tone = "blue",
	hint,
	trend,
	href,
	format,
	delta,
	sparkline,
}: {
	label: string;
	value: number | string;
	icon: string;
	tone?: StatTone;
	hint?: ReactNode;
	trend?: string;
	href?: string;
	format?: ValueFormat;
	delta?: KpiDelta | null;
	sparkline?: readonly number[];
}) {
	return (
		<KpiCard
			label={label}
			value={value}
			format={format}
			icon={icon}
			tone={tone}
			href={href}
			delta={delta}
			sparkline={sparkline}
			hint={
				trend || hint ? (
					<>
						{trend ? <span className="admin-stat-trend">{trend}</span> : null}
						{trend && hint ? " " : null}
						{hint}
					</>
				) : undefined
			}
		/>
	);
}
