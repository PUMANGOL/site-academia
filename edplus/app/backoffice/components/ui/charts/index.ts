// Gráficos do backoffice. Os três primeiros são componentes de cliente (Recharts);
// os restantes são SVG/CSS simples e também se exportam do kit principal.
// import { TrendChart, BarsChart, DonutChart } from "@/app/backoffice/components/ui/charts";

export { TrendChart } from "./trend-chart";
export { BarsChart } from "./bars-chart";
export { DonutChart, type DonutSlice } from "./donut-chart";
export { FunnelChart, BarList, type FunnelStep, type BarListItem } from "./funnel-chart";
export { Sparkline } from "./sparkline";
export { HeatGrid, type HeatCell } from "./heat-grid";
export { ChartFrame, ChartTooltip, type ChartRow, type LegendEntry } from "./chart-frame";
export { chartColor, useChartTheme, useReducedMotion, type ChartColor, type ChartSeries, type ChartTheme } from "./theme";
