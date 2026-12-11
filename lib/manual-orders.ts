import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { isGroupSession, lockProductSeats, seatsTaken } from "./booking";
import type { IntakeAnswers } from "./intake";
import { fulfillOrder, type SessionOrderMeta } from "./orders";
import { tenantDb } from "./tenant";
import { canonicalTimezone } from "./timezones";

/**
 * «Dar una plaza» (/panel/solicitudes/dar/sesion): la dueña regala una plaza de un taller o de un círculo de la
 * luna, o la apunta porque se la pagaron fuera (Bizum, transferencia). La fecha es la del taller.
 *
 * Crea un pedido de 0 € («manual») y lo entrega por el mismo camino que una compra (fulfillOrder):
 * clienta, acceso, su plaza, emails y su área, sin código aparte. Repetir el envío del formulario no duplica
 * nada (requestId). Las sesiones 1:1 y las lecturas no se dan aquí: van por email, fuera de la web.
 */
export type ManualOrderInput = {
  creatorId: string;
  grantedByUserId: string;
  productId: string;
  name: string;
  email: string;
  payment: "gift" | "paid_elsewhere";
  paidNote?: string | null;
  clientTimezone?: string | null;
  intake?: IntakeAnswers | null;
  message?: string | null;
  requestId: string;
  allowOverCapacity?: boolean;
};

export type ManualOrderResult =
  | { ok: true; orderId: string; bookingId: string | null }
  | { ok: false; error: string };

export async function createManualOrder(i: ManualOrderInput): Promise<ManualOrderResult> {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(i.requestId)) return { ok: false, error: "Vuelve a cargar la página e inténtalo de nuevo" };
  const email = i.email.trim().toLowerCase();
  const db = tenantDb(i.creatorId);
  const product = await db.product.findFirst({ where: { id: i.productId, status: { not: "ARCHIVED" } }, include: { creator: { select: { timezone: true } } } });
  if (!product || !isGroupSession(product)) return { ok: false, error: "Elige un taller o un círculo" };

  const meta: SessionOrderMeta & Record<string, unknown> = {
    grantedByUserId: i.grantedByUserId,
    manual: i.payment,
    ...(i.payment === "paid_elsewhere" && i.paidNote?.trim() ? { paidNote: i.paidNote.trim().slice(0, 120) } : {}),
    ...(i.message?.trim() ? { message: i.message.trim().slice(0, 1000) } : {}),
    requestId: i.requestId,
    ...(canonicalTimezone(i.clientTimezone) ? { buyerTz: canonicalTimezone(i.clientTimezone)! } : {}),
  };

  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`manual:${i.creatorId}:${i.requestId}`}, 0))`;
    const existing = await tx.order.findFirst({
      where: { creatorId: i.creatorId, paymentProvider: "manual", metadata: { path: ["requestId"], equals: i.requestId } },
      select: { id: true },
    });
    if (existing) return { orderId: existing.id, fresh: false };
    if (!product.eventStartAt) return { error: "Pon primero la fecha del taller" };
    await lockProductSeats(tx, product.id);
    if (!i.allowOverCapacity && product.capacity != null && (await seatsTaken(tx, product.id)) >= product.capacity) return { error: "No quedan plazas en este taller" };
    const order = await tx.order.create({
      data: {
        creatorId: i.creatorId,
        productId: product.id,
        productTitle: product.title,
        productType: product.type,
        buyerEmail: email,
        buyerName: i.name.trim() || null,
        amountCents: 0,
        currency: product.currency,
        commissionBps: 0,
        platformFeeCents: 0,
        netCents: 0,
        paymentProvider: "manual",
        metadata: meta as Prisma.InputJsonObject,
        intake: i.intake ? (i.intake as unknown as Prisma.InputJsonObject) : undefined,
        intakeUpdatedAt: i.intake ? new Date() : null,
        chargedAt: new Date(),
      },
      select: { id: true },
    });
    return { orderId: order.id, fresh: true };
  });
  if ("error" in created) return { ok: false, error: created.error! };
  if (created.fresh) await fulfillOrder(created.orderId, "");
  const booking = await prisma.booking.findFirst({ where: { orderId: created.orderId }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return { ok: true, orderId: created.orderId, bookingId: booking?.id ?? null };
}
