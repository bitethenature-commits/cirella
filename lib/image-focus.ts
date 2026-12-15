/**
 * Encuadre de las fotos: qué parte de cada foto se ve cuando no cabe entera en su hueco (las fotos llenan su hueco
 * y lo que sobra se corta). Se guarda una vez por foto (su dirección), como un punto en % (0-100, 50 50 = el centro),
 * y vale en toda la web: la página, la portada, los productos, los cursos, el área… Se pinta con una regla CSS por
 * foto (object-position) que también coge sus tamaños pequeños (-w400, -w800, -w1200). Puro: servidor y navegador.
 */
export type FocusPoint = [number, number];
export type FocusMap = Record<string, FocusPoint>;

/** La clave en los ajustes (PlatformSetting) donde se guardan todos los encuadres. */
export const FOCUS_SETTING = "fotoEncuadre";

const MEDIA = /^\/media\/([a-z0-9]+)\/[a-f0-9]{20}\.webp$/;
const DEMO = /^\/demo\/[\w-]+\.(?:webp|jpg|png)$/;

/** La foto que se puede encuadrar (una subida aquí o de la demo), sin lo que se le añada detrás; si no, null. */
export function focusKeyOf(src: string | null | undefined, creatorId?: string): string | null {
  const s = (src ?? "").trim();
  if (DEMO.test(s)) return s;
  const m = s.match(MEDIA);
  return m && (!creatorId || m[1] === creatorId) ? s : null;
}

const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));

/** El punto bien hecho (enteros de 0 a 100), o null si no es un punto. */
export function cleanPoint(x: unknown, y: unknown): FocusPoint | null {
  return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) ? [clamp(x), clamp(y)] : null;
}

/** Lo guardado, comprobado: solo fotos válidas y puntos válidos (lo demás se ignora). */
export function readFocusMap(v: unknown): FocusMap {
  const out: FocusMap = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, p] of Object.entries(v as Record<string, unknown>)) {
    const key = focusKeyOf(k);
    const pt = Array.isArray(p) ? cleanPoint(p[0], p[1]) : null;
    if (key && pt) out[key] = pt;
  }
  return out;
}

/** Las reglas CSS de todos los encuadres (la foto y sus tamaños: la dirección sin «.webp» delante). */
export function focusCss(map: FocusMap): string {
  return Object.entries(map)
    .map(([key, [x, y]]) => {
      const prefix = MEDIA.test(key) ? key.slice(0, -".webp".length) : key;
      // Las que se enseñan enteras (object-contain: ampliadas, la galería) se quedan en el centro.
      return `img[src^="${prefix}"]:not(.object-contain){object-position:${x}% ${y}% !important}`;
    })
    .join("\n");
}
