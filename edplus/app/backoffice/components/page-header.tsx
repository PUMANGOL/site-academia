// Mantido para os ecrãs existentes: o cabeçalho de página vive no kit (ui/page-header).
// <PageHeader title description>…acções…</PageHeader> continua a funcionar; os ecrãs novos
// podem passar também `breadcrumbs`, `badge` e `actions`.
export { PageHeader as default } from "./ui/page-header";
export type { Breadcrumb } from "./ui/page-header";
