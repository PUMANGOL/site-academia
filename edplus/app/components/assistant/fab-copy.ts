// Textos do botão "Falar connosco", do balão e da casca do painel: são os
// únicos textos do assistente que vão com todas as páginas. A conversa tem os
// seus em copy.ts, que só carrega quando o painel abre.
export const fabCopy = {
	pt: {
		open: "Falar connosco: abrir o assistente virtual",
		resume: "Continuar a conversa",
		resumeLabel: "Continuar a conversa com o assistente virtual",
		teaser: "Sou o assistente virtual da Academia. Posso ajudar a encontrar a formação certa?",
		teaserClose: "Fechar a sugestão",
		title: "Assistente virtual",
		disclaimer: "Respostas com base no que está publicado no site.",
		close: "Fechar a conversa",
		loading: "A abrir o assistente…",
		failed: "Não foi possível abrir o assistente agora. Pode pedir o contacto de um consultor.",
		consultant: "Falar com um consultor",
		bar: "Abrir o assistente virtual",
		context: "Assistente virtual",
	},
	en: {
		open: "Talk to us: open the virtual assistant",
		resume: "Continue the conversation",
		resumeLabel: "Continue the conversation with the virtual assistant",
		teaser: "I'm the Academy's virtual assistant. Can I help you find the right training?",
		teaserClose: "Close the suggestion",
		title: "Virtual assistant",
		disclaimer: "Answers based on what is published on the site.",
		close: "Close the conversation",
		loading: "Opening the assistant…",
		failed: "The assistant could not open right now. You can ask a consultant to contact you.",
		consultant: "Talk to a consultant",
		bar: "Open the virtual assistant",
		context: "Virtual assistant",
	},
} as const;

export type FabCopy = (typeof fabCopy)["pt"];
