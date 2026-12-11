"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCreator } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { cancelBooking, setBookingMeetingUrl } from "@/lib/booking-changes";
import { asksIntake, parseIntakeAnswers, readIntakeConfig } from "@/lib/intake";
import { createManualOrder } from "@/lib/manual-orders";
import { parseMeetingUrl } from "@/lib/meeting-url";
import { refundableCents } from "@/lib/refund-math";
import { refundOrder } from "@/lib/refunds";
import { tenantDb } from "@/lib/tenant";

export type MeetingState = { ok?: string; error?: string } | undefined;

/** Enlace de Zoom de UNA reserva (vacío = el de la sesión), con aviso opcional a la clienta. */
export async function setMeetingUrl(_: MeetingState, form: FormData): Promise<MeetingState> {
  const { creator } = await requireCreator();
  const parsed = parseMeetingUrl(String(form.get("meetingUrl") ?? ""));
  if (!parsed.ok) return { error: parsed.error };
  const r = await setBookingMeetingUrl({ creatorId: creator.id, bookingId: String(form.get("id") ?? ""), url: parsed.url, notify: form.get("notify") === "on" });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/panel/solicitudes/reserva/${String(form.get("id"))}`);
  return { ok: r.notified ? "Enlace guardado. Le hemos enviado el enlace nuevo por email." : "Enlace guardado." };
}

export type IntakeState = { ok?: string; error?: string } | undefined;

/** La dueña escribe o corrige los datos para la lectura de una clienta (sin email). */
export async function setIntakeByOwner(_: IntakeState, form: FormData): Promise<IntakeState> {
  const { creator } = await requireCreator();
  const db = tenantDb(creator.id);
  const order = await db.order.findFirst({ where: { id: String(form.get("orderId") ?? "") }, include: { product: { select: { intake: true, type: true, deliveryMode: true } } } });
  if (!order) return { error: "Pedido no encontrado" };
  const cfg = readIntakeConfig(order.product.intake);
  // La dueña puede apuntar lo que sepa: nada es obligatorio y los datos de nacimiento siempre se pueden escribir.
  const parsed = parseIntakeAnswers({ birth: "optional", questions: cfg.questions.map((q) => ({ ...q, required: false })) }, Object.fromEntries(form));
  if (!parsed.ok) return { error: parsed.error };
  await db.order.updateMany({
    where: { id: order.id },
    data: { intake: parsed.value ? (parsed.value as unknown as Prisma.InputJsonObject) : Prisma.DbNull, intakeUpdatedAt: new Date() },
  });
  revalidatePath("/panel/clientes");
  revalidatePath(`/panel/ventas/${order.id}`);
  for (const b of await db.booking.findMany({ where: { orderId: order.id }, select: { id: true } })) revalidatePath(`/panel/solicitudes/reserva/${b.id}`);
  return { ok: "Datos guardados" };
}

/** «Borrar datos»: la clienta pide que se borren (RGPD) o ya no hacen falta. */
export async function clearIntake(form: FormData) {
  const { creator } = await requireCreator();
  const db = tenantDb(creator.id);
  const id = String(form.get("orderId") ?? "");
  await db.order.updateMany({ where: { id }, data: { intake: Prisma.DbNull, intakeUpdatedAt: null } });
  revalidatePath(`/panel/ventas/${id}`);
  const back = String(form.get("back") ?? "");
  if (back.startsWith("/panel/")) revalidatePath(back);
}

export type GiveState = { error?: string } | undefined;

const giveSchema = z.object({
  requestId: z.string().min(8).max(64),
  productId: z.string().min(1),
  name: z.string().trim().min(2, "Escribe su nombre").max(80),
  email: z.string().trim().toLowerCase().email("Revisa el email"),
  payment: z.enum(["gift", "paid_elsewhere"]),
  paidNote: z.string().trim().max(120).optional(),
  clientTimezone: z.string().max(64).optional(),
  intakeMode: z.enum(["ask", "write"]).optional(),
  message: z.string().trim().max(1000, "El mensaje es demasiado largo").optional(),
});

/** «Dar una plaza» en un taller o un círculo (lib/manual-orders.ts). */
export async function giveManually(_: GiveState, form: FormData): Promise<GiveState> {
  const { user, creator } = await requireCreator();
  const parsed = giveSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos" };
  const d = parsed.data;
  const product = await tenantDb(creator.id).product.findFirst({ where: { id: d.productId }, select: { intake: true, type: true, deliveryMode: true } });
  if (!product) return { error: "Elige qué le das" };
  let intake = null;
  if (d.intakeMode === "write") {
    const cfg = readIntakeConfig(product.intake);
    if (asksIntake(product.type, product.deliveryMode, cfg)) {
      // Lo que no sepa la dueña, se lo pedimos a la clienta: aquí nada es obligatorio.
      const loose = { birth: cfg.birth === "off" ? ("off" as const) : ("optional" as const), questions: cfg.questions.map((q) => ({ ...q, required: false })) };
      const r = parseIntakeAnswers(loose, Object.fromEntries(form));
      if (!r.ok) return { error: r.error };
      intake = r.value;
    }
  }
  const r = await createManualOrder({
    creatorId: creator.id,
    grantedByUserId: user.id,
    productId: d.productId,
    name: d.name,
    email: d.email,
    payment: d.payment,
    paidNote: d.paidNote,
    clientTimezone: d.clientTimezone,
    intake,
    message: d.message,
    requestId: d.requestId,
  });
  if (!r.ok) return { error: r.error };
  revalidatePath("/panel/clientes");
  if (r.bookingId) redirect(`/panel/solicitudes/reserva/${r.bookingId}?ok=dada`);
  redirect(`/panel/ventas/${r.orderId}?ok=dada`);
}

export type ChangeState = { error?: string } | undefined;

const changeSchema = z.object({
  id: z.string().min(1),
  intent: z.enum(["cancel_refund", "cancel_only"]),
  note: z.string().trim().max(500, "El mensaje es demasiado largo (máx. 500 caracteres)").optional(),
  reason: z.string().trim().max(500, "El motivo es demasiado largo (máx. 500 caracteres)").optional(),
});

/**
 * «Cancelar» una plaza (/panel/solicitudes/reserva/[id]):
 *   · cancel_refund: cancela y devuelve todo lo que queda del pago;
 *   · cancel_only: cancela sin devolver, con un motivo que verá la clienta.
 */
export async function changeBooking(_: ChangeState, form: FormData): Promise<ChangeState> {
  const { user, creator } = await requireCreator();
  const parsed = changeSchema.safeParse({
    id: form.get("id"),
    intent: form.get("intent"),
    note: form.get("note") ?? undefined,
    reason: form.get("reason") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos" };
  const { id, intent } = parsed.data;
  const note = parsed.data.note || null;
  const db = tenantDb(creator.id);
  const booking = await db.booking.findFirst({ where: { id }, include: { order: { include: { refunds: { select: { status: true, amountCents: true } } } } } });
  if (!booking) return { error: "Reserva no encontrada" };

  let ok: string;
  if (intent === "cancel_refund") {
    const o = booking.order;
    const reserved = o?.refunds.filter((r) => r.status !== "FAILED").reduce((a, r) => a + r.amountCents, 0) ?? 0;
    if (!o || o.status !== "PAID" || !o.paymentRef || refundableCents({ amountCents: o.amountCents, reservedCents: reserved }) <= 0)
      return { error: "Esta plaza no tiene un pago que reembolsar. Usa «Cancelar sin reembolso»." };
    if (booking.status !== "CONFIRMED") return { error: "Esta plaza ya no se puede cancelar" };
    const r = await refundOrder({
      orderId: o.id,
      actor: { kind: "creator", creatorId: creator.id, userId: user.id },
      reason: "SESSION_CANCELLED",
      note,
      revokeAccess: true,
      cancelBooking: true,
    });
    if (!r.ok) return { error: r.error };
    ok = r.status === "SUCCEEDED" ? "reembolsada" : "reembolso_en_curso";
  } else {
    const reason = parsed.data.reason ?? "";
    if (reason.length < 5) return { error: "Explica el motivo: lo verá tu clienta" };
    const r = await cancelBooking({ creatorId: creator.id, bookingId: id, by: "CREATOR", reason, notify: true });
    if (!r.ok) return { error: r.error };
    ok = "cancelada";
  }
  revalidatePath("/panel/clientes");
  revalidatePath("/panel/ventas");
  redirect(`/panel/solicitudes/reserva/${id}?ok=${ok}`);
}

