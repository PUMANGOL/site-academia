import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Montserrat } from "next/font/google";

import "./globals.css";

// Vendor CSS
import "@/public/assets/bootstrap/css/bootstrap.min.css";
import "@/public/assets/fonts/themify-icons.css";
import "@/public/assets/fonts/fontawesome/css/all.css";
import "@/public/assets/css/line-awesome.css";
import "@/public/assets/css/animate.css";
import "@/public/assets/css/style.css";
import "@/public/assets/css/responsive.css";
import "@/public/assets/bootstrap/css/academia.css";
import "@/public/assets/bootstrap/css/trajecto.css";
import "@/public/assets/bootstrap/css/imersao/base.css";
import "@/public/assets/bootstrap/css/imersao/hero.css";
import "@/public/assets/bootstrap/css/imersao/journey.css";
import "@/public/assets/bootstrap/css/imersao/areas.css";
import "@/public/assets/bootstrap/css/imersao/programmes.css";
import "@/public/assets/bootstrap/css/imersao/steps.css";
import "@/public/assets/bootstrap/css/imersao/gallery.css";
import "@/public/assets/bootstrap/css/imersao/assistant.css";
import "@/public/assets/bootstrap/css/imersao/pages.css";
import TalkFab from "./layouts/talk-fab";
import { TrajectoryDefs } from "./components/area-cover";
import CursorLine from "./components/cursor-line";
import Immersive from "./components/immersive";
import { JourneyProvider } from "./components/journey/journey-store";
import { JOURNEY_COOKIE, parseJourney } from "./components/journey/journeys";
import { LeadProvider } from "./components/lead/lead-provider";
import Reveal from "./components/reveal";
import { InlineScript } from "./components/inline-script";
import Preloader from "./layouts/preloader";
import { I18nProvider } from "./i18n/I18nProvider";
import { ThemeProvider } from "./providers/theme-provider";

// Applied before first paint so the saved theme never flashes the wrong palette.
const themeBootstrap = `(function(){try{var t=localStorage.getItem("academia-theme");if(t!=="light"&&t!=="dark"){t="light"}var r=document.documentElement;r.dataset.theme=t;r.dataset.bsTheme=t;r.style.colorScheme=t}catch(e){}try{if(sessionStorage.getItem("ap-entrada")){document.documentElement.dataset.apEntrada="1"}else{sessionStorage.setItem("ap-entrada","1")}}catch(e){}})();`;

const montserrat = Montserrat({
	subsets: ["latin"],
	display: "swap",
	variable: "--font-montserrat",
});

export const metadata: Metadata = {
	title: { default: "Academia Pumangol", template: "%s · Academia Pumangol" },
	description:
		"Formação executiva e técnica para quem lidera, gere e opera em Angola. Da decisão à execução.",
};

export default async function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	// A jornada do visitante vem num cookie próprio: a página sai certa do servidor.
	const journey = parseJourney((await cookies()).get(JOURNEY_COOKIE)?.value);

	return (
		<html
			lang="pt"
			data-bs-theme="light"
			data-theme="light"
			className={montserrat.variable}
			suppressHydrationWarning
		>
			<head>
				<InlineScript html={themeBootstrap} />
				{/* Sem JavaScript o ecrã de entrada não sai pelo temporizador: escondê-lo logo. */}
				<noscript>
					<style>{".preloader_wrap{display:none}"}</style>
				</noscript>

				<link
					href="https://unpkg.com/boxicons@2.1.4/css/boxicons.min.css"
					rel="stylesheet"
				/>
				<link
					rel="stylesheet"
					href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css"
				/>
			</head>

			{/* O cabeçalho do site público marca o <body> (site-public) antes da hidratação. */}
			<body suppressHydrationWarning>
				<Preloader />
				<ThemeProvider>
					<I18nProvider>
						<JourneyProvider initial={journey}>
							<LeadProvider>
								{children}
								<TalkFab />
							</LeadProvider>
						</JourneyProvider>
						<CursorLine />
						<Immersive />
						<Reveal />
						<TrajectoryDefs />
					</I18nProvider>
				</ThemeProvider>
			</body>
		</html>
	);
}
