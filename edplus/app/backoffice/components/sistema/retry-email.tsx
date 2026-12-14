"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { retryEmailJob } from "@/app/actions/admin/emails";
import { useSistemaFeedback } from "./feedback";

// "Tentar de novo" num e-mail falhado: volta à fila como pendente, com as tentativas a zero.
// O aviso aparece acima da lista (SistemaFeedback), porque a linha sai dos "falhados".
export function RetryEmailButton({
	id,
	description,
	compact = false,
}: {
	id: string;
	// "Confirmação de inscrição para ana@exemplo.com": para o nome acessível e o aviso.
	description: string;
	compact?: boolean;
}) {
	const router = useRouter();
	const feedback = useSistemaFeedback();
	const [pending, startTransition] = useTransition();

	function retry() {
		startTransition(async () => {
			const result = await retryEmailJob(id);
			if (!result.ok) {
				feedback.error(`Não foi possível repetir o envio (${description}): ${result.error}`);
				return;
			}
			feedback.success(`O e-mail ${description} voltou à fila de envio. O estado actualiza-se quando o envio terminar.`);
			router.refresh();
		});
	}

	return (
		<button
			aria-busy={pending || undefined}
			type="button"
			className={`admin-btn admin-btn-outline${compact ? " admin-btn-sm" : ""}`}
			onClick={retry}
			disabled={pending}
			aria-label={pending ? undefined : `Tentar de novo: ${description}`}
		>
			<i className="ph ph-arrow-clockwise" aria-hidden />
			{pending ? "A repetir…" : "Tentar de novo"}
		</button>
	);
}
