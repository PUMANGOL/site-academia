// Contactos públicos da Academia: única fonte para todo o site.
// Telefone e WhatsApp ficam vazios até a Academia confirmar os números reais;
// enquanto estiverem vazios, o site não mostra essas ligações.
export const contacts: { email: string; phone: string; whatsapp: string } = {
	email: "academia@pumangol.co.ao",
	// Formato internacional, como deve ser lido. Ex.: "+244 9XX XXX XXX"
	phone: "",
	// Só dígitos, com indicativo. Ex.: "2449XXXXXXXX"
	whatsapp: "",
};

export const mailtoHref = `mailto:${contacts.email}`;

export const phoneHref = contacts.phone ? `tel:${contacts.phone.replace(/[^+\d]/g, "")}` : "";

export const whatsappHref = contacts.whatsapp ? `https://wa.me/${contacts.whatsapp.replace(/\D/g, "")}` : "";
