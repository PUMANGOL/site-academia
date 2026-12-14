import { PageSkeleton } from "@/app/backoffice/components/ui/page-skeleton";

// Página de detalhe ou de edição: cabeçalho e duas colunas enquanto os dados chegam.
export default function DetailLoading() {
	return <PageSkeleton variant="detalhe" />;
}
