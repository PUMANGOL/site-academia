"use client";

import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import {
	isExternal,
	useBlockContent,
	type BlockData,
} from "@/app/components/page-blocks/use-block-content";

// Formadores na página inicial: fotografia real, nome e área em que ensinam.
// No telemóvel a lista desliza na horizontal.
export default function TrainersHighlight({ data }: { data?: BlockData }) {
	const { text, list, itemText } = useBlockContent("trainersHighlight", data);
	const trainers = list("items");

	return (
		<section id="formadores" className="ap-sec">
			<div className="container">
				<h2 data-r>{text("title")}</h2>
				{text("lead") ? <p className="ap-sub">{text("lead")}</p> : null}
				<div className="ap-people ap-people-car">
					{trainers.map((item, index) => {
						const photo = itemText(item, "photo");
						const name = itemText(item, "name");
						// Cada formador leva ao link definido no backoffice (por omissão, a lista de formadores).
						const href = itemText(item, "href") || "/instructors";
						return (
							<article key={index} data-r style={{ "--d": `${index * 0.08}s` } as CSSProperties}>
								<Link href={href} className="d-block text-decoration-none">
									{photo ? (
										<Image
											src={photo}
											// O nome segue logo abaixo, dentro do mesmo link.
											alt=""
											width={480}
											height={480}
											sizes="(max-width: 831px) 62vw, 25vw"
											unoptimized={isExternal(photo)}
										/>
									) : (
										<div className="ap-mono" aria-hidden="true">
											{name
												.split(" ")
												.map((part) => part[0])
												.join("")
												.slice(0, 2)}
										</div>
									)}
									<h3>{name}</h3>
								</Link>
								{itemText(item, "role") ? <p>{itemText(item, "role")}</p> : null}
								{itemText(item, "teaches") ? (
									<p>
										{text("teaches")}: {itemText(item, "teaches")}
									</p>
								) : null}
							</article>
						);
					})}
				</div>
				{text("buttonLabel") ? (
					<p className="ap-more">
						<Link href={text("buttonHref") || "/instructors"}>{text("buttonLabel")}</Link>
					</p>
				) : null}
			</div>
		</section>
	);
}
