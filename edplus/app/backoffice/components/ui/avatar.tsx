import { initials } from "./format";

// Avatar com as iniciais do nome (ou a fotografia, quando existe).
export function Avatar({
	name,
	src,
	size = "md",
	className,
}: {
	name: string;
	src?: string | null;
	size?: "sm" | "md" | "lg" | "xl";
	className?: string;
}) {
	const classes = ["bo-avatar", size !== "md" ? `bo-avatar-${size}` : "", className ?? ""].filter(Boolean).join(" ");

	// Decorativo: o nome aparece sempre ao lado, em texto.
	return (
		<span className={classes} aria-hidden>
			{src ? (
				// eslint-disable-next-line @next/next/no-img-element -- fotografias de origem variável (ficheiros enviados)
				<img src={src} alt="" loading="lazy" />
			) : (
				initials(name)
			)}
		</span>
	);
}
