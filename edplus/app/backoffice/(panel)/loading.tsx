import { PageSkeleton } from "@/app/backoffice/components/ui/page-skeleton";

// Enquanto o servidor prepara um ecrã do backoffice, o menu e o topo ficam e o conteúdo
// mostra a forma do que vem a seguir (com a barra de progresso no topo).
export default function BackofficeLoading() {
	return <PageSkeleton variant="lista" />;
}
