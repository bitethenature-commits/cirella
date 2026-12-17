import "server-only";
import { ownLegalLinesToTranslate } from "./legal-docs";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { visibleMemberPostWhere } from "@/lib/community-rules";
import { readCodePhotos, readCodeRecommendations, visibleCodeWhere } from "@/lib/discount-codes";
import { readPageConfig, withRetreat } from "@/lib/page-config";
import { isPersonalMode } from "@/lib/site-mode";
import { GIFTS_SLUG, giftsContent, readSitePageContent } from "@/lib/site-pages";
import type { Locale } from "./config";
import { tr } from "./dict";
import { getLocale } from "./server";
import { isHumanText, isTextLike, walkTexts } from "./content-walk";
import { configSourceTexts } from "./localize-config";
import { fromGerman } from "./from-german";
import { SITE_TEXTS, type SiteTextKey } from "@/lib/site-texts";
import { SITE_TEXTS_DE, SITE_TEXTS_EN } from "./site-texts-i18n";

/**
 * Sus textos de la web en los tres idiomas (tabla TextTranslation): uno por texto distinto, tal cual lo escribió y
 * en el idioma que sea. Cómo funciona:
 *   · recoger (collectCreatorTexts): todo lo suyo que se ve en la web pública — portada y páginas del Canva,
 *     productos, actualidades, portal, ofertas y códigos;
 *   · apuntar (syncTranslations): lo nuevo se apunta al guardar algo en el panel o al verse en la web. No se traduce
 *     solo: se traduce en el chat con Claude Code (Traducciones › «Copiar lo que falta»), que lo añade al diccionario
 *     de sus textos (lib/i18n/dict/contenido.ts) y lo sube a GitHub;
 *   · enseñar (getContentTranslator): al pintar la web, cada texto se cambia por el de su idioma. Lo que ella
 *     corrigió a mano manda; si cambia el texto original, es otro texto y se traduce de nuevo.
 */

export const LANGS = ["de", "en", "es"] as const;
export type Lang = (typeof LANGS)[number];

export const hashText = (s: string) => createHash("sha256").update(s.trim()).digest("hex");

export type SourceText = { text: string; place: string };

/** Todos sus textos de la web pública, con dónde salen (para la lista del panel). */
export async function collectCreatorTexts(creatorId: string): Promise<SourceText[]> {
  const creator = await prisma.creator.findUnique({ where: { id: creatorId }, select: { displayName: true, seoTitle: true, seoDescription: true, pageDraft: true, pagePublished: true, legalTerms: true, legalRefunds: true, legalPrivacy: true, legalWithdrawal: true, legalCookies: true, legalOthers: true } });
  if (!creator) return [];
  const live = { creatorId, status: { not: "DRAFT" } };
  const [pages, products, posts, portal, codes, memberPosts, modules, lessons, parts, decks] = await Promise.all([
    prisma.sitePage.findMany({ where: { creatorId }, orderBy: { sortOrder: "asc" }, select: { slug: true, title: true, draft: true, published: true } }),
    prisma.product.findMany({
      where: { creatorId, status: { not: "DRAFT" } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { title: true, summary: true, description: true, ctaLabel: true, saleLabel: true, externalLabel: true, pageTexts: true, instructions: true },
    }),
    prisma.post.findMany({ where: { creatorId, status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, select: { title: true, excerpt: true, body: true, ctaLabel: true } }),
    prisma.portalItem.findMany({ where: { creatorId, status: "PUBLISHED" }, orderBy: { sortOrder: "asc" }, select: { title: true, summary: true, body: true, linkLabel: true } }),
    prisma.discountCode.findMany({ where: { creatorId, ...visibleCodeWhere() }, select: { brand: true, description: true, images: true, recommendations: true } }),
    // La comunidad entera (el título sale también en «Actualidades» de la portada).
    prisma.membershipPost.findMany({
      where: { creatorId, product: { type: "MEMBERSHIP", status: "PUBLISHED" }, ...visibleMemberPostWhere(new Date()) },
      orderBy: { publishedAt: "desc" },
      take: 60,
      select: { title: true, summary: true, body: true, joinLabel: true },
    }),
    // Los cursos (área de alumna): también los archivados, que las que los compraron siguen viendo.
    prisma.courseModule.findMany({ where: { creatorId, product: live }, select: { title: true, product: { select: { title: true } } } }),
    prisma.lesson.findMany({ where: { creatorId, published: true, product: live }, select: { title: true, product: { select: { title: true } } } }),
    prisma.lessonPart.findMany({ where: { creatorId, lesson: { published: true, product: live } }, select: { body: true, data: true, lesson: { select: { title: true } } } }),
    prisma.oracleDeck.findMany({ where: { creatorId, status: "PUBLISHED" }, select: { name: true, description: true, cards: { select: { name: true, keyword: true, message: true, question: true, reversedMessage: true } } } }),
  ]);
  const out: SourceText[] = [];
  const add = (place: string, ...texts: (string | null | undefined)[]) => {
    for (const t of texts) if (t && isHumanText(t)) out.push({ text: t.trim(), place });
  };
  // La portada: la publicada y el borrador (así está traducido antes de publicarlo).
  for (const raw of [creator.pagePublished, creator.pageDraft]) {
    if (!raw) continue;
    const cfg = withRetreat(readPageConfig(raw, creator.displayName), isPersonalMode());
    for (const t of configSourceTexts(cfg)) add("Portada", t);
  }
  // Cómo sale en Google y al compartirla.
  add("Portada", creator.seoTitle, creator.seoDescription);
  let gifts = false;
  for (const p of pages) {
    for (const raw of [p.published, p.draft]) {
      if (!raw) continue;
      const content = readSitePageContent(raw, p.title);
      walkTexts(content, (t) => add(`Página · ${content.title}`, t));
    }
    if (p.slug === GIFTS_SLUG && p.published) gifts = true;
  }
  // «Gifts» sin publicar: se ve la de partida.
  if (!gifts) {
    const cfg = creator.pagePublished ? readPageConfig(creator.pagePublished, creator.displayName) : null;
    walkTexts(giftsContent(cfg?.contact.email || null), (t) => add("Gifts", t));
  }
  for (const p of products) {
    add(`Producto · ${p.title}`, p.title, p.summary, p.description, p.ctaLabel, p.saleLabel, p.externalLabel, p.instructions);
    walkTexts(p.pageTexts, (t) => add(`Producto · ${p.title}`, t));
  }
  for (const p of posts) add(`Actualidad · ${p.title}`, p.title, p.excerpt, p.body, p.ctaLabel);
  for (const i of portal) add(`Portal · ${i.title}`, i.title, i.summary, i.body, i.linkLabel);
  for (const c of codes) {
    add(`Código · ${c.brand}`, c.description);
    add(`Código · ${c.brand}`, ...readCodePhotos(c.images).map((p) => p.alt), ...readCodeRecommendations(c.recommendations).map((r) => r.text));
  }
  for (const p of memberPosts) add(`Comunidad · ${p.title}`, p.title, p.summary, p.body, p.joinLabel);
  for (const m of modules) add(`Curso · ${m.product.title}`, m.title);
  for (const l of lessons) add(`Curso · ${l.product.title}`, l.title);
  for (const p of parts) {
    add(`Lección · ${p.lesson.title}`, p.body);
    walkTexts(p.data, (t) => add(`Lección · ${p.lesson.title}`, t));
  }
  for (const d of decks) {
    add(`Baraja · ${d.name}`, d.name, d.description);
    for (const c of d.cards) add(`Baraja · ${d.name}`, c.name, c.keyword, c.message, c.question, c.reversedMessage);
  }
  // Sus textos legales propios, línea a línea: solo las suyas (las de la plantilla ya están en el diccionario).
  for (const doc of [creator.legalTerms, creator.legalRefunds, creator.legalPrivacy, creator.legalWithdrawal, creator.legalCookies, creator.legalOthers]) add("Legal", ...ownLegalLinesToTranslate(doc));
  return out;
}

/** Apunta los textos nuevos (sin traducir aún) y devuelve cuántos había. */
export async function registerTexts(creatorId: string, texts: string[]): Promise<number> {
  const unique = new Map<string, string>();
  for (const t of texts) {
    const s = t.trim();
    if (s && isHumanText(s)) unique.set(hashText(s), s);
  }
  if (!unique.size) return 0;
  const r = await prisma.textTranslation.createMany({
    data: [...unique].map(([hash, source]) => ({ creatorId, hash, source })),
    skipDuplicates: true,
  });
  return r.count;
}

/** Recoge sus textos y apunta los nuevos (para «Copiar lo que falta» en Traducciones). */
export async function syncTranslations(creatorId: string) {
  const texts = await collectCreatorTexts(creatorId);
  return registerTexts(
    creatorId,
    texts.map((t) => t.text),
  );
}

const lastSync = new Map<string, number>();

/**
 * Apuntar lo nuevo en segundo plano, después de responder: al guardar algo en el panel (`saved`, siempre) o al
 * verse en la web un texto sin traducción (como mucho una vez por minuto para cada web).
 */
export function translateSoon(creatorId: string, saved = false) {
  const now = Date.now();
  if (!saved && (lastSync.get(creatorId) ?? 0) > now - 60_000) return;
  lastSync.set(creatorId, now);
  try {
    after(() =>
      syncTranslations(creatorId).catch((e) => {
        console.error("[traducciones]", e);
      }),
    );
  } catch {
    // Fuera de una petición (un script): no se programa nada.
  }
}

/** El traductor de sus textos en el idioma de esta visita. */
export async function localTx(creatorId: string) {
  return getContentTranslator(creatorId, await getLocale());
}

type Tx = (s: string) => string;
const txn = (tx: Tx, s: string | null | undefined) => (s ? tx(s) : s);

/** Una publicación de la comunidad en el idioma de la web (título, frase, texto, botón y su nivel). */
export function translateMemberPost<T extends { title: string; summary: string | null; body: string; joinLabel: string | null; product: { title: string } }>(p: T, tx: Tx): T {
  return { ...p, title: tx(p.title), summary: txn(tx, p.summary) ?? null, body: txn(tx, p.body) ?? "", joinLabel: txn(tx, p.joinLabel) ?? null, product: { ...p.product, title: tx(p.product.title) } };
}

type Row = { source: string; lang: string | null; de: string | null; en: string | null; es: string | null; manual: string[] };

/**
 * Un texto suyo en un idioma: lo corregido a mano manda; después, lo traducido desde el alemán que ella escribió
 * (lib/i18n/from-german.ts); en su idioma, tal cual; si no, la traducción.
 */
export function pickTranslation(row: Row, locale: Locale, original: string): string {
  if (row.manual.includes(locale) && row[locale]) return row[locale]!;
  if (locale !== "de") {
    const g = fromGerman(row, locale);
    if (g) return g;
  }
  if (row.lang === locale) return original;
  return row[locale] || original;
}

/**
 * Para pintar la web en un idioma: `tx(texto)` devuelve ese texto suyo en el idioma (o tal cual si aún no está
 * traducido, y entonces se pide su traducción).
 */
export const getContentTranslator = cache(async (creatorId: string, locale: Locale) => {
  const rows = await prisma.textTranslation.findMany({
    where: { creatorId, lang: { not: null } },
    select: { source: true, lang: true, de: true, en: true, es: true, manual: true },
  });
  const map = new Map(rows.map((r) => [r.source, r]));
  // Sin traducción suya todavía: si es uno de los textos de la web que ya están en el diccionario (los que trae la
  // web de serie, como «Sobre mí» o «Escríbeme para reservar»), sale el del diccionario en vez del español.
  const fixed = (t: string, s: string) => {
    const d = locale === "es" ? t : tr(locale, t);
    return d === t ? s : d;
  };
  return (s: string): string => {
    const t = s.trim();
    if (!t) return s;
    const row = map.get(t);
    if (!row) {
      // Una palabra suelta en minúsculas sin nada escrito a mano: tal cual (no se manda a traducir).
      if (!isHumanText(t)) return s;
      translateSoon(creatorId);
      return fixed(t, s);
    }
    const out = pickTranslation(row, locale, s);
    return out === s && row.lang !== locale ? fixed(t, s) : out;
  };
});

/**
 * Lo que ella cambió a mano de un texto en un idioma (`override` de localizeConfig): sirve para los textos de siempre
 * de la web (los que no escribió ella), que no pasan por `tx`.
 */
export const getManualOverrides = cache(async (creatorId: string, locale: Locale) => {
  const map = await overridesFor(creatorId, locale);
  return (s: string): string | null => map.get(s.trim()) ?? null;
});

/** Lo corregido a mano en ese idioma o, en español e inglés, lo traducido desde el alemán que ella corrigió. */
async function overridesFor(creatorId: string, locale: Locale) {
  const rows = await prisma.textTranslation.findMany({
    where: { creatorId, OR: [{ manual: { has: locale } }, ...(locale === "de" ? [] : [{ manual: { has: "de" } }])] },
    select: { source: true, de: true, en: true, es: true, manual: true },
  });
  const map = new Map<string, string>();
  for (const r of rows) {
    const v = r.manual.includes(locale) && r[locale] ? r[locale] : locale === "de" ? null : fromGerman(r, locale);
    if (v) map.set(r.source.trim(), v);
  }
  return map;
}

/**
 * Mi página en alemán o en inglés (app/panel/canva/home-canva.tsx): sus textos de la portada y los de siempre con lo
 * que se ve en ese idioma, para pintarla en el navegador igual que la web pública (localizeConfig) mientras escribe.
 *   · tx: sus textos → su traducción (solo los que cambian);
 *   · override: los textos de siempre que ella corrigió a mano en ese idioma.
 */
export async function canvaTexts(creatorId: string, locale: "de" | "en", cfg: Parameters<typeof configSourceTexts>[0]) {
  const [tx, overrides] = await Promise.all([getContentTranslator(creatorId, locale), overridesFor(creatorId, locale)]);
  const txMap: Record<string, string> = {};
  for (const s of configSourceTexts(cfg, isTextLike)) {
    const k = s.trim();
    const v = tx(k);
    if (v !== k) txMap[k] = v;
  }
  return { txMap, override: Object.fromEntries(overrides) };
}

/**
 * Mi página en alemán o en inglés (las páginas que no son la portada): sus textos en español → en ese idioma, como en la
 * web pública (lo corregido a mano, lo traducido desde el alemán o el diccionario), y los textos de siempre de la web
 * (lib/site-texts.ts) con lo que ella haya corregido. `sources`: lo que hay en la página (walkTexts lo recoge).
 */
export async function canvaTextMap(creatorId: string, locale: "de" | "en", sources: Iterable<string>): Promise<Record<string, string>> {
  const [tx, overrides] = await Promise.all([getContentTranslator(creatorId, locale), overridesFor(creatorId, locale)]);
  const fixed = locale === "de" ? SITE_TEXTS_DE : SITE_TEXTS_EN;
  const out: Record<string, string> = {};
  for (const k of Object.keys(SITE_TEXTS) as SiteTextKey[]) {
    const es = SITE_TEXTS[k].trim();
    out[es] = overrides.get(es) ?? fixed[k] ?? es;
  }
  for (const s of sources) {
    const k = s.trim();
    if (!k || k in out) continue;
    const v = tx(k);
    if (v !== k) out[k] = v;
  }
  return out;
}

/** Los textos de una página (o de lo que sea) que se traducen en la web: para canvaTextMap. */
export function textsOf(...values: unknown[]): string[] {
  const out = new Set<string>();
  for (const v of values) walkTexts(v, (s) => out.add(s), undefined, isTextLike);
  return [...out];
}
