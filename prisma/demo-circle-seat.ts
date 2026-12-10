/**
 * Carla (carla@example.com, contraseña demo1234): la clienta de la demo que solo tiene círculos de la luna
 * sueltos, sin ninguna membresía. Para ver cómo los ve una clienta así en su área («Mis membresías» →
 * «Tus círculos de la luna» y «Círculos anteriores»). Cirella le dio las plazas a mano (pedidos de 0 €
 * «manual», como «Dar una plaza en un círculo» del panel):
 *   · el último círculo que ya pasó (para «Círculos anteriores» y lo que se suba de él);
 *   · el próximo círculo (para ver su enlace de Zoom).
 * Idempotente: si Carla ya existe no hace nada.
 *
 *   npx tsx prisma/demo-circle-seat.ts
 */
import { PrismaClient } from "@prisma/client";

export const DEMO_CIRCLE_EMAIL = "carla@example.com";

const prisma = new PrismaClient();

async function main() {
  if (await prisma.user.findUnique({ where: { email: DEMO_CIRCLE_EMAIL }, select: { id: true } })) {
    console.log("Carla ya existe: no se toca nada.");
    return;
  }
  // La contraseña de la demo (demo1234): la misma que la de Laura.
  const laura = await prisma.user.findUnique({ where: { email: "laura@example.com" }, select: { passwordHash: true } });
  if (!laura?.passwordHash) throw new Error("No está Laura (laura@example.com): siembra la demo primero.");

  const now = new Date();
  const circles = await prisma.product.findMany({
    where: { type: "SESSION", groupSession: true, moonCircle: true, eventStartAt: { not: null } },
    orderBy: { eventStartAt: "asc" },
  });
  const last = circles.filter((c) => c.eventStartAt! <= now).at(-1);
  const next = circles.find((c) => c.eventStartAt! > now);
  const picks = [last, next].filter((c): c is NonNullable<typeof c> => !!c);
  if (!picks.length) throw new Error("No hay círculos de la luna con fecha.");
  const creatorId = picks[0].creatorId;
  const creator = await prisma.creator.findUniqueOrThrow({ where: { id: creatorId }, select: { userId: true, timezone: true } });

  const joinedAt = new Date(now.getTime() - 20 * 86_400_000);
  const user = await prisma.user.create({
    data: { email: DEMO_CIRCLE_EMAIL, name: "Carla Ruiz", passwordHash: laura.passwordHash, emailVerifiedAt: joinedAt, createdAt: joinedAt },
  });
  const customer = await prisma.customer.create({
    data: { creatorId, userId: user.id, email: user.email, name: user.name, totalSpentCents: 0, ordersCount: 0, firstPurchaseAt: joinedAt, lastPurchaseAt: joinedAt, createdAt: joinedAt },
  });

  for (const c of picks) {
    const at = new Date(Math.min(now.getTime(), c.eventStartAt!.getTime()) - 5 * 86_400_000);
    const order = await prisma.order.create({
      data: {
        creatorId, customerId: customer.id, productId: c.id, productTitle: c.title, productType: c.type,
        buyerEmail: user.email, buyerName: user.name, status: "PAID", amountCents: 0, commissionBps: 0, platformFeeCents: 0, netCents: 0,
        paymentProvider: "manual", createdAt: at, paidAt: at, chargedAt: at,
        metadata: { grantedByUserId: creator.userId, accessGrantedAt: at.toISOString() },
      },
    });
    await prisma.access.create({ data: { creatorId, userId: user.id, productId: c.id, orderId: order.id, createdAt: at } });
    await prisma.booking.create({
      data: {
        creatorId, productId: c.id, customerId: customer.id, userId: user.id, orderId: order.id, status: "CONFIRMED", groupSeat: true,
        startAt: c.eventStartAt, endAt: new Date(c.eventStartAt!.getTime() + (c.durationMin ?? 60) * 60000),
        meetingUrl: c.meetingUrl, customerTimezone: creator.timezone, createdAt: at,
      },
    });
    await prisma.customer.update({ where: { id: customer.id }, data: { ordersCount: { increment: 1 } } });
    console.log("Plaza:", c.title, c.eventStartAt!.toISOString().slice(0, 16));
  }
  console.log("Carla lista:", DEMO_CIRCLE_EMAIL);
}

main().finally(() => prisma.$disconnect());
