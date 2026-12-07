import Image from "next/image";
import Link from "next/link";
import SiteLogo from "@/app/components/site-logo";
import { brandImages } from "@/app/data/brand-images";

// Proporção real do símbolo (505 × 321): a largura deriva sempre da altura.
const SYMBOL_RATIO = 505 / 321;

// Logótipo da casca. Assenta sempre em Midnight Green (barra lateral, painel de entrada),
// por isso usa a versão negativa do manual; `mark` junta o símbolo para a barra recolhida.
export default function AdminLogo({
	compact = false,
	mark = false,
	href = "/backoffice",
}: {
	compact?: boolean;
	mark?: boolean;
	href?: string;
}) {
	const height = compact ? 28 : 34;

	return (
		<Link href={href} className="admin-logo" aria-label="Academia Pumangol, início do backoffice">
			<SiteLogo height={height} inverted priority className="admin-logo-full" />
			{mark ? (
				<Image
					src={brandImages.symbolWhite}
					alt=""
					width={Math.round(28 * SYMBOL_RATIO)}
					height={28}
					className="admin-logo-mark"
				/>
			) : null}
		</Link>
	);
}
