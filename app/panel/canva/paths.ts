import { NEWSLETTER_FORM_DEFAULTS, READINGS_DEFAULTS, RETREAT_DEFAULTS, SECTION_META, type PageConfig, type SectionKey } from "@/lib/page-config";
import { isSiteTextKey, withSiteText } from "@/lib/site-texts";

/**
 * Qué campo de la portada cambia cada `path` del modo Canva (components/creator-page/home-edit.ts):
 *   displayName · tagline · headline · bio · avatarUrl · coverUrl · contact.message · newsletter.button
 *   section:<clave>                      → el título de esa sección
 *   text:<clave>                         → un texto fijo de la web (lib/site-texts.ts), para todas las páginas
 *   about.eyebrow|title|text|linkLabel|url|image
 *   retreat.eyebrow|title|text|button|url|image
 *   readings.session|reading.eyebrow|title|text · readings.circlesTitle
 *   link:<id>:label|url · bubble:<id>:label|url|image · system:<id>:title|url · faq:<id>:q|a
 *   testimonial:<id>:quote|author|role
 * Devuelve la configuración nueva (sin tocar la de entrada).
 */
export function setPath(cfg: PageConfig, path: string, value: string | null): PageConfig {
  const v = value ?? "";
  switch (path) {
    case "displayName":
    case "tagline":
    case "headline":
    case "bio":
      return { ...cfg, [path]: v };
    case "avatarUrl":
    case "coverUrl":
      return { ...cfg, [path]: value || null };
    case "contact.message":
      return { ...cfg, contact: { ...cfg.contact, message: v } };
    case "newsletter.button":
      return { ...cfg, newsletter: { ...NEWSLETTER_FORM_DEFAULTS, footer: false, ...cfg.newsletter, button: v.slice(0, 30) || NEWSLETTER_FORM_DEFAULTS.button } };
  }
  if (path.startsWith("text:")) {
    const key = path.slice("text:".length);
    return isSiteTextKey(key) ? { ...cfg, texts: withSiteText(cfg.texts, key, v) } : cfg;
  }
  if (path.startsWith("section:")) {
    const key = path.slice("section:".length) as SectionKey;
    // Vacío o igual al de siempre: sin título propio.
    const title = v && v !== SECTION_META[key]?.defaultTitle ? v : undefined;
    return { ...cfg, sections: cfg.sections.map((s) => (s.key === key ? { ...s, title } : s)) };
  }
  if (path.startsWith("about.")) {
    const field = path.slice("about.".length);
    const base = cfg.about ?? { eyebrow: "Sobre mí", title: "", text: "", url: "", image: null, linkLabel: "" };
    return { ...cfg, about: { ...base, [field]: field === "image" ? value || null : v } };
  }
  if (path.startsWith("retreat.")) {
    const field = path.slice("retreat.".length);
    const base = cfg.retreat ?? { ...RETREAT_DEFAULTS };
    return { ...cfg, retreat: { ...base, [field]: field === "image" ? value || null : v } };
  }
  if (path === "readings.circlesTitle") {
    const base = cfg.readings ?? READINGS_DEFAULTS_CONFIG();
    return { ...cfg, readings: { ...base, circlesTitle: v } };
  }
  if (path.startsWith("readings.")) {
    const [, kind, field] = path.split(".") as [string, "session" | "reading", "eyebrow" | "title" | "text"];
    const base = cfg.readings ?? READINGS_DEFAULTS_CONFIG();
    return { ...cfg, readings: { ...base, [kind]: { ...base[kind], [field]: v } } };
  }
  const [kind, id, field] = path.split(":");
  switch (kind) {
    case "link":
      return { ...cfg, links: cfg.links.map((l) => (l.id === id ? { ...l, [field]: v } : l)) };
    case "bubble":
      return { ...cfg, bubbles: (cfg.bubbles ?? []).map((b) => (b.id === id ? { ...b, [field]: field === "image" ? value || null : v } : b)) };
    case "system":
      return { ...cfg, systems: (cfg.systems ?? []).map((s) => (s.id === id ? { ...s, [field]: v } : s)) };
    case "faq":
      return { ...cfg, faqs: cfg.faqs.map((f) => (f.id === id ? { ...f, [field]: v } : f)) };
    case "testimonial": {
      // Sin nombre no se puede quedar (lo pide la web): se deja el que tenía.
      if (field === "author" && !v.trim()) return cfg;
      const text = v.slice(0, field === "quote" ? 500 : 80);
      return { ...cfg, testimonials: cfg.testimonials.map((t) => (t.id === id ? { ...t, [field]: field === "role" ? text || undefined : text } : t)) };
    }
  }
  return cfg;
}

/** La tarjeta «Lecturas, sesiones y círculos» con sus textos de siempre (si aún no existía). */
function READINGS_DEFAULTS_CONFIG(): NonNullable<PageConfig["readings"]> {
  const card = (d: { eyebrow: string; title: string; text: string }) => ({ eyebrow: d.eyebrow, title: d.title, text: d.text, steps: [] as string[] });
  return { reading: card(READINGS_DEFAULTS.reading), session: card(READINGS_DEFAULTS.session), circlesTitle: READINGS_DEFAULTS.circlesTitle };
}

/**
 * El texto en español que hay en un `path` (lo que se ve en la portada en español, con los textos de siempre donde
 * ella no escribió nada). En Mi página en alemán o en inglés, lo que se escribe encima es la traducción de este texto
 * (home-canva.tsx → saveCanvaTranslation). `es`: la portada ya en español (localizeConfig(cfg, "es")).
 * null = ahí no hay texto (aún no lo ha escrito en español).
 */
export function sourceAt(es: PageConfig, path: string): string | null {
  const s = (v: string | null | undefined) => (v && v.trim() ? v : null);
  switch (path) {
    case "displayName":
    case "tagline":
    case "headline":
    case "bio":
      return s(es[path]);
    case "contact.message":
      return s(es.contact?.message);
    case "newsletter.button":
      return s(es.newsletter?.button) ?? NEWSLETTER_FORM_DEFAULTS.button;
  }
  if (path.startsWith("text:")) {
    const key = path.slice("text:".length);
    return isSiteTextKey(key) ? s(es.texts?.[key]) : null;
  }
  if (path.startsWith("section:")) {
    const key = path.slice("section:".length) as SectionKey;
    return s(es.sections.find((x) => x.key === key)?.title) ?? s(SECTION_META[key]?.defaultTitle);
  }
  if (path.startsWith("about.")) return s((es.about as Record<string, string | null> | null | undefined)?.[path.slice("about.".length)]);
  if (path.startsWith("retreat.")) return s(((es.retreat ?? RETREAT_DEFAULTS) as Record<string, string | null>)[path.slice("retreat.".length)]);
  if (path === "readings.circlesTitle") return s(es.readings?.circlesTitle) ?? READINGS_DEFAULTS.circlesTitle;
  if (path.startsWith("readings.")) {
    const [, kind, field] = path.split(".") as [string, "session" | "reading", "eyebrow" | "title" | "text"];
    return s(es.readings?.[kind]?.[field]) ?? s(READINGS_DEFAULTS[kind]?.[field]);
  }
  const [kind, id, field] = path.split(":");
  const pick = (o: object | undefined) => s((o as Record<string, string | undefined> | undefined)?.[field]);
  switch (kind) {
    case "link":
      return pick(es.links.find((l) => l.id === id));
    case "bubble":
      return pick((es.bubbles ?? []).find((b) => b.id === id));
    case "system":
      return pick((es.systems ?? []).find((x) => x.id === id));
    case "faq":
      return pick(es.faqs.find((f) => f.id === id));
    case "testimonial":
      return pick(es.testimonials.find((t) => t.id === id));
  }
  return null;
}

/** ¿El texto de ese `path` es uno de los de siempre (no escrito por ella)? Su traducción va aparte (localizeConfig → override). */
export function isDefaultAt(cfg: PageConfig, path: string): boolean {
  if (path.startsWith("text:")) {
    const key = path.slice("text:".length);
    return isSiteTextKey(key) && !(cfg.texts?.[key] ?? "").trim();
  }
  if (path.startsWith("section:")) {
    const key = path.slice("section:".length) as SectionKey;
    const own = cfg.sections.find((x) => x.key === key)?.title?.trim();
    return !own || own === SECTION_META[key]?.defaultTitle;
  }
  return false;
}
