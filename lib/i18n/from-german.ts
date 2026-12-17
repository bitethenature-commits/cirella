import { DESDE_ALEMAN } from "./dict/desde-aleman";

/**
 * Escribir primero en alemán (Mi página en DE, o el alemán de Traducciones): un texto suyo con el alemán corregido a mano
 * se traduce después desde ese alemán al español y al inglés (lib/i18n/dict/desde-aleman.ts). Mientras no, está
 * «pendiente: traducir desde el alemán» y sale como antes. Lo corregido a mano en español o en inglés sigue mandando.
 */
type Row = { source: string; de: string | null; manual: string[] };

const norm = (s: string) => s.replace(/\r\n/g, "\n").trim();

/** Su español o su inglés traducidos desde el alemán que escribió (si ese alemán sigue siendo el mismo). */
export function fromGerman(row: Row, locale: "es" | "en"): string | null {
  if (!row.manual.includes("de") || !row.de) return null;
  const d = DESDE_ALEMAN[norm(row.source)];
  return d && norm(d.de) === norm(row.de) ? d[locale] : null;
}

/** ¿Cambió el alemán y aún no se ha traducido desde él al español y al inglés? */
export function pendingFromGerman(row: Row): boolean {
  if (!row.manual.includes("de") || !row.de?.trim()) return false;
  // Si ya corrigió a mano los otros dos, no hace falta traducir nada.
  if (row.manual.includes("es") && row.manual.includes("en")) return false;
  const d = DESDE_ALEMAN[norm(row.source)];
  return !d || norm(d.de) !== norm(row.de);
}
