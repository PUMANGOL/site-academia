"use client";

import Image from "next/image";
import { useState } from "react";
import { isExternal } from "@/app/components/page-blocks/use-block-content";
import { useI18n } from "@/app/i18n/I18nProvider";

export const YOUTUBE_ID = "Z8PMsGDGL5U";
export const VIDEO_POSTER = "/assets/img/academia/event-audience.jpg";

// Pré-visualização do vídeo: mostra uma capa nossa e só carrega o leitor do
// YouTube depois do clique. Até lá, a página não faz pedidos ao YouTube.
export default function VideoPlayer({
	videoId = YOUTUBE_ID,
	poster = VIDEO_POSTER,
	intro,
	intro2,
}: {
	videoId?: string;
	poster?: string;
	intro?: string;
	intro2?: string;
}) {
	const [playing, setPlaying] = useState(false);
	const { t } = useI18n();
	const embedSrc = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`;

	return (
		<div className={`video_area${playing ? " is-playing" : ""}`}>
			{playing ? (
				<iframe
					className="video_area-embed"
					src={embedSrc}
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
						sizes="(max-width: 1320px) 100vw, 1320px"
						className="video_area-poster"
						unoptimized={isExternal(poster)}
					/>
					<div className="row g-3 g-md-4 wow fadeInUp">
						<div className="col-lg-6 col-md-7 align-self-center text-center video_area-title">
							<h2>
								{intro ?? t("video.intro")} <br />
								{intro2 ?? t("video.intro2")}
							</h2>
						</div>

						<div className="col-lg-6 col-md-5 align-self-center text-center">
							<button
								type="button"
								className="vplay_btn"
								aria-label={t("video.play")}
								onClick={() => setPlaying(true)}
							>
								<i className="ph ph-play"></i>
							</button>
							<p className="video_area-note">{t("video.notice")}</p>
						</div>
					</div>
				</>
			)}
		</div>
	);
}
