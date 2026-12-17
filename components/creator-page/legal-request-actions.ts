"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requestClient } from "@/lib/client-ip";
import { enqueueEmail } from "@/lib/email/outbox";
import { esc, p } from "@/lib/email/html";
import { layout } from "@/lib/email/templates";
import { et, inMail } from "@/lib/i18n/email";
import { limitContact } from "@/lib/limits";
import { cancelSubscription } from "@/lib/subscriptions";
import { BOT_CHECK_ERROR, failsBotCheck } from "@/lib/bot-check";

/**
 * Los dos botones que pide la ley alemana, en el pie de su web y sin entrar en la cuenta:
 *   · «Desistir del contrato» (función de desistimiento, § 356a BGB / art. 11 bis de la Directiva 2011/83/UE);
 *   · «Cancelar membresía» (botón de cancelación, § 312k BGB).
 * Cada uno: la declaración le llega a la dueña (en Personas › Mensajes y por email) y quien la envía recibe al momento
 * un acuse por email con lo que ha enviado y la fecha y la hora (soporte duradero). La cancelación, además, cancela su
 * membresía al final de lo ya pagado si su email tiene una en esta web. La respuesta es la misma tenga o no membresía:
 * la página no dice qué emails hay.
 */
export type LegalRequestState = { error?: string; sent?: { email: string; at: string } } | undefined;

const base = {
  username: z.string().min(1).max(60),
  name: z.string().trim().min(2, "Escribe tu nombre").max(80),
  email: z.string().trim().toLowerCase().email("Revisa tu email"),
};
const withdrawalSchema = z.object({
  ...base,
  contract: z.string().trim().min(3, "Escribe de qué contrato desistes").max(300, "Es demasiado largo"),
  orderedAt: z.string().trim().max(60).optional(),
  message: z.string().trim().max(2000, "El mensaje es demasiado largo").optional(),
});
const cancelSchema = z.object({
  ...base,
  kind: z.enum(["ordinaria", "extraordinaria"]).catch("ordinaria"),
  reason: z.string().trim().max(2000, "El motivo es demasiado largo").optional(),
  contract: z.string().trim().max(300, "Es demasiado largo").optional(),
});

/** La fecha y la hora de la declaración, iguales en todos los idiomas (y la zona, para que no haya dudas). */
function stamp(at: Date, tz: string) {
  const f = new Intl.DateTimeFormat("de-DE", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return `${f.format(at)} (${tz})`;
}

async function owner(username: string) {
  const c = await prisma.creator.findUnique({
    where: { username },
    select: { id: true, status: true, published: true, timezone: true, displayName: true, contactEmail: true, legalEmail: true, user: { select: { email: true } } },
  });
  return c && c.status === "ACTIVE" && c.published ? c : null;
}

/** Línea a línea, para los emails (todo pasa por esc). */
const rows = (list: [string, string | undefined | null][]) =>
  list
    .filter(([, v]) => v?.trim())
    .map(([k, v]) => p(`<strong>${esc(k)}:</strong> ${esc(v!).replace(/\n/g, "<br>")}`))
    .join("");

/** «Desistir del contrato». */
export async function sendWithdrawal(_: LegalRequestState, form: FormData): Promise<LegalRequestState> {
  const raw = Object.fromEntries(form);
  if (typeof raw.website === "string" && raw.website.trim()) return { sent: { email: "", at: "" } };
  const parsed = withdrawalSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const c = await owner(d.username);
  if (!c) return { error: "Ahora mismo no se puede enviar. Escribe al email del aviso legal." };
  if (await failsBotCheck(form)) return { error: BOT_CHECK_ERROR };
  const gate = await limitContact(d.email, (await requestClient()).ipHash);
  if (!gate.ok) return { error: gate.message };
  const now = new Date();
  const at = stamp(now, c.timezone);
  await prisma.contactMessage.create({
    data: {
      creatorId: c.id,
      name: d.name,
      email: d.email,
      page: "Desistimiento del contrato",
      message: [`Desisto del contrato: ${d.contract}`, d.orderedAt ? `Pedido o pagado el: ${d.orderedAt}` : "", `Enviado el: ${at}`, d.message ?? ""].filter(Boolean).join("\n"),
    },
  });
  const ownerTo = c.contactEmail || c.legalEmail || c.user.email;
  await enqueueEmail({
    to: ownerTo,
    creatorId: c.id,
    template: "WITHDRAWAL_OWNER",
    replyTo: d.email,
    ...(await inMail(ownerTo, () => ({
      subject: et("Desistimiento: {name}", { name: d.name }),
      html: layout({
        title: et("Alguien desiste de un contrato"),
        body:
          p(esc(et("Lo ha enviado con el botón «Desistir del contrato» de tu web. Devuélvele lo que corresponda en un máximo de 14 días, por el mismo medio de pago."))) +
          rows([
            [et("Nombre"), d.name],
            [et("Email"), d.email],
            [et("Contrato"), d.contract],
            [et("Pedido o pagado el"), d.orderedAt],
            [et("Enviado el"), at],
            [et("Mensaje"), d.message],
          ]),
      }),
    }))),
  });
  await enqueueEmail({
    to: d.email,
    creatorId: c.id,
    template: "WITHDRAWAL_RECEIVED",
    ...(await inMail(d.email, () => ({
      subject: et("Hemos recibido tu desistimiento"),
      html: layout({
        title: et("Hemos recibido tu desistimiento"),
        body:
          p(esc(et("Hola, {name}: confirmamos que hemos recibido tu declaración de desistimiento. Esta es una copia de lo que nos enviaste:", { name: d.name }))) +
          rows([
            [et("Contrato"), d.contract],
            [et("Pedido o pagado el"), d.orderedAt],
            [et("Enviado el"), at],
            [et("Mensaje"), d.message],
          ]) +
          p(esc(et("Si te corresponde un reembolso, te lo devolvemos en un máximo de 14 días por el mismo medio de pago que usaste. Si tienes dudas, responde a este email."))),
      }),
    }))),
  });
  return { sent: { email: d.email, at } };
}

/** «Cancelar membresía». */
export async function sendCancellation(_: LegalRequestState, form: FormData): Promise<LegalRequestState> {
  const raw = Object.fromEntries(form);
  if (typeof raw.website === "string" && raw.website.trim()) return { sent: { email: "", at: "" } };
  const parsed = cancelSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.kind === "extraordinaria" && !d.reason) return { error: "Escribe el motivo de la cancelación inmediata." };
  const c = await owner(d.username);
  if (!c) return { error: "Ahora mismo no se puede enviar. Escribe al email del aviso legal." };
  if (await failsBotCheck(form)) return { error: BOT_CHECK_ERROR };
  const gate = await limitContact(d.email, (await requestClient()).ipHash);
  if (!gate.ok) return { error: gate.message };
  const now = new Date();
  const at = stamp(now, c.timezone);
  const kindLabel = d.kind === "extraordinaria" ? "Inmediata, por un motivo importante" : "Al final del periodo ya pagado";

  // Sus membresías vivas en esta web: se cancelan al final de lo pagado (como desde su cuenta). La inmediata la revisa
  // la dueña (el motivo), pero la renovación se para ya.
  const user = await prisma.user.findUnique({ where: { email: d.email }, select: { id: true } });
  const subs = user
    ? await prisma.subscription.findMany({ where: { creatorId: c.id, userId: user.id, status: { in: ["ACTIVE", "PAST_DUE"] } }, select: { id: true, product: { select: { title: true } } } })
    : [];
  for (const s of subs) await cancelSubscription(s.id, user!.id);
  const found = subs.length ? subs.map((s) => s.product.title).join(", ") : null;

  await prisma.contactMessage.create({
    data: {
      creatorId: c.id,
      name: d.name,
      email: d.email,
      page: "Cancelación de membresía",
      message: [
        `Cancelación: ${kindLabel}`,
        d.contract ? `Contrato: ${d.contract}` : "",
        d.reason ? `Motivo: ${d.reason}` : "",
        `Enviada el: ${at}`,
        found ? `Cancelada en la web: ${found}` : "No hay ninguna membresía activa con este email en la web: revísalo a mano.",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  });
  const ownerTo = c.contactEmail || c.legalEmail || c.user.email;
  await enqueueEmail({
    to: ownerTo,
    creatorId: c.id,
    template: "CANCEL_OWNER",
    replyTo: d.email,
    ...(await inMail(ownerTo, () => ({
      subject: et("Cancelación de membresía: {name}", { name: d.name }),
      html: layout({
        title: et("Alguien cancela su membresía"),
        body:
          p(esc(et("La ha enviado con el botón «Cancelar membresía» de tu web."))) +
          rows([
            [et("Nombre"), d.name],
            [et("Email"), d.email],
            [et("Tipo"), et(kindLabel)],
            [et("Contrato"), d.contract],
            [et("Motivo"), d.reason],
            [et("Enviada el"), at],
          ]) +
          p(esc(found ? et("Su membresía ya está cancelada en la web: {list}. No se renueva y mantiene el acceso hasta el final de lo pagado.", { list: found }) : et("No hay ninguna membresía activa con este email en la web: revísalo a mano."))),
      }),
    }))),
  });
  await enqueueEmail({
    to: d.email,
    creatorId: c.id,
    template: "CANCEL_RECEIVED",
    ...(await inMail(d.email, () => ({
      subject: et("Hemos recibido tu cancelación"),
      html: layout({
        title: et("Hemos recibido tu cancelación"),
        body:
          p(esc(et("Hola, {name}: confirmamos que hemos recibido tu cancelación. Esta es una copia de lo que nos enviaste:", { name: d.name }))) +
          rows([
            [et("Tipo"), et(kindLabel)],
            [et("Contrato"), d.contract],
            [et("Motivo"), d.reason],
            [et("Enviada el"), at],
          ]) +
          p(esc(et("La cancelación vale al final del periodo ya pagado: no se te vuelve a cobrar y hasta entonces mantienes tu acceso. Si pediste una cancelación inmediata por un motivo importante, te respondemos por email. Si tienes dudas, responde a este email."))),
      }),
    }))),
  });
  return { sent: { email: d.email, at } };
}
