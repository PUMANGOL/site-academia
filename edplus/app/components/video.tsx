"use client";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import { youtubeId } from "@/lib/page-blocks";
import VideoPlayer from "./video-player";

// Vídeo com o essencial ao lado, em texto, para quem não o quer ver.
export default function VideoBlock({ data }: { data?: BlockData }) {
	const { text, list, itemText } = useBlockContent("video", data);
	const points = list("points");
	const player = (
		<VideoPlayer videoId={youtubeId(text("youtube")) ?? undefined} poster={text("poster") || undefined} />
	);

	return (
		<section className="ap-sec">
			<div className="container">
				<h2 data-r>{text("title")}</h2>
				{points.length ? (
					<div className="ap-duo" data-r>
						{player}
						<div>
							<p>{text("sideTitle")}</p>
							<ul className="ap-list">
								{points.map((item, index) => (
									<li key={index}>{itemText(item, "text")}</li>
								))}
							</ul>
						</div>
					</div>
				) : (
					<div className="ap-solo" data-r>
						{player}
					</div>
				)}
			</div>
		</section>
	);
}
