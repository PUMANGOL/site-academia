// Linha miniatura em SVG simples: sem eixos nem interacção, para os indicadores e as tabelas.
export function Sparkline({
	values,
	width = 88,
	height = 32,
	tone = "neutral",
	area = true,
	label,
	className,
}: {
	// Do mais antigo para o mais recente.
	values: readonly number[];
	width?: number;
	height?: number;
	tone?: "neutral" | "brand" | "good" | "bad";
	area?: boolean;
	// Descrição para leitores de ecrã; sem ela a linha é decorativa.
	label?: string;
	className?: string;
}) {
	const points = values.filter((value) => Number.isFinite(value));
	if (points.length < 2) return null;

	const pad = 4;
	const min = Math.min(...points);
	const max = Math.max(...points);
	const range = max - min || 1;
	const step = (width - pad * 2) / (points.length - 1);
	const coords = points.map((value, index) => {
		const x = pad + index * step;
		// Série plana: a linha fica a meio.
		const y = max === min ? height / 2 : pad + (1 - (value - min) / range) * (height - pad * 2);
		return [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as const;
	});
	const line = coords.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x} ${y}`).join(" ");
	const [lastX, lastY] = coords[coords.length - 1];
	const fill = `${line} L${lastX} ${height} L${coords[0][0]} ${height} Z`;

	return (
		<svg
			className={["bo-spark", `is-${tone}`, className].filter(Boolean).join(" ")}
			width={width}
			height={height}
			viewBox={`0 0 ${width} ${height}`}
			role={label ? "img" : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
			focusable="false"
		>
			{area ? <path className="bo-spark-area" d={fill} /> : null}
			<path className="bo-spark-line" d={line} />
			<circle className="bo-spark-dot" cx={lastX} cy={lastY} r={3} />
		</svg>
	);
}
