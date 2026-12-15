import { esc, p } from "@/lib/email/html";
import { layout } from "@/lib/email/templates";
import { et } from "@/lib/i18n/email";

/**
 * El aviso a la dueña de un mensaje que le escriben desde la web (la carta de sus páginas o «Escribir a» del área):
 * quién escribe, desde qué página y su mensaje tal cual (todo pasa por esc).
 */
export function contactOwnerEmail(o: { name: string; email: string; message: string; page?: string }) {
  const subject = et("Nuevo mensaje de {name}", { name: o.name });
  const body =
    p(`<strong>${esc(o.name)}</strong> · <a href="mailto:${esc(o.email)}" style="color:inherit">${esc(o.email)}</a>`) +
    (o.page ? p(`<span style="color:#ABA6BC;font-size:13px">${esc(et("Desde la página «{page}»", { page: o.page }))}</span>`) : "") +
    p(esc(o.message).replace(/\n/g, "<br>")) +
    p(`<span style="color:#ABA6BC;font-size:13px">${esc(et("Responde a este email y le llegará directamente a {name}.", { name: o.name }))}</span>`);
  return { subject, html: layout({ title: et("Te han escrito desde tu web"), body }) };
}
