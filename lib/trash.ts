import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";

/**
 * Papelera de Personas (TrashItem). Antes de borrar del todo una persona, una solicitud o venta, una reserva o a
 * alguien de la newsletter (lib/hard-delete.ts, newsletter), se guarda una copia de todas sus filas tal cual estaban.
 * Lo borrado ya no está en ningún sitio (quien tenía acceso lo pierde); desde la Papelera se puede recuperar, con
 * todo lo suyo, o borrar para siempre. Se queda hasta que ella la vacía.
 *
 * No se guardan sus inicios de sesión ni sus enlaces de acceso (Session, OrderLink): al recuperar, entra como siempre.
 */

type Tx = Prisma.TransactionClient;

/** Las tablas que se guardan, en el orden en que se vuelven a crear (primero aquello de lo que cuelgan las demás). */
const TABLES = ["customer", "subscriber", "subscription", "order", "refund", "transaction", "booking", "access", "contactMessage"] as const;
type Table = (typeof TABLES)[number];
const MODEL: Record<Table, Prisma.ModelName> = {
  customer: "Customer",
  subscriber: "Subscriber",
  subscription: "Subscription",
  order: "Order",
  refund: "Refund",
  transaction: "Transaction",
  booking: "Booking",
  access: "Access",
  contactMessage: "ContactMessage",
};

type Row = Record<string, unknown> & { id: string };
export type TrashData = Partial<Record<Table, Row[]>> & {
  /** Clientas a las que se quitó el «sí» a la newsletter al borrar a su suscriptora: se les devuelve. */
  optIn?: { id: string; at: string | null }[];
};
export type TrashKind = "persona" | "newsletter" | "solicitud" | "venta" | "reserva" | "mensaje";

/** Junta copias sin repetir filas. */
export function mergeTrash(...parts: TrashData[]): TrashData {
  const out: TrashData = {};
  for (const t of TABLES) {
    const seen = new Map<string, Row>();
    for (const p of parts) for (const r of p[t] ?? []) seen.set(r.id, r);
    if (seen.size) out[t] = [...seen.values()];
  }
  const optIn = parts.flatMap((p) => p.optIn ?? []);
  if (optIn.length) out.optIn = optIn;
  return out;
}

const rows = (list: unknown[]): Row[] => list as Row[];

/** Unas ventas o solicitudes con lo que cuelga de ellas: devoluciones, cobros, reservas y accesos. */
export async function snapshotOrders(tx: Tx, creatorId: string, orderIds: string[]): Promise<TrashData> {
  if (!orderIds.length) return {};
  const order = rows(await tx.order.findMany({ where: { creatorId, id: { in: orderIds } } }));
  const refund = rows(await tx.refund.findMany({ where: { orderId: { in: orderIds } } }));
  const transaction = rows(await tx.transaction.findMany({ where: { creatorId, OR: [{ orderId: { in: orderIds } }, { refund: { orderId: { in: orderIds } } }] } }));
  const booking = rows(await tx.booking.findMany({ where: { creatorId, orderId: { in: orderIds } } }));
  const access = rows(await tx.access.findMany({ where: { creatorId, orderId: { in: orderIds } } }));
  return { order, refund, transaction, booking, access };
}

/** Unas suscripciones (membresías) con sus cobros y accesos. */
export async function snapshotSubscriptions(tx: Tx, creatorId: string, subIds: string[]): Promise<TrashData> {
  if (!subIds.length) return {};
  const subscription = rows(await tx.subscription.findMany({ where: { creatorId, id: { in: subIds } } }));
  const transaction = rows(await tx.transaction.findMany({ where: { creatorId, subscriptionId: { in: subIds } } }));
  const access = rows(await tx.access.findMany({ where: { creatorId, subscriptionId: { in: subIds } } }));
  return { subscription, transaction, access };
}

/** A JSON (las fechas como texto; los números grandes, también). */
function toJson(data: TrashData): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}

/** Guarda en la papelera (dentro de la misma transacción que borra). */
export async function putInTrash(tx: Tx, creatorId: string, item: { kind: TrashKind; title: string; email?: string | null; detail?: string | null; data: TrashData }) {
  await tx.trashItem.create({
    data: { creatorId, kind: item.kind, title: item.title.slice(0, 200), email: item.email ?? null, detail: item.detail?.slice(0, 300) ?? null, data: toJson(item.data) },
  });
}

/** Una fila guardada, lista para volver a crearla: fechas, JSON vacíos y números grandes como los quiere Prisma. */
function revive(model: Prisma.ModelName, row: Row): Record<string, unknown> {
  const fields = Prisma.dmmf.datamodel.models.find((m) => m.name === model)?.fields ?? [];
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.kind === "object" || !(f.name in row)) continue;
    const v = row[f.name];
    if (v === null) out[f.name] = f.type === "Json" ? Prisma.DbNull : null;
    else if (f.type === "DateTime") out[f.name] = f.isList ? (v as string[]).map((d) => new Date(d)) : new Date(v as string);
    else if (f.type === "BigInt") out[f.name] = BigInt(v as string);
    else out[f.name] = v;
  }
  return out;
}

export class RestoreError extends Error {}

/** Recuperar: vuelve a crear todo lo guardado y lo quita de la papelera. */
export async function restoreFromTrash(creatorId: string, itemId: string) {
  const item = await prisma.trashItem.findFirst({ where: { creatorId, id: itemId } });
  if (!item) throw new RestoreError("Ya no está en la papelera.");
  const data = item.data as TrashData;
  try {
    await prisma.$transaction(
      async (tx) => {
        // Si mientras tanto volvió (se apuntó otra vez), lo suyo se junta con la persona que ya está.
        const remap = new Map<string, string>();
        for (const c of data.customer ?? []) {
          const now = await tx.customer.findFirst({ where: { creatorId, userId: String(c.userId) }, select: { id: true } });
          if (now && now.id !== c.id) remap.set(c.id, now.id);
        }
        const fix = (r: Record<string, unknown>) => (typeof r.customerId === "string" && remap.has(r.customerId) ? { ...r, customerId: remap.get(r.customerId) } : r);
        for (const t of TABLES) {
          let list = (data[t] ?? []).filter((r) => r.creatorId === undefined || r.creatorId === creatorId);
          if (t === "customer") list = list.filter((c) => !remap.has(c.id));
          if (!list.length) continue;
          const revived = list.map((r) => fix(revive(MODEL[t], r)));
          // createMany de cada tabla (skipDuplicates: lo que ya volvió a existir, p. ej. el mismo acceso, se deja).
          const delegate = (tx as unknown as Record<Table, { createMany: (a: { data: unknown[]; skipDuplicates: boolean }) => Promise<unknown> }>)[t];
          await delegate.createMany({ data: revived, skipDuplicates: true });
        }
        for (const o of data.optIn ?? []) {
          await tx.customer.updateMany({ where: { creatorId, id: o.id }, data: { marketingOptIn: true, marketingOptInAt: o.at ? new Date(o.at) : new Date() } });
        }
        const touched = [
          ...[...(data.order ?? []), ...(data.booking ?? []), ...(data.subscription ?? [])].map((r) => (r.customerId as string | null | undefined) ?? null),
          ...(data.customer ?? []).map((c) => c.id),
        ].map((id) => (id ? (remap.get(id) ?? id) : null));
        await recount(tx, touched);
        await tx.trashItem.delete({ where: { id: item.id } });
      },
      { timeout: 30_000 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003")
      throw new RestoreError("No se puede recuperar: algo de lo suyo ya no existe (un producto borrado o la persona, que está en la papelera: recupérala primero).");
    throw e;
  }
  return item;
}

/** Rehace «compras» y «gastado» de cada persona con lo que tiene (como lib/hard-delete.ts). */
async function recount(tx: Tx, customerIds: (string | null)[]) {
  const ids = [...new Set(customerIds.filter((x): x is string => !!x))];
  for (const id of ids) {
    const paid = await tx.order.findMany({ where: { customerId: id, status: "PAID" }, select: { amountCents: true, refundedCents: true, paidAt: true, createdAt: true } });
    const dates = paid.map((o) => (o.paidAt ?? o.createdAt).getTime()).sort((a, b) => a - b);
    await tx.customer.updateMany({
      where: { id },
      data: {
        ordersCount: paid.length,
        totalSpentCents: paid.reduce((a, o) => a + o.amountCents - o.refundedCents, 0),
        firstPurchaseAt: dates.length ? new Date(dates[0]) : null,
        lastPurchaseAt: dates.length ? new Date(dates[dates.length - 1]) : null,
      },
    });
  }
}

/** Borrar para siempre una cosa de la papelera (o, sin `itemId`, vaciarla). */
export async function purgeTrash(creatorId: string, itemId?: string) {
  const r = await prisma.trashItem.deleteMany({ where: { creatorId, ...(itemId ? { id: itemId } : {}) } });
  return r.count;
}
