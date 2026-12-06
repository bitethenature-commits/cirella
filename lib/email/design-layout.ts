/**
 * Plantilla de la newsletter hecha con el editor visual: su estilo (fondo, tarjeta, colores, tipos de
 * letra, esquinas y ancho), tablas para Outlook, ancho máximo de 600 px por defecto y márgenes de
 * móvil. El pie legal (quién la envía y la baja, newsletterFooterHtml) va tal cual, debajo.
 *
 * Tipos de letra «web» (Playfair, Cormorant, Lora, Montserrat): un <link> de Google Fonts que solo
 * usan Apple Mail, el Mail del iPhone y algunos más; Gmail y Outlook enseñan el de reserva de cada
 * pila. Outlook de escritorio, además, recibe la reserva a la fuerza (si no, pondría Times New Roman).
 *
 * Fondo con geometría (lib/email-patterns.ts): una imagen PNG que se repite detrás de la tarjeta, con el
 * color de fondo de reserva (Outlook de escritorio y los buzones que no cargan imágenes).
 * Puro.
 */
import { DEFAULT_EMAIL_STYLE, EMAIL_FONTS, RADIUS_PX, buttonColors, type EmailDesign, type EmailFontKey, type EmailStyle, type EmailVars } from "../email-blocks";
import { contrastRatio, mixHex, textOn } from "../colors";
import { cornerEmailCss, cornerUrl, patternSize, patternUrl } from "../email-patterns";
import { BLOCK_PAD_X, fontStack, mutedOn, renderDesignParts } from "./blocks-html";
import { esc, INTRO_CLOSE, INTRO_OPEN } from "./html";
import { appUrl } from "../env";

/** Enlace a los tipos de letra «web» que use el diseño (o vacío): de Google Fonts, servidos desde esta web (lib/font-proxy.ts). */
export function webFontsLink(keys: (EmailFontKey | undefined)[], base = appUrl()): string {
  const families = [...new Set(keys.map((k): string | null => (k ? EMAIL_FONTS[k]?.web : null)).filter((f): f is string => !!f))];
  if (!families.length) return "";
  return `<link href="${base.replace(/\/$/, "")}/api/fonts/css?${families.map((f) => `family=${f}`).join("&amp;")}&amp;display=swap" rel="stylesheet">`;
}

/** Tipos de letra que usa un diseño (estilo general y los propios de cada bloque). */
export function designFonts(d: EmailDesign): EmailFontKey[] {
  const s = d.style ?? DEFAULT_EMAIL_STYLE;
  const out: EmailFontKey[] = [s.headingFont, s.bodyFont];
  for (const b of d.blocks) if ((b.t === "title" || b.t === "text" || b.t === "hero") && b.font) out.push(b.font);
  return out;
}

/** Último tipo de la pila (el que Outlook sí tiene). */
const fallbackOf = (k: EmailFontKey) => EMAIL_FONTS[k].stack.split(",").slice(1).join(",") || EMAIL_FONTS[k].stack;

export function designEmailHtml(o: { brand: string; subject: string; preheader?: string | null; design: EmailDesign; baseUrl: string; vars: EmailVars; footer: string }): string {
  const s = o.design.style ?? DEFAULT_EMAIL_STYLE;
  const parts = renderDesignParts(o.design, { baseUrl: o.baseUrl, vars: o.vars });
  const radius = RADIUS_PX[s.radius];
  const bodyFont = fontStack(s.bodyFont, "system");
  const headFont = fontStack(s.headingFont, "georgia");
  // Filas: los bloques «a sangre» (la portada) de lado a lado; los demás, juntos y con su margen.
  const rows: string[] = [];
  let group: string[] = [];
  const flush = (last: boolean) => {
    if (!group.length) return;
    const top = rows.length ? 24 : 32;
    rows.push(
      `<tr><td class="px bf" style="padding:${top}px ${BLOCK_PAD_X}px ${last ? 32 : 8}px;font-family:${bodyFont};font-size:15px;line-height:1.65;color:${s.text}">${group.join("")}</td></tr>`,
    );
    group = [];
  };
  parts.forEach((p, i) => {
    if (p.bleed) {
      flush(false);
      const first = rows.length === 0;
      const last = i === parts.length - 1;
      const corners = `${first ? `${radius}px ${radius}px` : "0 0"} ${last ? `${radius}px ${radius}px` : "0 0"}`;
      rows.push(`<tr><td style="padding:0;border-radius:${corners};overflow:hidden">${p.html}</td></tr>`);
    } else group.push(p.html);
  });
  flush(true);
  if (!rows.length) rows.push(`<tr><td style="padding:32px">&nbsp;</td></tr>`);

  const brandColor = contrastRatio(s.heading, s.bg) >= 3 ? s.heading : textOn(s.bg);
  const muted = mutedOn(s.bg);
  const border = mixHex(s.bg, s.text, 0.08);
  const pre = o.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${esc(o.preheader)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>\n`
    : "";
  const fonts = webFontsLink(designFonts(o.design), o.baseUrl);
  const patUrl = patternUrl(o.baseUrl, s);
  const patSize = patternSize(s.pattern);
  const bgCss = patUrl && patSize ? `background-color:${s.bg};background-image:url('${esc(patUrl)}');background-repeat:repeat;background-size:${patSize.w}px ${patSize.h}px` : `background:${s.bg}`;
  const bgAttr = patUrl ? ` background="${esc(patUrl)}"` : "";
  const corner = cornerUrl(o.baseUrl, { bg: s.content, pattern: s.cornerPattern, patternColor: s.patternColor, patternStrength: s.patternStrength, pos: s.cornerPos });
  const cardBg = corner ? `;${cornerEmailCss(esc(corner), s.cornerPos)}` : "";
  const vmlBg = patUrl ? `<!--[if gte mso 9]><v:background fill="t"><v:fill type="tile" src="${esc(patUrl)}" color="${s.bg}"/></v:background><![endif]-->\n` : "";
  return `<!doctype html><html lang="es" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(o.subject)}</title>
${fonts ? `<!--[if !mso]><!-->${fonts}<!--<![endif]-->\n` : ""}<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>.hf{font-family:${fallbackOf(s.headingFont)}!important}.bf,.bf p,.bf li,.bf td{font-family:${fallbackOf(s.bodyFont)}!important}</style><![endif]-->
<style>:root{color-scheme:light;supported-color-schemes:light}body{margin:0;padding:0;-webkit-text-size-adjust:100%}img{-ms-interpolation-mode:bicubic}a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}@media (max-width:${s.width + 20}px){.px{padding-left:20px!important;padding-right:20px!important}.hero-pad{padding-left:20px!important;padding-right:20px!important}.outer{padding:16px 8px!important}.col{max-width:100%!important}.col-gap{display:none!important}}</style>
</head><body style="margin:0;padding:0;${bgCss};font-family:${bodyFont};color:${s.text}" bgcolor="${s.bg}">
${vmlBg}${pre}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${s.bg}"${bgAttr} style="${bgCss}"><tr><td class="outer" align="center" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="${s.width}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${s.width}px;margin:0 auto">
<tr><td class="hf" style="padding:0 6px 20px;font-family:${headFont};font-size:20px;letter-spacing:.02em;color:${brandColor}">${esc(o.brand)}</td></tr>
<tr><td bgcolor="${s.content}" style="background-color:${s.content}${cardBg};border:1px solid ${border};border-radius:${radius}px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>
</td></tr>
${o.footer ? `<tr><td style="padding:22px 6px 0;font-family:${bodyFont};font-size:12px;line-height:1.6;color:${muted}">${o.footer}</td></tr>` : ""}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

/** Lo que necesita el marco de un email automático (lo monta `layout()` de templates.ts). */
export type ThemedFrame = {
  lang: string;
  brand: string;
  title: string;
  body: string;
  cta?: { label: string; url: string };
  afterCta?: string;
  footer?: string;
  preheader?: string | null;
  /** El pie «Tu área» (un token que se cambia al guardar el email en la bandeja de salida, con estos colores), o null. */
  areaToken: ((muted: string, link: string) => string) | null;
};

/**
 * Los colores fijos de los emails automáticos (la noche dorada: lib/email/html.ts → MAIL y algunos más) y los
 * de la plantilla que los sustituyen. Mismo orden que se ven: fondo, tarjeta, textos, oro, líneas y cajas.
 */
function themeColors(s: EmailStyle): Record<string, string> {
  const strong = contrastRatio(s.heading, s.content) >= 4.5 ? s.heading : s.text;
  const gold = contrastRatio(s.link, s.content) >= 3 ? s.link : contrastRatio(s.accent, s.content) >= 3 ? s.accent : s.text;
  const muted = mutedOn(s.content);
  return {
    "#0A0B1C": s.bg,
    "#12132A": s.content,
    "#E4DAC6": s.text,
    "#F2ECDF": strong,
    "#F4EBD8": strong,
    "#EDD7A6": s.heading,
    "#ABA6BC": muted,
    "#8A8698": muted,
    "#D6BC88": gold,
    "#1A1408": textOn(gold),
    "#2C2D48": mixHex(s.content, s.text, 0.14),
    "#6E5B3A": mixHex(s.content, s.accent, 0.55),
    "#1C1D3A": mixHex(s.content, s.text, 0.05),
  };
}

/** Cambia los colores y las letras fijas por los de la plantilla, sin tocar el texto que escribió la dueña (ya los lleva). */
export function recolorFixed(html: string, s: EmailStyle): string {
  const map = themeColors(s);
  const head = fontStack(s.headingFont, "georgia");
  const body = fontStack(s.bodyFont, "system");
  const swap = (part: string) =>
    part
      .replace(/#[0-9a-f]{6}(?![0-9a-f])/gi, (h) => map[h.toUpperCase()] ?? h)
      .replaceAll(EMAIL_FONTS.cormorant.stack, head)
      .replaceAll(EMAIL_FONTS.manrope.stack, body);
  return html
    .split(INTRO_OPEN)
    .map((chunk, i) => {
      if (i === 0) return swap(chunk);
      const end = chunk.indexOf(INTRO_CLOSE);
      return end < 0 ? chunk : chunk.slice(0, end + INTRO_CLOSE.length) + swap(chunk.slice(end + INTRO_CLOSE.length));
    })
    .join(INTRO_OPEN);
}

/**
 * Un email automático con la plantilla elegida: el mismo marco que la newsletter (su nombre arriba, la tarjeta con
 * su fondo, su geometría, sus esquinas y su ancho), el título y el botón con sus letras y colores, y lo fijo del
 * email (la sesión, el recibo, los pasos…) con sus colores en lugar de los dorados.
 */
export function themedLayoutHtml(o: ThemedFrame, s: EmailStyle, baseUrl = appUrl()): string {
  const radius = RADIUS_PX[s.radius];
  const bodyFont = fontStack(s.bodyFont, "system");
  const headFont = fontStack(s.headingFont, "georgia");
  const brandColor = contrastRatio(s.heading, s.bg) >= 3 ? s.heading : textOn(s.bg);
  const muted = mutedOn(s.bg);
  const border = mixHex(s.bg, s.text, 0.08);
  const link = themeColors(s)["#D6BC88"];
  const btn = buttonColors({}, s);
  const fonts = webFontsLink([s.headingFont, s.bodyFont], baseUrl);
  const patUrl = patternUrl(baseUrl, s);
  const patSize = patternSize(s.pattern);
  const bgCss = patUrl && patSize ? `background-color:${s.bg};background-image:url('${esc(patUrl)}');background-repeat:repeat;background-size:${patSize.w}px ${patSize.h}px` : `background:${s.bg}`;
  const bgAttr = patUrl ? ` background="${esc(patUrl)}"` : "";
  const corner = cornerUrl(baseUrl, { bg: s.content, pattern: s.cornerPattern, patternColor: s.patternColor, patternStrength: s.patternStrength, pos: s.cornerPos });
  const cardBg = corner ? `;${cornerEmailCss(esc(corner), s.cornerPos)}` : "";
  const vmlBg = patUrl ? `<!--[if gte mso 9]><v:background fill="t"><v:fill type="tile" src="${esc(patUrl)}" color="${s.bg}"/></v:background><![endif]-->\n` : "";
  const pre = o.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${esc(o.preheader)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>\n`
    : "";
  const title = o.title ? `<h1 class="hf" style="font-family:${headFont};font-weight:600;font-size:26px;line-height:1.25;margin:0 0 18px;color:${s.heading}">${esc(o.title)}</h1>` : "";
  const cta = o.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px"><tr><td align="center" bgcolor="${btn.bg}" style="border-radius:999px;background:${btn.bg}"><a href="${esc(o.cta.url)}" style="display:inline-block;padding:13px 26px;border-radius:999px;font-family:${bodyFont};font-size:15px;font-weight:600;line-height:1.2;color:${btn.fg};text-decoration:none">${esc(o.cta.label)}</a></td></tr></table>`
    : "";
  const inner = recolorFixed(`${title}<div style="font-size:15px;line-height:1.65;color:${s.text}">${o.body}</div>${cta}${o.afterCta ? `<div style="font-size:15px;line-height:1.65;color:${s.text}">${o.afterCta}</div>` : ""}`, s);
  const footer = o.footer ? recolorFixed(o.footer, s) : "";
  return `<!doctype html><html lang="${o.lang}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
${fonts ? `<!--[if !mso]><!-->${fonts}<!--<![endif]-->\n` : ""}<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>.hf{font-family:${fallbackOf(s.headingFont)}!important}.bf,.bf p,.bf li,.bf td{font-family:${fallbackOf(s.bodyFont)}!important}</style><![endif]-->
<style>:root{color-scheme:light;supported-color-schemes:light}body{margin:0;padding:0;-webkit-text-size-adjust:100%}img{-ms-interpolation-mode:bicubic}a{color:${link}}a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}@media (max-width:${s.width + 20}px){.px{padding-left:20px!important;padding-right:20px!important}.outer{padding:16px 8px!important}.col{max-width:100%!important}.col-gap{display:none!important}}</style>
</head><body style="margin:0;padding:0;${bgCss};font-family:${bodyFont};color:${s.text}" bgcolor="${s.bg}">
${vmlBg}${pre}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${s.bg}"${bgAttr} style="${bgCss}"><tr><td class="outer" align="center" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="${s.width}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${s.width}px;margin:0 auto">
<tr><td class="hf" style="padding:0 6px 20px;font-family:${headFont};font-size:20px;letter-spacing:.02em;color:${brandColor}">${o.brand}</td></tr>
<tr><td bgcolor="${s.content}" style="background-color:${s.content}${cardBg};border:1px solid ${border};border-radius:${radius}px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="px bf" style="padding:32px ${BLOCK_PAD_X}px;font-family:${bodyFont};font-size:15px;line-height:1.65;color:${s.text}">${inner}</td></tr></table>
</td></tr>
${footer ? `<tr><td style="padding:22px 6px 0;font-family:${bodyFont};font-size:12px;line-height:1.6;color:${muted}">${footer}</td></tr>` : ""}
${o.areaToken ? `<tr><td align="center">${o.areaToken(muted, contrastRatio(s.text, s.bg) >= 4.5 ? s.text : textOn(s.bg))}</td></tr>` : ""}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
