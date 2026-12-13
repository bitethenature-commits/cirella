import "server-only";

/**
 * Traduce con DeepL (empresa alemana, servidores en la UE). Con la clave del plan gratis (acaba en «:fx»)
 * usa api-free.deepl.com: 500.000 caracteres al mes sin pagar. Cada texto se traduce una vez y queda
 * guardado (lib/i18n/content.ts), así que la web entera cabe de sobra.
 *
 * Cómo: primero todo al inglés (DeepL dice de paso en qué idioma estaba cada texto) y después, a cada
 * texto, solo los idiomas que le faltan. El formato se protege con HTML: las negritas (**…**) y los saltos
 * de línea viajan como etiquetas, y los enlaces, emails y huecos {así} van marcados para no traducirse.
 */

export type DeeplItem = { id: string; lang: "de" | "en" | "es"; de: string; en: string; es: string };
type Lang = "de" | "en" | "es";

const TARGET: Record<Lang, string> = { de: "DE", en: "EN-GB", es: "ES" };
/** Lo que DeepL admite por llamada (50 textos) y un tope de tamaño holgado (128 KiB). */
const MAX_TEXTS = 50;
const MAX_CHARS = 60_000;

/** Error de DeepL con un mensaje para el panel; `stop`: no tiene sentido seguir (clave mala o cupo del mes agotado). */
export class DeeplError extends Error {
  constructor(message: string, readonly stop = false) {
    super(message);
  }
}

export const deeplKey = () => process.env.DEEPL_API_KEY?.trim() || "";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const KEEP = /\b(?:https?:\/\/|www\.)[^\s<>"]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\{[^{}\s]{1,30}\}/g;

/** Su texto (con **negritas** y saltos de línea) → HTML para DeepL. */
export function toDeeplHtml(src: string): string {
  return esc(src)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(KEEP, (m) => `<span translate="no">${m}</span>`)
    .replace(/\r?\n/g, "<br>");
}

/** Lo que devuelve DeepL → su formato de siempre. */
export function fromDeeplHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?b>/gi, "**")
    .replace(/<span translate="no">([\s\S]*?)<\/span>/gi, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

async function call(texts: string[], target: Lang, context?: string): Promise<{ text: string; detected: string }[]> {
  const key = deeplKey();
  const base = key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
  const res = await fetch(`${base}/v2/translate`, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: texts,
      target_lang: TARGET[target],
      tag_handling: "html",
      // De tú: «du» en alemán y «tú» en español (donde DeepL no lo admite, se ignora).
      formality: "prefer_less",
      ...(context ? { context } : {}),
    }),
    cache: "no-store",
  });
  if (res.status === 403) throw new DeeplError("La clave de DeepL no es válida.", true);
  if (res.status === 456) throw new DeeplError("Se ha acabado lo gratis de DeepL de este mes. Lo que falta se traduce el mes que viene.", true);
  if (res.status === 429) throw new DeeplError("Demasiadas traducciones a la vez: se reintentará.");
  if (!res.ok) throw new DeeplError(`DeepL ha fallado (${res.status}).`);
  const data = (await res.json()) as { translations?: { text: string; detected_source_language?: string }[] };
  const out = data.translations ?? [];
  if (out.length !== texts.length) throw new DeeplError("DeepL no ha devuelto todos los textos.");
  return out.map((t) => ({ text: t.text, detected: (t.detected_source_language ?? "").toLowerCase().slice(0, 2) }));
}

/** Traduce a un idioma en tandas que DeepL admite. */
async function translateAll(texts: string[], target: Lang, context?: string) {
  const out: { text: string; detected: string }[] = [];
  let i = 0;
  while (i < texts.length) {
    const chunk: string[] = [];
    let chars = 0;
    while (i < texts.length && chunk.length < MAX_TEXTS && (chunk.length === 0 || chars + texts[i].length <= MAX_CHARS)) {
      chunk.push(texts[i]);
      chars += texts[i].length;
      i++;
    }
    out.push(...(await call(chunk, target, context)));
  }
  return out;
}

/**
 * Lo mismo que hace Claude en lib/i18n/translate-ai.ts: para cada texto, en qué idioma está y cómo queda en
 * los tres. `context`: texto de alrededor que ayuda a traducir (los subtítulos de un vídeo); no se cobra.
 */
export async function deeplTranslateBatch(texts: { id: string; text: string }[], context?: string): Promise<DeeplItem[]> {
  if (!texts.length) return [];
  const html = texts.map((t) => toDeeplHtml(t.text));
  const english = await translateAll(html, "en", context);
  const items: DeeplItem[] = texts.map((t, i) => {
    const d = english[i].detected;
    const lang: Lang = d === "de" || d === "en" || d === "es" ? d : "es";
    const it: DeeplItem = { id: t.id, lang, de: "", en: "", es: "" };
    it[lang] = t.text;
    if (lang !== "en" || d !== "en") it.en = fromDeeplHtml(english[i].text);
    return it;
  });
  for (const target of ["de", "es"] as const) {
    const need = items.map((it, i) => ({ it, i })).filter(({ it }) => !it[target]);
    if (!need.length) continue;
    const done = await translateAll(need.map(({ i }) => html[i]), target, context);
    need.forEach(({ it }, k) => {
      it[target] = fromDeeplHtml(done[k].text);
    });
  }
  return items;
}
