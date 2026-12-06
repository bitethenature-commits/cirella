import { MOON_KIND_LABEL } from "./moon-circle-sky";
import type { MoonChoice } from "./product-texts";

/**
 * El título de un círculo de la luna: el que la dueña pone una vez para todos (por ejemplo «Círculo de la luna»),
 * un punto y la luna de ese círculo («Luna llena en Cáncer»). Se escribe solo al guardar cada círculo. Puro.
 */
export const CIRCLE_TITLE_PREFIX_DEFAULT = "Círculo de la luna";
export const CIRCLE_TITLE_PREFIX_MAX = 60;

/** «Luna llena en Cáncer», «Eclipse en Aries». */
export function moonTitle(moon: Pick<MoonChoice, "phase" | "sign">): string {
  return `${MOON_KIND_LABEL[moon.phase]} en ${moon.sign}`;
}

/** «Círculo de la luna · Luna llena en Cáncer» (sin luna, solo lo de delante). */
export function circleTitle(prefix: string, moon: Pick<MoonChoice, "phase" | "sign"> | null): string {
  const p = prefix.trim().slice(0, CIRCLE_TITLE_PREFIX_MAX) || CIRCLE_TITLE_PREFIX_DEFAULT;
  return moon ? `${p} · ${moonTitle(moon)}` : p;
}

/** Lo de delante del título guardado en Product.pageTexts (sin guardar, el de siempre). */
export function readTitlePrefix(v: unknown): string {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return typeof o.titlePrefix === "string" && o.titlePrefix.trim() ? o.titlePrefix.trim().slice(0, CIRCLE_TITLE_PREFIX_MAX) : CIRCLE_TITLE_PREFIX_DEFAULT;
}
