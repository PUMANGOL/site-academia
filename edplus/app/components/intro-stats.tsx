"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useBlockContent, type BlockData } from "@/app/components/page-blocks/use-block-content";
import type { Locale } from "@/app/i18n/messages";

const formatEn = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

// Separador de milhares do idioma activo, como o selo do topo: "2.500" em português
// (o Intl pt-PT escreveria "2500" e "45 000") e "2,500" em inglês.
function formatNumber(n: number, locale: Locale) {
	const value = Math.round(n);
	if (locale === "en") return formatEn.format(value);
	return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function useCountUp(target: number, active: boolean) {
	const [value, setValue] = useState(target);
	useEffect(() => {
		if (!active) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const start = performance.now();
		const duration = 1300;
		let frame = 0;
		const tick = (now: number) => {
			const p = Math.min((now - start) / duration, 1);
			setValue(target * (1 - Math.pow(1 - p, 3)));
			if (p < 1) frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [active, target]);
	return value;
}

// Prova logo a seguir ao topo: os números da Academia e o parceiro.
export default function IntroStats({ data }: { data?: BlockData }) {
	const { text, list, itemText, locale } = useBlockContent("introStats", data);
	const ref = useRef<HTMLDListElement>(null);
	const [inView, setInView] = useState(false);

	useEffect(() => {
		const el = ref.current;
		if (!el || typeof IntersectionObserver === "undefined") return;
		const io = new IntersectionObserver(
			(entries) => {
				if (entries[0]?.isIntersecting) {
					setInView(true);
					io.disconnect();
				}
			},
			{ threshold: 0.35 }
		);
		io.observe(el);
		return () => io.disconnect();
	}, []);

	return (
		<section id="intro" className="ap-sec ap-sec-tight">
			<div className="container">
				<div className="ap-proof" data-r>
					<dl className="ap-nums" ref={ref}>
						{list("stats").map((item, index) => (
							<Stat
								key={index}
								target={Number(itemText(item, "value")) || 0}
								suffix={itemText(item, "suffix")}
								label={itemText(item, "label")}
								active={inView}
								locale={locale}
							/>
						))}
					</dl>
					<p className="ap-partner-pill">
						<span>{text("partnerLabel")}</span>
						<Image
							src="/assets/img/about/nova-logo-exec-education.png"
							alt={text("partnerName")}
							width={625}
							height={110}
						/>
					</p>
				</div>
			</div>
		</section>
	);
}

function Stat({
	target,
	suffix,
	label,
	active,
	locale,
}: {
	target: number;
	suffix: string;
	label: string;
	active: boolean;
	locale: Locale;
}) {
	const value = useCountUp(target, active);
	return (
		<div>
			<dt>
				{formatNumber(value, locale)}
				{suffix}
			</dt>
			<dd>{label}</dd>
		</div>
	);
}
