import type { Locale } from "./config";
import { exactEntry, tr } from "./dict";

/**
 * Un texto legal de plantilla (lib/legal-templates.ts) en el idioma de la página, línea a línea con el diccionario
 * (lib/i18n/dict/legal-docs.ts). Los datos que cambian (su nombre, las horas, cómo se paga…) se cambian por su hueco
 * antes de buscar la línea y se vuelven a poner después. Una línea que no está en el diccionario sale tal cual.
 */
export function translateLegalDoc(text: string, locale: Locale, vars: Record<string, string> = {}): string {
  if (locale === "es" || !text) return text;
  // Los valores más largos primero: así uno corto no rompe uno largo que lo contiene.
  const list = Object.entries(vars)
    .filter(([, v]) => v.trim())
    .sort((a, b) => b[1].length - a[1].length);
  const filled = Object.fromEntries(list.map(([k, v]) => [k, tr(locale, v)]));
  // Entero solo si está tal cual (el formulario de desistimiento): tr() trocea por párrafos y dejaría a medias los
  // apartados («## ») y las viñetas («• »), que se buscan sin su marca más abajo.
  const whole = exactEntry(locale, text);
  if (whole !== null) return whole;
  return text
    .split("\n")
    .map((line) => {
      const m = line.match(/^(## |• )?([\s\S]*)$/);
      const prefix = m?.[1] ?? "";
      let body = m?.[2] ?? line;
      if (!body.trim()) return line;
      // Primero la línea tal cual (un nombre corto puede ir dentro de otras palabras) y luego con sus huecos.
      const plain = tr(locale, body);
      if (plain !== body) return prefix + plain;
      for (const [k, v] of list) body = body.split(v).join(`{${k}}`);
      const found = tr(locale, body);
      if (found === body) return line;
      let out = found;
      for (const [k, v] of Object.entries(filled)) out = out.split(`{${k}}`).join(v);
      return prefix + out;
    })
    .join("\n");
}

/**
 * Un texto legal que ha cambiado la dueña, en el idioma de la página: cada línea que sigue como en la plantilla, con
 * el diccionario (su traducción revisada); las suyas, con `tx` (la IA, corregible en Traducciones).
 */
export function translateOwnLegalDoc(text: string, locale: Locale, vars: Record<string, string>, tx: (s: string) => string): string {
  if (locale === "es" || !text) return text;
  const whole = exactEntry(locale, text);
  if (whole !== null) return whole;
  return text
    .split("\n")
    .map((line) => {
      if (!line.trim()) return line;
      const known = translateLegalDoc(line, locale, vars);
      if (known !== line) return known;
      const m = line.match(/^(## |• ?)?([\s\S]*)$/);
      return (m?.[1] ?? "") + tx(m?.[2] ?? line);
    })
    .join("\n");
}

/** Las líneas de un texto legal suyo que el diccionario no conoce: las que hay que traducir con la IA. */
export function ownLegalLinesToTranslate(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split("\n")
    .map((line) => line.match(/^(## |• ?)?([\s\S]*)$/)?.[2]?.trim() ?? "")
    .filter((body) => body && translateLegalDoc(body, "de") === body);
}
