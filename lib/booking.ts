import type { Prisma } from "@prisma/client";

/**
 * Talleres y círculos de la luna: una sesión con fecha fija para varias personas (Product.groupSession); cada
 * plaza es una Booking con groupSeat. Las sesiones 1:1 y las lecturas no se reservan en la web: se piden por email
 * (lib/contact-only.ts).
 */

/** Un tramo de tiempo en milisegundos [start, end). */
type Interval = { start: number; end: number };

export const SESSION_DEFAULTS = { durationMin: 60 };

/** ¿Es un taller en directo (sesión para varias personas con fecha fija)? */
export function isGroupSession(p: { type: string; groupSession?: boolean | null }) {
  return p.type === "SESSION" && !!p.groupSession;
}

/**
 * Pago en curso o solicitud que guarda una plaza de un taller: mientras la compradora está en la página
 * de Stripe o PayPal, nadie más puede quedarse con ella. Se suelta solo si el pago falla (FAILED), si la
 * página de pago caduca (checkoutExpiresAt) o si el pedido se abandona. Un pedido recién creado que aún
 * no ha llegado a la pasarela la guarda unos minutos.
 */
export const HOLD_BEFORE_CHECKOUT_MIN = 15;
/** Un pago «pendiente de confirmar» (PROCESSING) guarda la plaza como mucho un día. */
const HOLD_PROCESSING_MS = 24 * 3600_000;

export function holdWhere(now: Date): Prisma.OrderWhereInput {
  return {
    productType: "SESSION",
    OR: [
      // Solicitud pendiente (lib/requests.ts): guarda su plaza hasta que la dueña la confirma o la descarta.
      { status: "REQUESTED" },
      { status: "PENDING", checkoutExpiresAt: { gt: now } },
      { status: "PENDING", checkoutExpiresAt: null, createdAt: { gt: new Date(now.getTime() - HOLD_BEFORE_CHECKOUT_MIN * 60000) } },
      { status: "PROCESSING", createdAt: { gt: new Date(now.getTime() - HOLD_PROCESSING_MS) } },
    ],
  };
}

/** Talleres de la creadora (con fecha y sin archivar) que tocan [from, to): dos no pueden coincidir. */
export async function workshopIntervals(db: Pick<Prisma.TransactionClient, "product">, creatorId: string, from: Date, to: Date, excludeProductId?: string): Promise<Interval[]> {
  const rows = await db.product.findMany({
    where: {
      creatorId,
      type: "SESSION",
      groupSession: true,
      status: { not: "ARCHIVED" },
      eventStartAt: { gte: new Date(from.getTime() - 86400_000), lt: to },
      ...(excludeProductId ? { NOT: { id: excludeProductId } } : {}),
    },
    select: { eventStartAt: true, durationMin: true },
  });
  return rows.map((r) => ({ start: r.eventStartAt!.getTime(), end: r.eventStartAt!.getTime() + (r.durationMin ?? SESSION_DEFAULTS.durationMin) * 60000 }));
}

/**
 * Cerrojo de reservas de una creadora: dura hasta el final de la transacción en curso,
 * así que dos compras o reprogramaciones simultáneas de la misma creadora se comprueban
 * y se escriben una detrás de otra. Las de creadoras distintas no se esperan entre sí.
 * Tomarlo dos veces en la misma transacción no bloquea (es reentrante).
 */
export async function lockCreatorBookings(client: Pick<Prisma.TransactionClient, "$executeRaw">, creatorId: string) {
  // $executeRaw y no $queryRaw: pg_advisory_xact_lock devuelve void, que $queryRaw no sabe leer.
  await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`booking:${creatorId}`}, 0))`;
}

/** Cerrojo de las plazas de un taller (hasta el final de la transacción): las compras se cuentan de una en una. */
export async function lockProductSeats(client: Pick<Prisma.TransactionClient, "$executeRaw">, productId: string) {
  await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`seats:${productId}`}, 0))`;
}

/**
 * Plazas ocupadas de un taller: las confirmadas (y las de un taller ya celebrado) y, con `holds` (por
 * defecto, siempre), las solicitudes pendientes y los pagos en curso de otras compradoras.
 */
export async function seatsTaken(client: Pick<Prisma.TransactionClient, "booking" | "order">, productId: string, opts: { ignoreOrderId?: string; holds?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const [seats, held] = await Promise.all([
    client.booking.count({ where: { productId, groupSeat: true, status: { in: ["CONFIRMED", "COMPLETED"] } } }),
    (opts.holds ?? true)
      ? client.order.count({ where: { productId, ...holdWhere(now), ...(opts.ignoreOrderId ? { NOT: { id: opts.ignoreOrderId } } : {}) } })
      : Promise.resolve(0),
  ]);
  return seats + held;
}

/**
 * ¿El error viene de la regla Booking_no_overlap de la base de datos? Es la última red de
 * seguridad (dos reservas CONFIRMED solapadas de la misma creadora): si salta, la transacción
 * ya está anulada y quien llama decide qué hacer (p. ej. dejar la reserva pendiente de fecha).
 */
export function isBookingOverlapError(e: unknown) {
  return e instanceof Error && /23P01|Booking_no_overlap/.test(e.message);
}
