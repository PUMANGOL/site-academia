"use client";

import { useEffect, useRef } from "react";

// Melhorias progressivas das tabelas: tudo funciona sem elas (ligações e formulários GET).

// Caixa "seleccionar tudo" do cabeçalho: marca as caixas com o mesmo `name` na tabela.
export function SelectAllCheckbox({ name, label = "Seleccionar todas as linhas" }: { name: string; label?: string }) {
	const ref = useRef<HTMLInputElement>(null);

	useEffect(() => {
		const master = ref.current;
		const table = master?.closest("table");
		if (!master || !table) return;

		const boxes = () =>
			[...table.querySelectorAll<HTMLInputElement>(`tbody input[type="checkbox"][name="${CSS.escape(name)}"]`)];
		const sync = () => {
			const all = boxes();
			const checked = all.filter((box) => box.checked).length;
			master.checked = all.length > 0 && checked === all.length;
			master.indeterminate = checked > 0 && checked < all.length;
			all.forEach((box) => box.closest("tr")?.classList.toggle("is-selected", box.checked));
		};
		const onMaster = () => {
			boxes().forEach((box) => {
				box.checked = master.checked;
			});
			sync();
			// Avisa quem escuta a selecção (barra das acções em lote).
			table.dispatchEvent(new Event("change", { bubbles: true }));
		};
		const onBody = (event: Event) => {
			if (event.target !== master) sync();
		};

		master.addEventListener("change", onMaster);
		table.addEventListener("change", onBody);
		sync();
		return () => {
			master.removeEventListener("change", onMaster);
			table.removeEventListener("change", onBody);
		};
	}, [name]);

	return <input ref={ref} type="checkbox" aria-label={label} />;
}

// Dentro de um <form>: envia-o quando muda um campo marcado com data-auto-submit.
export function FormAutoSubmit() {
	const ref = useRef<HTMLSpanElement>(null);

	useEffect(() => {
		const form = ref.current?.closest("form");
		if (!form) return;
		const onChange = (event: Event) => {
			const target = event.target as HTMLElement | null;
			if (target?.hasAttribute("data-auto-submit")) form.requestSubmit();
		};
		form.addEventListener("change", onChange);
		return () => form.removeEventListener("change", onChange);
	}, []);

	return <span ref={ref} hidden />;
}
