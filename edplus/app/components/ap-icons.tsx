// Iconografia do site: traço único de 1,7, pontas redondas, sem preenchimento.
// Um ícone por área e por tipo de oferta, mais os de apoio às acções.

export const ICON_PATHS = {
	hsse: '<path d="M12 3l7 3v5c0 4.6-3 8.3-7 10-4-1.7-7-5.4-7-10V6l7-3z"/><path d="M9 12l2.2 2.2L15.2 10"/>',
	lideranca:
		'<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M17.5 14.8c2.1.6 3.5 2.4 3.5 5.2"/>',
	atendimento: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/>',
	gestao: '<path d="M3 20h18"/><path d="M6 20v-6"/><path d="M12 20V9"/><path d="M18 20V4"/>',
	tecnologia: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
	executive:
		'<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M3 12h18"/>',
	technical: '<path d="M4 17a8 8 0 0 1 16 0"/><path d="M2 17h20"/><path d="M10 9V6h4v3"/>',
	tailored:
		'<path d="M4 7h9M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3M11 17h9"/><circle cx="9" cy="17" r="2"/>',
	chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
	phone:
		'<path d="M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
	doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
	check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
	clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
	pin: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
	mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
	search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
	play: '<path d="M8 5.5v13l11-6.5z"/>',
} as const;

export type IconName = keyof typeof ICON_PATHS;

export function Icon({ name, className = "ap-ic" }: { name: IconName; className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.7"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }}
		/>
	);
}

// Seta dos botões e das ligações "ver mais".
export function Arrow() {
	return (
		<svg
			className="ap-ar"
			viewBox="0 0 20 20"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M4 10h12M11 5l5 5-5 5" />
		</svg>
	);
}
