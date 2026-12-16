// Montra de áreas ("Comece pela sua necessidade") e capas dos programas.
// As frases de necessidade (needs.n1…n6), os nomes das áreas (areas.*.name) e as
// descrições (category.desc.*) já existem em messages.ts e são reutilizados.
export const areas = {
	pt: {
		areasShow: {
			kicker: "Áreas de formação",
			lead: "Cinco áreas, do terreno à administração. Escolha a que está mais perto do seu problema.",
			listLabel: "Áreas de formação",
			count: "{count} programas",
			countOne: "1 programa",
			examples: "Alguns programas",
			seeAll: "Ver os {count} programas desta área",
			seeAllOne: "Ver o programa desta área",
			seeArea: "Ver esta área no catálogo",
			unsure: "Ainda não sabe por onde começar?",
			desc: {
				hsse: "Condução, empilhadores, HSST, primeiros socorros, incêndios e matérias perigosas.",
				lideranca: "Liderança de equipas, comunicação, conflitos, ética e pensamento crítico.",
				atendimento: "Atendimento, excelência, reclamações e a jornada do cliente.",
				gestao: "Finanças, projectos, planeamento estratégico e gestão de risco.",
				tecnologia: "Literacia digital, inteligência artificial, cibersegurança, Excel e Power BI.",
			},
		},
	},
	en: {
		areasShow: {
			kicker: "Training areas",
			lead: "Five areas, from the shop floor to the boardroom. Pick the one closest to your problem.",
			listLabel: "Training areas",
			count: "{count} programmes",
			countOne: "1 programme",
			examples: "Some programmes",
			seeAll: "See the {count} programmes in this area",
			seeAllOne: "See the programme in this area",
			seeArea: "See this area in the catalogue",
			unsure: "Not sure where to start?",
			desc: {
				hsse: "Driving, forklifts, occupational health and safety, first aid, fire and hazardous materials.",
				lideranca: "Team leadership, communication, conflict, ethics and critical thinking.",
				atendimento: "Customer service, excellence, complaints and the customer journey.",
				gestao: "Finance, projects, strategic planning and risk management.",
				tecnologia: "Digital literacy, artificial intelligence, cybersecurity, Excel and Power BI.",
			},
		},
	},
} as const;
