"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requestClient } from "@/lib/client-ip";
import { enqueueEmail } from "@/lib/email/outbox";
import { esc, p } from "@/lib/email/html";
import { layout } from "@/lib/email/templates";
import { et, inMail } from "@/lib/i18n/email";
import { limitContact } from "@/lib/limits";
import { brandName, sendConfirmation, subscribe } from "@/lib/newsletter";
import { newsletterConsentText } from "@/lib/newsletter-rules";
import { isPersonalMode } from "@/lib/site-mode";

/** sent: el mensaje ha salido (su nombre, para darle las gracias; `newsletter`: le llega el email para confirmar). */
export type ContactState = { error?: string; sent?: { name: string; email: string; newsletter?: boolean } } | undefined;

const schema = z.object({
  username: z.string().min(1).max(60),
  name: z.string().trim().min(2, "Escribe tu nombre").max(80),
  email: z.string().trim().toLowerCase().email("Revisa tu email"),
  message: z.string().trim().min(5, "Escribe tu mensaje").max(3000, "El mensaje es demasiado largo"),
  page: z.string().trim().max(200).optional(),
});

/**
 * «Escríbeme» de sus páginas (el botón que antes abría el correo): el mensaje le llega a la dueña por email, a su
 * email de contacto, y al responder le contesta directamente a quien escribió. También se guarda para verla en su panel
 * (Personas › Mensajes y la ficha de quien ya es clienta). Con la casilla
 * «Quiero recibir también las novedades» (sin marcar de entrada), se apunta a su newsletter: le llega el email para
 * confirmarlo (doble opt-in, como el formulario de la newsletter).
 */
export async function sendContactMessage(_: ContactState, form: FormData): Promise<ContactState> {
  const raw = Object.fromEntries(form);
  // Un campo escondido que solo rellenan los robots: se hace como que salió.
  if (typeof raw.website === "string" && raw.website.trim()) return { sent: { name: "", email: "" } };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const input = parsed.data;
  if (raw.privacy !== "on") return { error: "Marca la casilla de privacidad para enviar tu mensaje." };
  const creator = await prisma.creator.findUnique({
    where: { username: input.username },
    select: { id: true, status: true, published: true, contactEmail: true, displayName: true, pagePublished: true, pageDraft: true, user: { select: { email: true } } },
  });
  if (!creator || creator.status !== "ACTIVE" || !creator.published) return { error: "Ahora mismo no se puede enviar el mensaje. Prueba más tarde." };
  const client = await requestClient();
  const gate = await limitContact(input.email, client.ipHash);
  if (!gate.ok) return { error: gate.message };
  await prisma.contactMessage.create({ data: { creatorId: creator.id, name: input.name, email: input.email, message: input.message, page: input.page || null } });
  const to = creator.contactEmail || creator.user.email;
  await enqueueEmail({
    to,
    creatorId: creator.id,
    template: "CONTACT_OWNER",
    // Al responder, le contesta a ella.
    replyTo: input.email,
    ...(await inMail(to, () => contactOwnerEmail(input))),
  });
  let newsletter = false;
  if (raw.newsletter === "on" && isPersonalMode()) {
    const r = await subscribe(creator.id, {
      email: input.email,
      name: input.name,
      source: "FORM",
      confirmed: false,
      consentText: newsletterConsentText(brandName(creator)),
      consentMeta: { form: "carta", ...(input.page ? { page: input.page } : {}), ipHash: client.ipHash },
    });
    if (r.needsConfirmation) newsletter = await sendConfirmation(r.subscriberId);
  }
  return { sent: { name: input.name, email: input.email, newsletter } };
}

/** El aviso a la dueña: quién escribe, desde qué página y su mensaje tal cual (todo pasa por esc). */
function contactOwnerEmail(o: { name: string; email: string; message: string; page?: string }) {
  const subject = et("Nuevo mensaje de {name}", { name: o.name });
  const body =
    p(`<strong>${esc(o.name)}</strong> · <a href="mailto:${esc(o.email)}" style="color:inherit">${esc(o.email)}</a>`) +
    (o.page ? p(`<span style="color:#ABA6BC;font-size:13px">${esc(et("Desde la página «{page}»", { page: o.page }))}</span>`) : "") +
    p(esc(o.message).replace(/\n/g, "<br>")) +
    p(`<span style="color:#ABA6BC;font-size:13px">${esc(et("Responde a este email y le llegará directamente a {name}.", { name: o.name }))}</span>`);
  return { subject, html: layout({ title: et("Te han escrito desde tu web"), body }) };
}
