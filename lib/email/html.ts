/**
 * Piezas de HTML de los emails, sin dependencias: las usan templates.ts (que las reexporta) y
 * rich-html.ts, sin importarse entre sí.
 */

/** Escapa texto para HTML. Todo lo que escribe una persona (nombres, mensajes) pasa por aquí. */
export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;

/**
 * Los colores de los emails: la noche dorada de la web (el mismo azul noche, marfil y oro champán). Fondo azul noche, tarjeta un poco más clara con
 * doble línea dorada, letras crema y el oro para títulos, enlaces y el botón.
 */
export const MAIL = {
  bg: "#0a0b1c",
  card: "#12132a",
  text: "#E4DAC6",
  strong: "#F2ECDF",
  muted: "#ABA6BC",
  gold: "#d6bc88",
  head: "#EDD7A6",
  line: "#2C2D48",
  goldLine: "#6E5B3A",
  btnText: "#1A1408",
  box: "#1C1D3A"
} as const;

/**
 * Lo que escribe la dueña con el editor visual en un email automático ya lleva sus colores (los de la plantilla):
 * se marca para que los colores fijos del email (los de la noche dorada) se cambien solo fuera de su texto
 * (lib/email/design-layout.ts → recolorFixed).
 */
export const INTRO_OPEN = "<!--intro-->";
export const INTRO_CLOSE = "<!--/intro-->";
export const markIntro = (html: string) => `${INTRO_OPEN}${html}${INTRO_CLOSE}`;
