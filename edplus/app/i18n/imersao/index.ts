import { areas } from "./areas";
import { base } from "./base";
import { gallery } from "./gallery";
import { hero } from "./hero";
import { journey } from "./journey";
import { pages } from "./pages";

// Textos da camada de imersão (percurso, áreas, galeria), juntos por
// idioma e acrescentados a messages.ts. Cada módulo tem o seu ficheiro; um espaço
// de nomes novo tem de existir em PT e em EN. Os textos do assistente ficam em
// app/components/assistant/copy.ts: só entram com o painel, que carrega ao abrir.
export const imersao = {
	pt: {
		...base.pt,
		...hero.pt,
		...journey.pt,
		...areas.pt,
		...gallery.pt,
		...pages.pt,
	},
	en: {
		...base.en,
		...hero.en,
		...journey.en,
		...areas.en,
		...gallery.en,
		...pages.en,
	},
} as const;
