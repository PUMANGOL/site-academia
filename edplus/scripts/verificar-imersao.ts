// Verificação da camada de imersão do site público (blocos, textos e imagens).
//
//   npx tsx scripts/verificar-imersao.ts
//
// Falha (código 1) quando: uma chave de texto usada pelo construtor de páginas
// não existe em PT ou EN; uma imagem por omissão ou do registo não existe em
// public/; um tipo de bloco não tem definição, grupo na paleta ou "case" no
// desenho; um espaço de nomes de app/i18n/imersao é tapado por messages.ts; os
// textos PT e EN não têm as mesmas chaves; uma imagem de programa serve dois
// programas ou repete uma imagem usada noutro papel.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { assistant } from "../app/components/assistant/copy";
import * as imagery from "../app/data/imagery";
import { imersao } from "../app/i18n/imersao";
import { messages } from "../app/i18n/messages";
import { blockDefinitions, editablePages, paletteGroups } from "../lib/page-blocks";

const ROOT = path.resolve(__dirname, "..");
const problems: string[] = [];
const fail = (message: string) => problems.push(message);

function lookup(tree: unknown, key: string) {
	let current = tree;
	for (const part of key.split(".")) {
		if (current && typeof current === "object" && part in (current as object)) {
			current = (current as Record<string, unknown>)[part];
		} else {
			return undefined;
		}
	}
	return current;
}

function isLocalized(value: unknown): value is { pt: unknown; en: unknown } {
	return Boolean(value && typeof value === "object" && !Array.isArray(value) && "pt" in value && "en" in value);
}

const publicFile = (src: string) => path.join(ROOT, "public", src.split("?")[0]);
const isLocalImage = (value: unknown): value is string =>
	typeof value === "string" && /^\/assets\/.+\.(jpe?g|png|webp|avif|svg)$/i.test(value);

// ---------- 1. Chaves de texto e imagens do registo de blocos ----------
for (const def of blockDefinitions) {
	const fields = [...def.fields, ...(def.lists ?? []).flatMap((list) => list.fields)];
	for (const field of fields) {
		if (field.fallbackKey) {
			for (const locale of ["pt", "en"] as const) {
				if (typeof lookup(messages[locale], field.fallbackKey) !== "string") {
					fail(`${def.type}.${field.name}: a chave "${field.fallbackKey}" não existe em ${locale}`);
				}
			}
		}
		if (field.kind === "image" && typeof field.fallback === "string" && field.fallback && !existsSync(publicFile(field.fallback))) {
			fail(`${def.type}.${field.name}: a imagem por omissão ${field.fallback} não existe em public/`);
		}
	}
	for (const list of def.lists ?? []) {
		if (list.defaultItems.length > list.max) fail(`${def.type}.${list.name}: ${list.defaultItems.length} itens padrão acima do máximo ${list.max}`);
		list.defaultItems.forEach((item, index) => checkValues(`${def.type}.${list.name}[${index}]`, item));
	}
}

function checkValues(where: string, data: Record<string, unknown>) {
	for (const [name, value] of Object.entries(data)) {
		if (isLocalized(value)) {
			if (typeof value.pt !== "string" || !value.pt) fail(`${where}.${name}: texto PT vazio (chave em falta em messageText?)`);
			if (typeof value.en !== "string" || !value.en) fail(`${where}.${name}: texto EN vazio (chave em falta em messageText?)`);
		} else if (Array.isArray(value)) {
			value.forEach((item, index) => {
				if (item && typeof item === "object") checkValues(`${where}.${name}[${index}]`, item as Record<string, unknown>);
			});
		} else if (isLocalImage(value) && !existsSync(publicFile(value))) {
			fail(`${where}.${name}: a imagem ${value} não existe em public/`);
		}
	}
}

// ---------- 2. Layouts padrão, paleta e desenho ----------
const types = new Set(blockDefinitions.map((def) => def.type));
const renderer = readFileSync(path.join(ROOT, "app/components/page-blocks/page-blocks.tsx"), "utf8");
for (const def of blockDefinitions) {
	if (!renderer.includes(`case "${def.type}":`)) fail(`o bloco "${def.type}" não tem "case" em page-blocks.tsx`);
	const groups = paletteGroups.filter((group) => group.types.includes(def.type)).length;
	if (groups !== 1) fail(`o bloco "${def.type}" está em ${groups} grupos da paleta (deve estar em 1)`);
}
for (const group of paletteGroups) {
	for (const type of group.types) if (!types.has(type)) fail(`paleta "${group.label}": tipo desconhecido "${type}"`);
}
for (const [slug, page] of Object.entries(editablePages)) {
	const ids = new Set<string>();
	for (const block of page.defaultBlocks) {
		if (!types.has(block.type)) fail(`layout padrão de "${slug}": tipo desconhecido "${block.type}"`);
		if (ids.has(block.id)) fail(`layout padrão de "${slug}": id repetido "${block.id}"`);
		ids.add(block.id);
		checkValues(`layout ${slug}/${block.id}`, block.data as Record<string, unknown>);
	}
	for (const type of page.suggested) if (!types.has(type)) fail(`sugeridos de "${slug}": tipo desconhecido "${type}"`);
}

// ---------- 3. Textos ----------
function keysOf(tree: unknown, prefix = ""): string[] {
	if (!tree || typeof tree !== "object") return [prefix];
	return Object.entries(tree as Record<string, unknown>).flatMap(([key, value]) =>
		keysOf(value, prefix ? `${prefix}.${key}` : key)
	);
}
function sameKeys(label: string, pt: unknown, en: unknown) {
	const a = new Set(keysOf(pt));
	const b = new Set(keysOf(en));
	for (const key of a) if (!b.has(key)) fail(`${label}: "${key}" existe em PT e falta em EN`);
	for (const key of b) if (!a.has(key)) fail(`${label}: "${key}" existe em EN e falta em PT`);
}
sameKeys("app/i18n/imersao", imersao.pt, imersao.en);
sameKeys("assistente (copy.ts)", assistant.pt, assistant.en);
for (const locale of ["pt", "en"] as const) {
	for (const namespace of Object.keys(imersao[locale])) {
		const mine = (imersao[locale] as Record<string, unknown>)[namespace];
		if ((messages[locale] as Record<string, unknown>)[namespace] !== mine) {
			fail(`o espaço de nomes "${namespace}" de app/i18n/imersao é tapado por messages.ts (${locale})`);
		}
	}
}

// ---------- 4. Imagens do registo ----------
type Pic = imagery.Picture;
const isPicture = (value: unknown): value is Pic =>
	Boolean(value && typeof value === "object" && "src" in value && "alt" in value && "kind" in value);
function pictures(value: unknown, where: string, out: [string, Pic][] = []) {
	if (isPicture(value)) out.push([where, value]);
	else if (value && typeof value === "object") {
		for (const [key, child] of Object.entries(value)) pictures(child, `${where}.${key}`, out);
	}
	return out;
}
const all = pictures(
	{ fotos: imagery.fotos, temas: imagery.temas, montra: imagery.montra, passos: imagery.passos, personas: imagery.personas, assistente: imagery.assistente, programas: imagery.programas },
	"imagery"
);
for (const [where, picture] of all) {
	if (!existsSync(publicFile(picture.src))) fail(`${where}: ${picture.src} não existe em public/`);
	if (!picture.alt.pt || !picture.alt.en) fail(`${where}: falta o texto alternativo em PT ou EN`);
}
const programmeSources = Object.entries(imagery.programas).map(([slug, picture]) => [slug, picture.src] as const);
const bySource = new Map<string, string[]>();
for (const [slug, src] of programmeSources) bySource.set(src, [...(bySource.get(src) ?? []), slug]);
for (const [src, slugs] of bySource) if (slugs.length > 1) fail(`a imagem ${src} serve vários programas: ${slugs.join(", ")}`);
const otherRoles = new Map<string, string>();
for (const [where, picture] of all) if (!where.startsWith("imagery.programas")) otherRoles.set(picture.src, where);
for (const [slug, src] of programmeSources) {
	const role = otherRoles.get(src);
	// As imagens das áreas (temas) podem ser a capa de um só programa, desde que não estejam na montra.
	if (role && !role.startsWith("imagery.temas")) fail(`a imagem do programa "${slug}" repete ${role}`);
}
for (const [area, picture] of Object.entries(imagery.montra)) {
	const used = programmeSources.find(([, src]) => src === picture.src);
	if (used) fail(`a imagem da área "${area}" na montra é também a capa do programa "${used[0]}"`);
}

if (problems.length) {
	console.error(`verificar-imersao: ${problems.length} problema(s)\n- ${problems.join("\n- ")}`);
	process.exit(1);
}
console.log(
	`verificar-imersao: tudo certo (${blockDefinitions.length} blocos, ${all.length} imagens no registo, ${programmeSources.length} programas com imagem própria).`
);
