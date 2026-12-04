import "server-only";

/**
 * Las letras de Google Fonts servidas desde esta web (app/api/fonts): el servidor las pide a Google una vez y las
 * guarda; quien visita la web (o abre un email) nunca conecta con Google, así que Google no recibe su dirección IP
 * (en Alemania, cargarlas directamente desde Google sin consentimiento se ha considerado contrario al RGPD).
 *
 *   · /api/fonts/css?family=Lora:ital,wght@0,400;1,400&display=swap → la hoja de Google con sus direcciones cambiadas
 *     a /api/fonts/file/…
 *   · /api/fonts/file/s/lora/v35/xxxx.woff2 → el archivo de la letra.
 * Solo se aceptan nombres y medidas de letra (nunca otra dirección): no sirve para pedir otra cosa a Google.
 */

const CSS_ORIGIN = "https://fonts.googleapis.com";
const FILE_ORIGIN = "https://fonts.gstatic.com";
/** Con un navegador moderno, Google responde con woff2 (el formato más ligero). */
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
/** Las letras no cambian: se guardan un mes en la caché del servidor. */
const REVALIDATE_SECONDS = 30 * 86400;

/** «Playfair Display:ital,wght@0,400;1,400» (los «+» de la dirección ya llegan como espacios). */
const FAMILY_RE = /^[A-Za-z0-9 ]{2,60}(:[a-z,]{2,20}@[0-9.,;]{1,200})?$/;
/** «s/lora/v35/0QI6MX1D_JOuGQbT0gvTJPa787weuxJBkqg.woff2» */
const FILE_RE = /^s\/[a-z0-9]{1,60}\/v[0-9]{1,4}\/[A-Za-z0-9_-]{1,200}\.(woff2|woff|ttf)$/;

const FILE_TYPE: Record<string, string> = { woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf" };

export function validFamilies(families: string[]): string[] | null {
  if (!families.length || families.length > 8) return null;
  return families.every((f) => FAMILY_RE.test(f)) ? families : null;
}

/** La hoja de estilos de esas letras, con los archivos servidos desde aquí (`base`: «» o el origen de la web, para los emails). */
export async function fontCss(families: string[], base: string): Promise<string | null> {
  const query = families.map((f) => `family=${f.replace(/ /g, "+")}`).join("&");
  const res = await fetch(`${CSS_ORIGIN}/css2?${query}&display=swap`, {
    headers: { "User-Agent": BROWSER_UA },
    next: { revalidate: REVALIDATE_SECONDS },
  });
  if (!res.ok) return null;
  const css = await res.text();
  return css.split(`${FILE_ORIGIN}/`).join(`${base}/api/fonts/file/`);
}

/** Un archivo de letra (null si la ruta no es la de una letra o Google no lo tiene). */
export async function fontFile(path: string): Promise<{ body: ArrayBuffer; type: string } | null> {
  const m = FILE_RE.exec(path);
  if (!m) return null;
  const res = await fetch(`${FILE_ORIGIN}/${path}`, { headers: { "User-Agent": BROWSER_UA }, next: { revalidate: REVALIDATE_SECONDS } });
  if (!res.ok) return null;
  return { body: await res.arrayBuffer(), type: FILE_TYPE[m[1]] };
}
