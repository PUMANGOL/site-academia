import type { Locale } from "@/app/i18n/messages";
import type { Localized } from "@/db/schema";

export function pickLocale(value: Localized | null | undefined, locale: Locale) {
	if (!value) return "";
	return value[locale] || value.pt || value.en || "";
}

// Datas por extenso. Em português segue-se a grafia usada em Angola, com o mês
// em maiúscula ("15 de Fevereiro de 2027"); o Intl devolve-o em minúscula.
const longDate = (locale: string) =>
	new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "pt-PT", { dateStyle: "long", timeZone: "UTC" });
const monthCase = (text: string, locale: string) =>
	locale === "en" ? text : text.replace(/ de (\p{Ll})/gu, (_, first: string) => ` de ${first.toUpperCase()}`);

export function formatLongDate(value: string | Date, locale: string) {
	return monthCase(longDate(locale).format(new Date(value)), locale);
}

// Data e hora por extenso, num fuso dado ("2 de Dezembro de 2026 às 14:08").
export function formatLongDateTime(value: string | Date, locale: string, timeZone: string) {
	const format = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "pt-PT", {
		dateStyle: "long",
		timeStyle: "short",
		timeZone,
	});
	return monthCase(format.format(new Date(value)), locale);
}

// Intervalo de datas "YYYY-MM-DD" (sem hora): "15 – 16 de Fevereiro de 2027".
export function formatDateRange(start: string, end: string | null | undefined, locale: string) {
	// Interpretadas em UTC para não mudarem de dia com o fuso horário.
	const day = (value: string) => new Date(`${value}T00:00:00Z`);
	const format = longDate(locale);
	const text = end && end !== start ? format.formatRange(day(start), day(end)) : format.format(day(start));
	return monthCase(text, locale);
}

export function formatPrice(amount: string | number, currency = "AOA") {
	const value = typeof amount === "string" ? Number(amount) : amount;
	if (Number.isNaN(value)) return "0 Kz";

	const formatted = new Intl.NumberFormat("pt-PT", {
		minimumFractionDigits: 0,
		maximumFractionDigits: 0,
	}).format(value);

	if (currency === "USD") {
		return `$${value.toFixed(2)}`;
	}

	return `${formatted} Kz`;
}

export type CoursePricing = {
	isFree: boolean;
	// Sem preço publicado: o catálogo 2026 confirma valores com a equipa de formação.
	onRequest: boolean;
	// Preço a cobrar: 0 quando o curso é gratuito ou sob consulta.
	price: number;
	// Preço riscado (compare_at_price), só quando é superior ao preço a cobrar.
	originalPrice: number | null;
};

export function getCoursePricing(course: {
	price: string | number;
	compareAtPrice: string | number | null;
	isFree: boolean;
}): CoursePricing {
	const listed = Number(course.price);
	const isFree = course.isFree;
	const onRequest = !isFree && !(listed > 0);
	const price = isFree || onRequest ? 0 : listed;
	const compareAt =
		course.compareAtPrice === null ? NaN : Number(course.compareAtPrice);

	return {
		isFree,
		onRequest,
		price,
		originalPrice: !onRequest && compareAt > price ? compareAt : null,
	};
}
