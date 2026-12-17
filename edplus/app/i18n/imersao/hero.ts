// Palco fotográfico do topo da página inicial (bloco "hero"): legenda de cada
// fotografia de nível e nome do selector de níveis. As legendas das fotografias
// reais dizem o que se vê (e onde), só com factos que o site já publica.
export const hero = {
	pt: {
		stage: {
			captionDecide: "Conversa na recepção da Academia",
			captionManage: "Formação em sala, em Talatona",
			captionExecute: "Formandos com os certificados, em frente à Academia",
			levelsLabel: "Formação por nível",
			slideSession: "Sessão de formação na Academia",
			photosLabel: "Fotografias da Academia",
			slide: "Fotografia {n} de {total}",
			pause: "Pausar as fotografias",
			play: "Continuar as fotografias",
		},
	},
	en: {
		stage: {
			captionDecide: "A conversation at the Academy's reception",
			captionManage: "Classroom training in Talatona",
			captionExecute: "Trainees holding their certificates in front of the Academy",
			levelsLabel: "Training by level",
			slideSession: "A training session at the Academy",
			photosLabel: "Photographs of the Academy",
			slide: "Photograph {n} of {total}",
			pause: "Pause the photographs",
			play: "Resume the photographs",
		},
	},
} as const;
