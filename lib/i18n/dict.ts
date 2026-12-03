import type { Locale } from "./config";
import { AREA } from "./dict/area";
import { AUDIT } from "./dict/audit";
import { AUTH } from "./dict/auth";
import { BASE } from "./dict/base";
import { EXTRA } from "./dict/extra";
import { FORMS } from "./dict/forms";
import { LEGAL } from "./dict/legal";
import { LEGAL_DOCS } from "./dict/legal-docs";
import { PUBLIC } from "./dict/public";
import { SHARED } from "./dict/shared";
import { SITE } from "./dict/site";
import type { DictEntries, DictEntry } from "./dict/types";

/**
 * Los textos fijos escritos en el código, en alemán e inglés. La clave es el texto en español tal cual (así se lee
 * el código igual que antes y lo que falte sale en español). Huecos con llaves: {n}, {host}… Puro y seguro en el
 * navegador. Los textos que ella cambia en el Canva están aparte (lib/i18n/site-texts-i18n.ts).
 *
 * En el navegador va lo de la web y lo compartido (lib/i18n/dict/shared.ts); el panel, los emails y los modelos se
 * añaden cuando se carga su parte (lib/i18n/dict-split.ts). En el servidor está todo (lib/i18n/dict-all.ts), en el
 * orden de siempre.
 */

export type TrVars = Record<string, string | number | null | undefined>;

const DICT: Record<string, DictEntry> = Object.assign({}, LEGAL_DOCS, AUDIT, BASE, PUBLIC, AUTH, LEGAL, AREA, SITE, EXTRA, FORMS, SHARED);
// En el servidor, todo (y con el valor que gana). Next cambia `typeof window` al compilar: el navegador no se lo lleva.
if (typeof window === "undefined") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Object.assign(DICT, (require("./dict-all") as typeof import("./dict-all")).FULL);
}

/**
 * Añade los textos de una parte (el panel, los modelos…) al cargarse su código en el navegador. Lo que ya está no se
 * toca: las claves repetidas ya van en lo compartido con el valor que gana.
 */
export function addEntries(entries: DictEntries) {
  for (const k in entries) if (!(k in DICT)) DICT[k] = entries[k];
}

/**
 * Busca el texto tal cual o, si no, sin los espacios de alrededor (y se los vuelve a poner). Un texto de varios
 * párrafos que no está entero (los de las piezas de los modelos: «significado\n\nnota») se traduce párrafo a párrafo.
 */
function lookup(s: string, locale: "de" | "en"): string {
  const hit = DICT[s]?.[locale];
  if (hit !== undefined) return hit;
  if (s.includes("\n")) {
    const parts = s.split(/(\n+)/);
    if (parts.length > 1) return parts.map((p) => (p.startsWith("\n") ? p : lookup(p, locale))).join("");
  }
  const t = s.trim();
  if (t === s) return s;
  const inner = DICT[t]?.[locale];
  return inner === undefined ? s : s.slice(0, s.indexOf(t)) + inner + s.slice(s.indexOf(t) + t.length);
}

/** La traducción de un texto que está entero en el diccionario (sin trocearlo por párrafos), o null. */
export function exactEntry(locale: "de" | "en", s: string): string | null {
  return DICT[s]?.[locale] ?? null;
}

/** La función `t` de useT/getT: acepta también textos que pueden faltar (los devuelve tal cual). */
export type TFn = <S extends string | null | undefined>(s: S, vars?: TrVars) => S extends string ? string : S;

/** Crea la función `t` de un idioma. */
export const makeT = (locale: Locale): TFn => ((s: string | null | undefined, vars?: TrVars) => (s ? tr(locale, s, vars) : s)) as TFn;

/** Traduce un texto fijo (en español) al idioma y rellena sus huecos. Lo que no está en el diccionario, en español. */
export function tr(locale: Locale, s: string, vars?: TrVars): string {
  let out = locale === "es" ? s : lookup(s, locale);
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v ?? ""));
  return out;
}
