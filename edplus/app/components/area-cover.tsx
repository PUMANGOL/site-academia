import { ICON_PATHS } from "@/app/components/ap-icons";
import { isAreaSlug, type AreaSlug } from "@/lib/programme-meta";

// Padrão gráfico "trajecto": a linha em degradé do manual, os marcos e a grelha
// de pontos do economato. Enquanto um programa não tiver fotografia própria,
// usa a capa da sua área, desenhada aqui. Os arcos ficam só no logótipo.

const INK = "#07525D";
const PUMANGOL = "#00764A";
const GREEN = "#75A63D";
const DEEP = "#053E46";
const TINT = "#EEF6E7";

type Cover = {
	bg: string;
	stroke: string;
	ink: string;
	icon: AreaSlug;
	iconAt: [number, number];
	path: string;
	nodes: [number, number][];
};

const COVERS: Record<AreaSlug, Cover> = {
	hsse: {
		bg: INK,
		stroke: "url(#ap-tg)",
		ink: "#fff",
		icon: "hsse",
		// Na capa 16:5 da ficha só se vê y 30–130: o escudo começa em y≈39 e não é cortado.
		iconAt: [250, 34],
		path: "M-8 128H86a16 16 0 0 0 16-16V64a16 16 0 0 1 16-16h78a16 16 0 0 1 16 16v32a16 16 0 0 0 16 16h100",
		nodes: [
			[102, 88],
			[212, 80],
		],
	},
	lideranca: {
		bg: PUMANGOL,
		stroke: "#fff",
		ink: "#fff",
		icon: "lideranca",
		iconAt: [26, 78],
		path: "M-8 44H120a16 16 0 0 1 16 16v44a16 16 0 0 0 16 16h80a16 16 0 0 0 16-16V-8",
		nodes: [
			[136, 82],
			[248, 60],
		],
	},
	atendimento: {
		bg: GREEN,
		stroke: INK,
		ink: INK,
		icon: "atendimento",
		iconAt: [236, 34],
		path: "M-8 100H60a16 16 0 0 0 16-16V52a16 16 0 0 1 16-16h64a16 16 0 0 1 16 16v60a16 16 0 0 0 16 16h148",
		nodes: [
			[76, 68],
			[172, 82],
		],
	},
	gestao: {
		bg: DEEP,
		stroke: "url(#ap-tg)",
		ink: "#fff",
		icon: "gestao",
		iconAt: [240, 78],
		path: "M-8 136H70a16 16 0 0 0 16-16V104a16 16 0 0 1 16-16h56a16 16 0 0 0 16-16V56a16 16 0 0 1 16-16h138",
		nodes: [
			[86, 112],
			[174, 64],
		],
	},
	tecnologia: {
		bg: TINT,
		stroke: "url(#ap-tg)",
		ink: INK,
		icon: "tecnologia",
		iconAt: [236, 74],
		path: "M40 168V96a16 16 0 0 1 16-16h96a16 16 0 0 0 16-16V40a16 16 0 0 1 16-16h144",
		nodes: [
			[40, 120],
			[168, 52],
		],
	},
};

// Degradés e grelha de pontos partilhados por todas as capas. Entra uma vez no layout.
export function TrajectoryDefs() {
	return (
		<svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
			<defs>
				<linearGradient id="ap-tg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="320" y2="0">
					<stop offset="0" stopColor="#CCD341" />
					<stop offset=".2" stopColor={GREEN} />
					<stop offset=".42" stopColor="#2C8A55" />
					<stop offset=".7" stopColor="#891625" />
					<stop offset="1" stopColor="#D20523" />
				</linearGradient>
				<linearGradient id="ap-tgv" gradientUnits="userSpaceOnUse" x1="0" y1="320" x2="240" y2="0">
					<stop offset="0" stopColor="#CCD341" />
					<stop offset=".3" stopColor={GREEN} />
					<stop offset=".55" stopColor="#2C8A55" />
					<stop offset=".8" stopColor="#891625" />
					<stop offset="1" stopColor="#D20523" />
				</linearGradient>
				<linearGradient id="ap-tgr" gradientUnits="userSpaceOnUse" x1="360" y1="0" x2="100" y2="0">
					<stop offset="0" stopColor="#CCD341" />
					<stop offset=".3" stopColor={GREEN} />
					<stop offset=".6" stopColor="#2C8A55" />
					<stop offset=".85" stopColor="#891625" />
					<stop offset="1" stopColor="#D20523" />
				</linearGradient>
				<pattern id="ap-dots" width="16" height="16" patternUnits="userSpaceOnUse">
					<circle cx="2" cy="2" r="1.3" fill="#fff" fillOpacity=".17" />
				</pattern>
				<pattern id="ap-dots-ink" width="16" height="16" patternUnits="userSpaceOnUse">
					<circle cx="2" cy="2" r="1.3" fill={INK} fillOpacity=".16" />
				</pattern>
			</defs>
		</svg>
	);
}

// Capa gráfica de uma área. Sem área conhecida, usa a de liderança.
export function AreaCover({ area }: { area: string | null | undefined }) {
	const cover = COVERS[isAreaSlug(area) ? area : "lideranca"];
	return (
		<svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
			<rect width="320" height="160" fill={cover.bg} />
			<rect width="320" height="160" fill={cover.ink === "#fff" ? "url(#ap-dots)" : "url(#ap-dots-ink)"} />
			<path
				className="ap-tp"
				pathLength={1}
				d={cover.path}
				fill="none"
				stroke={cover.stroke}
				strokeWidth="7"
				strokeLinecap="round"
			/>
			{cover.nodes.map(([x, y]) => (
				<circle key={`${x}-${y}`} cx={x} cy={y} r="6" fill={cover.ink} stroke={cover.bg} strokeWidth="3.5" />
			))}
			<g
				transform={`translate(${cover.iconAt[0]} ${cover.iconAt[1]}) scale(2.3)`}
				fill="none"
				stroke={cover.ink}
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
				dangerouslySetInnerHTML={{ __html: ICON_PATHS[cover.icon] }}
			/>
		</svg>
	);
}

// Capa do Catálogo de Formação 2026, usada no pedido do catálogo.
export function CatalogueCover({ title1, title2 }: { title1: string; title2: string }) {
	const font = "var(--ap-font), Arial, sans-serif";
	return (
		<svg viewBox="0 0 240 320" aria-hidden="true">
			<rect width="240" height="320" fill={INK} />
			<rect width="240" height="320" fill="url(#ap-dots)" />
			<path
				className="ap-tp"
				pathLength={1}
				d="M-8 290H60a18 18 0 0 0 18-18v-50a18 18 0 0 1 18-18h60a18 18 0 0 0 18-18v-34a18 18 0 0 1 18-18h56"
				fill="none"
				stroke="url(#ap-tgv)"
				strokeWidth="8"
				strokeLinecap="round"
			/>
			<circle cx="78" cy="246" r="6.5" fill="#fff" stroke={INK} strokeWidth="3.5" />
			<circle cx="174" cy="168" r="6.5" fill="#fff" stroke={INK} strokeWidth="3.5" />
			<text x="22" y="52" fill="#C8E0A8" fontFamily={font} fontSize="11" fontWeight="700" letterSpacing="1.2">
				ACADEMIA PUMANGOL
			</text>
			<text x="22" y="86" fill="#fff" fontFamily={font} fontSize="22" fontWeight="750">
				{title1}
			</text>
			<text x="22" y="110" fill="#fff" fontFamily={font} fontSize="22" fontWeight="750">
				{title2}
			</text>
			<text x="22" y="150" fill={GREEN} fontFamily={font} fontSize="34" fontWeight="800">
				2026
			</text>
		</svg>
	);
}

// Trajecto do fecho de página: a ponta vermelha marca o próximo passo.
export function RouteMark() {
	return (
		<svg className="ap-route" viewBox="0 0 360 300" aria-hidden="true">
			<rect width="360" height="300" fill="url(#ap-dots)" />
			<path
				className="ap-tp"
				pathLength={1}
				d="M370 46H250a24 24 0 0 0-24 24v84a24 24 0 0 1-24 24H112"
				fill="none"
				stroke="url(#ap-tgr)"
				strokeWidth="8"
				strokeLinecap="round"
			/>
			<circle cx="226" cy="112" r="7" fill="#fff" stroke={INK} strokeWidth="4" />
			<path d="M112 164L92 178l20 14z" fill="#D20523" />
		</svg>
	);
}
