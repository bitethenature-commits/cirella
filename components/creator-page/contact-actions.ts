"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requestClient } from "@/lib/client-ip";
import { enqueueEmail } from "@/lib/email/outbox";
import { esc, p } from "@/lib/email/html";
import { layout } from "@/lib/email/templates";
import { et, inMail } from "@/lib/i18n/email";
import { limitContact } from "@/lib/limits";

/** sent: el mensaje ha salido (su nombre, para darle las gracias). */
export type ContactState = { error?: string; sent?: { name: string; email: string } } | undefined;

const schema = z.object({
  username: z.string().min(1).max(60),
  name: z.string().trim().min(2, "Escribe tu nombre").max(80),
  email: z.string().trim().toLowerCase().email("Revisa tu email"),
  message: z.string().trim().min(5, "Escribe tu mensaje").max(3000, "El mensaje es demasiado largo"),
  page: z.string().trim().max(200).optional(),
});

/**
 * «Escríbeme» de sus páginas (el botón que antes abría el correo): el mensaje le llega a la dueña por email, a su
 * email de contacto, y al responder le contesta directamente a quien escribió. No se guarda en el panel.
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
    select: { id: true, status: true, published: true, contactEmail: true, user: { select: { email: true } } },
  });
  if (!creator || creator.status !== "ACTIVE" || !creator.published) return { error: "Ahora mismo no se puede enviar el mensaje. Prueba más tarde." };
  const gate = await limitContact(input.email, (await requestClient()).ipHash);
  if (!gate.ok) return { error: gate.message };
  const to = creator.contactEmail || creator.user.email;
  await enqueueEmail({
    to,
    creatorId: creator.id,
    template: "CONTACT_OWNER",
    // Al responder, le contesta a ella.
    replyTo: input.email,
    ...(await inMail(to, () => contactOwnerEmail(input))),
  });
  return { sent: { name: input.name, email: input.email } };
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
