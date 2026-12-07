import type { CSSProperties } from "react";
import { formatNumber } from "../format";

export type HeatCell = {
	// Dia da semana ISO: 1 = segunda … 7 = domingo (extract(isodow) no Postgres).
	weekday: number;
	// Hora do dia em Luanda, 0 a 23.
	hour: number;
	value: number;
};

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const WEEKDAYS_LONG = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

// Mapa de calor dia da semana × hora (CSS): uma só cor, do claro ao escuro em cinco passos.
export function HeatGrid({
	title,
	data,
	startHour = 0,
	endHour = 23,
	unit = ["pedido", "pedidos"],
	emptyLabel = "Sem dados para o período escolhido.",
	className,
}: {
	// Nome do mapa para leitores de ecrã.
	title: string;
	// Só as células com valor; as que faltam contam como zero.
	data: readonly HeatCell[];
	// Intervalo de horas a mostrar (por exemplo 7 a 20 para o horário de trabalho).
	startHour?: number;
	endHour?: number;
	// Singular e plural do que se conta.
	unit?: readonly [string, string];
	emptyLabel?: string;
	className?: string;
}) {
	const first = Math.max(0, Math.min(23, startHour));
	const last = Math.max(first, Math.min(23, endHour));
	const hours = Array.from({ length: last - first + 1 }, (_, index) => first + index);
	const values = new Map<string, number>();
	for (const cell of data) {
		if (cell.hour < first || cell.hour > last || cell.weekday < 1 || cell.weekday > 7) continue;
		const key = `${cell.weekday}-${cell.hour}`;
		values.set(key, (values.get(key) ?? 0) + cell.value);
	}
	const peak = Math.max(0, ...values.values());

	if (peak === 0) {
		return (
			<div className="bo-chart-empty" role="group" aria-label={title}>
				<i className="ph ph-squares-four" aria-hidden />
				<span>{emptyLabel}</span>
			</div>
		);
	}

	const level = (value: number) => (value <= 0 ? 0 : Math.max(1, Math.ceil((value / peak) * 4)));
	const count = (value: number) => `${formatNumber(value)} ${value === 1 ? unit[0] : unit[1]}`;
	const busiest = [...values.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 3)
		.map(([key, value]) => {
			const [weekday, hour] = key.split("-").map(Number);
			return `${WEEKDAYS_LONG[weekday - 1]} às ${hour}h (${count(value)})`;
		});
	// Rótulos das horas de duas em duas quando o intervalo é largo.
	const labelEvery = hours.length > 14 ? 2 : 1;

	return (
		<figure className={className ? `bo-heat ${className}` : "bo-heat"} role="group" aria-label={title}>
			<div className="bo-heat-scroll">
				<div className="bo-heat-grid" style={{ "--bo-heat-cols": hours.length } as CSSProperties} aria-hidden>
					{WEEKDAYS.map((day, dayIndex) => [
						<span key={`${day}-label`} className="bo-heat-day">
							{day}
						</span>,
						...hours.map((hour) => {
							const value = values.get(`${dayIndex + 1}-${hour}`) ?? 0;
							return (
								<span
									key={`${day}-${hour}`}
									className={`bo-heat-cell is-l${level(value)}`}
									title={`${day}, ${hour}h: ${count(value)}`}
								/>
							);
						}),
					])}
					<span />
					{hours.map((hour, index) => (
						<span key={`hour-${hour}`} className="bo-heat-hour">
							{index % labelEvery === 0 ? `${hour}h` : ""}
						</span>
					))}
				</div>
			</div>
			<div className="bo-heat-legend" aria-hidden>
				<span>Menos</span>
				{[0, 1, 2, 3, 4].map((step) => (
					<span key={step} className={`bo-heat-cell is-l${step}`} />
				))}
				<span>Mais</span>
			</div>
			<figcaption className="bo-chart-summary">Horas com mais movimento: {busiest.join("; ")}.</figcaption>
		</figure>
	);
}
