"use server";

import { z } from "zod";
import { getBuyerSession } from "@/lib/buyer-access";
import { requestClient } from "@/lib/client-ip";
import { contactOwnerEmail } from "@/lib/contact-email";
import { prisma } from "@/lib/db";
import { enqueueEmail } from "@/lib/email/outbox";
import { inMail } from "@/lib/i18n/email";
import { limitContact } from "@/lib/limits";

export type AreaMessageState = { error?: string; sent?: boolean } | undefined;

const schema = z.object({
  creatorId: z.string().min(1).max(40),
  message: z.string().trim().min(5, "Escribe tu mensaje").max(3000, "El mensaje es demasiado largo"),
  page: z.string().trim().max(200).optional(),
});

/**
 * «Escribir a…» del área (Soporte, un pedido, una sesión): en vez de abrir el programa de correo, el mensaje se
 * escribe aquí y le llega a la dueña por email (al responder, le contesta a la clienta), igual que la carta de sus
 * páginas; también se guarda en su panel (Personas › Mensajes). Nombre y email, los de su cuenta.
 */
export async function sendAreaMessage(_: AreaMessageState, form: FormData): Promise<AreaMessageState> {
  const b = await getBuyerSession();
  if (!b) return { error: "Tu sesión ha caducado. Vuelve a entrar para escribir." };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const input = parsed.data;
  // Solo a quien le ha comprado o la tiene de clienta (o la del pedido de una sesión limitada).
  const allowed = b.creatorId
    ? b.creatorId === input.creatorId
    : b.verified && !!(await prisma.customer.findFirst({ where: { userId: b.user.id, creatorId: input.creatorId }, select: { id: true } }));
  if (!allowed) return { error: "Ahora mismo no se puede enviar el mensaje. Prueba más tarde." };
  const creator = await prisma.creator.findUnique({ where: { id: input.creatorId }, select: { id: true, contactEmail: true, user: { select: { email: true } } } });
  if (!creator) return { error: "Ahora mismo no se puede enviar el mensaje. Prueba más tarde." };
  const email = b.user.email;
  const name = b.user.name?.trim() || email.split("@")[0];
  const client = await requestClient();
  const gate = await limitContact(email, client.ipHash);
  if (!gate.ok) return { error: gate.message };
  await prisma.contactMessage.create({ data: { creatorId: creator.id, name, email, message: input.message, page: input.page || null } });
  const to = creator.contactEmail || creator.user.email;
  await enqueueEmail({
    to,
    creatorId: creator.id,
    template: "CONTACT_OWNER",
    replyTo: email,
    ...(await inMail(to, () => contactOwnerEmail({ name, email, message: input.message, page: input.page }))),
  });
  return { sent: true };
}
