// Páginas interiores: Conhecimento (cartões, artigo e últimas notícias na página
// inicial), Contactos e rodapé. Espaço de nomes "inner" (não existe em messages.ts).
export const pages = {
	pt: {
		inner: {
			newsAll: "Ver todo o conhecimento",
			contactPhotos: "A Academia em Talatona",
			contactCaption1: "A entrada da Academia",
			contactCaption2: "A recepção",
		},
	},
	en: {
		inner: {
			newsAll: "See all in Knowledge",
			contactPhotos: "The Academy in Talatona",
			contactCaption1: "The Academy's entrance",
			contactCaption2: "The reception",
		},
	},
} as const;
