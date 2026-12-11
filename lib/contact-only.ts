/**
 * Lecturas y sesiones 1:1: en la web son solo escaparate. Se piden escribiendo a la dueña por email (el botón
 * «Escríbeme» abre su correo con el asunto puesto); lo demás (fecha, pago y enlace de Zoom) se habla por email,
 * fuera de la web. Los talleres y los círculos de la luna no: esos sí se dan por la web, con su plaza.
 */
import { channelKindLabel } from "./channel-kind";

type ContactInput = { type: string; title: string; groupSession?: boolean | null; intake?: unknown; deliveryMode?: string | null };

/** Una sesión 1:1 (no un taller ni un círculo) o una lectura que prepara ella. */
export function isContactOnly(p: ContactInput): boolean {
  if (p.type === "SESSION") return !p.groupSession;
  return p.type === "DIGITAL" && channelKindLabel(p) === "Lectura";
}

/** El email al que se escribe: el de su sección Contacto o, sin él, el suyo de avisos. */
export function contactEmailOf(config: { contact?: { email?: string | null } | null }, creator: { contactEmail?: string | null }): string | null {
  const e = (config.contact?.email || creator.contactEmail || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

/** «mailto:» con el nombre de la lectura o la sesión de asunto. */
export function contactMailto(email: string, title: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(title)}`;
}
