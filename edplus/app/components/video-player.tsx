"use client";

import Image from "next/image";
import { useState } from "react";
import { Icon } from "@/app/components/ap-icons";
import { isExternal } from "@/app/components/page-blocks/use-block-content";
import { useI18n } from "@/app/i18n/I18nProvider";

export const YOUTUBE_ID = "Z8PMsGDGL5U";
export const VIDEO_POSTER = "/assets/img/about/sala-formacao.jpg";

// Pré-visualização do vídeo: mostra uma capa nossa e só carrega o leitor do
// YouTube depois do clique. Até lá, a página não faz pedidos ao YouTube.
export default function VideoPlayer({
	videoId = YOUTUBE_ID,
	poster = VIDEO_POSTER,
}: {
	videoId?: string;
	poster?: string;
}) {
	const [playing, setPlaying] = useState(false);
	const { t } = useI18n();

	return (
		<div className="ap-video">
			{playing ? (
				<iframe
					src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`}
					title="Academia Pumangol"
					allow="autoplay; encrypted-media; fullscreen"
					allowFullScreen
				/>
			) : (
				<>
					<Image
						src={poster}
						alt=""
						fill
						sizes="(max-width: 831px) 100vw, 640px"
						unoptimized={isExternal(poster)}
					/>
					<button type="button" className="ap-btn" onClick={() => setPlaying(true)}>
						<Icon name="play" />
						{t("video.play")}
					</button>
					<p>{t("video.notice")}</p>
				</>
			)}
		</div>
	);
}
