// Kit de interface do backoffice (SPEC, secção 5).
// import { PageHeader, KpiGrid, KpiCard, Panel, DataTable, … } from "@/app/backoffice/components/ui";

export { PageHeader, Section, type Breadcrumb } from "./page-header";
export { Panel } from "./panel";
export { KpiCard, KpiGrid, type KpiDelta, type KpiTone } from "./kpi";
export { Tabs, type TabItem } from "./tabs";
export { PeriodFilter } from "./period-filter";
export {
	PERIOD_KEYS,
	PERIOD_PRESETS,
	periodLabels,
	resolvePeriod,
	isPeriodKey,
	luandaDay,
	luandaDayStart,
	formatLuandaDate,
	type PeriodKey,
	type PeriodGranularity,
	type ResolvedPeriod,
} from "./period";
export { DataTable, SortLink, TableToolbar, type DataTableColumn, type ToolbarFilter } from "./data-table";
export { SelectAllCheckbox, FormAutoSubmit } from "./table-client";
export { Pagination, ResultCount } from "./pagination";
export { StatusBadge, type StatusTone } from "./status-badge";
export { EmptyState } from "./empty-state";
export { Timeline, type TimelineItem } from "./timeline";
export { Avatar } from "./avatar";
export { ProgressBar } from "./progress-bar";
export { DefinitionList, type DefinitionItem } from "./definition-list";
export { Alert, Field } from "./feedback";
export { Can, PermissionsProvider, usePermissions, type PermissionsValue } from "./permissions";
export { NavigationProgress, RouteBusy, finishNavigation, startNavigation } from "./navigation-progress";
export { PageSkeleton } from "./page-skeleton";

// Os gráficos em Recharts (TrendChart, BarsChart, DonutChart) importam-se de "./charts",
// para a biblioteca só entrar nas páginas que os desenham:
// import { TrendChart, BarsChart, DonutChart } from "@/app/backoffice/components/ui/charts";
export { FunnelChart, BarList, type FunnelStep, type BarListItem } from "./charts/funnel-chart";
export { Sparkline } from "./charts/sparkline";
export { HeatGrid, type HeatCell } from "./charts/heat-grid";
export type { ChartColor, ChartSeries } from "./charts/theme";
export type { ChartRow } from "./charts/chart-frame";

export {
	buildHref,
	hiddenParams,
	paramValue,
	parsePage,
	parseSort,
	toSearchParams,
	type ParamOverrides,
	type SearchParamsInput,
	type SortDirection,
	type SortState,
} from "./url";
export {
	formatCompact,
	formatDecimal,
	formatHours,
	formatNumber,
	formatPercent,
	formatValue,
	initials,
	percentChange,
	share,
	type ValueFormat,
} from "./format";
export {
	NAV_GROUPS,
	BACKOFFICE_HOME,
	findNavLocation,
	firstAllowedHref,
	isNavItemActive,
	visibleNav,
	type NavBadges,
	type NavGroup,
	type NavItem,
} from "./nav";
