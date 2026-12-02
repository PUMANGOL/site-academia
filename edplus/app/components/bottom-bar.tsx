"use client";

import { useEffect, useState, type ReactNode, type RefObject } from "react";

// Barra inferior do telemóvel com a acção principal da página. Aparece quando
// o elemento `anchor` (onde essa acção já está) sai do ecrã. Enquanto existe,
// o botão "Falar connosco" esconde-se no telemóvel para não se sobreporem.
export default function BottomBar({
	anchor,
	children,
}: {
	anchor: RefObject<HTMLElement | null>;
	children: ReactNode;
}) {
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		const element = anchor.current;
		if (!element || typeof IntersectionObserver === "undefined") return;
		const io = new IntersectionObserver((entries) => setVisible(!entries[0]?.isIntersecting));
		io.observe(element);
		document.body.dataset.apBar = "1";
		return () => {
			io.disconnect();
			delete document.body.dataset.apBar;
		};
	}, [anchor]);

	return (
		<div className="ap-bar" hidden={!visible}>
			{children}
		</div>
	);
}
