"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { pictureBySrc, type Picture } from "@/app/data/imagery";
import { useI18n } from "@/app/i18n/I18nProvider";
import { safeImageSrc } from "@/lib/safe-image";

type FotoProps = {
	// Uma entrada do registo (app/data/imagery.ts) ou um endereço vindo de um
	// campo de imagem do construtor de páginas ou da base de dados.
	picture: Picture | string | null | undefined;
	// Texto alternativo quando `picture` é um endereço (as entradas do registo trazem o seu).
	alt?: string;
	// Larguras reais em que a imagem aparece, como em next/image.
	sizes: string;
	// Proporção da moldura, por exemplo "4 / 5". Sem ela, o CSS dá a altura à moldura.
	ratio?: string;
	className?: string;
	// O texto ao lado já diz o mesmo: a imagem fica fora da leitura (alt vazio).
	decorative?: boolean;
	// As imagens ilustrativas levam a etiqueta "Imagem ilustrativa"; só as capas
	// pequenas de cartão a dispensam (tag={false}).
	tag?: boolean;
	// Só para a primeira imagem visível da página.
	eager?: boolean;
	// Entra com cortina quando o elemento data-r que a contém fica visível.
	wipe?: boolean;
	// object-position, quando não vem do registo.
	focus?: string;
	style?: CSSProperties;
};

// Fotografia do site: next/image dentro de uma moldura com proporção, com o
// texto alternativo no idioma activo e o recorte centrado no ponto de interesse.
// Nunca lança excepção: um endereço em falta, inválido ou que não carrega deixa
// a moldura vazia, com a cor de fundo.
export default function Foto({
	picture,
	alt,
	sizes,
	ratio,
	className,
	decorative,
	tag = true,
	eager,
	wipe,
	focus,
	style,
}: FotoProps) {
	const { locale, t } = useI18n();
	const [failed, setFailed] = useState<string | null>(null);
	// Endereço da imagem que já carregou: a cortina (data-wipe) só abre depois disso.
	const [loaded, setLoaded] = useState<string | null>(null);
	// Um endereço que é o de uma imagem do registo usa a entrada do registo.
	const entry = picture && typeof picture === "object" ? picture : pictureBySrc(picture?.trim());
	const source = safeImageSrc(entry ? entry.src : picture);
	const illustrative = entry?.kind === "ilustrativa";
	const text = decorative
		? ""
		: entry
			? `${illustrative ? `${t("imagery.illustrativeAlt")} ` : ""}${entry.alt[locale] ?? entry.alt.pt}`
			: (alt ?? "");
	const position = focus ?? entry?.focus;
	const shown = source && failed !== source.src;

	return (
		<span
			className={`ap-foto${shown ? "" : " is-empty"}${className ? ` ${className}` : ""}`}
			style={ratio ? { aspectRatio: ratio, ...style } : style}
			data-wipe={wipe && shown ? "" : undefined}
			data-loaded={shown && loaded === source.src ? "" : undefined}
		>
			{shown ? (
				<Image
					key={source.src}
					src={source.src}
					alt={text}
					fill
					sizes={sizes}
					loading={eager ? "eager" : undefined}
					fetchPriority={eager ? "high" : undefined}
					unoptimized={source.external}
					style={position ? { objectPosition: position } : undefined}
					onLoad={() => setLoaded(source.src)}
					onError={() => setFailed(source.src)}
				/>
			) : null}
			{shown && illustrative && tag ? <span className="ap-foto-tag" aria-hidden="true">{t("imagery.illustrative")}</span> : null}
		</span>
	);
}
