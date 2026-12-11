import "server-only";
import { Prisma } from "@prisma/client";
import { addMonthsToKey, lastDayKey, lastDayText } from "./access-end";
import { automationSetting, customEmail } from "./automations";
import { prisma } from "./db";
import { appUrl } from "./env";
import { esc, p } from "./email/html";
import { enqueueEmail } from "./email/outbox";
import { accessEndedEmail, layout } from "./email/templates";
import { inThemedMail } from "./email/mail-theme";
import { et, inMail } from "./i18n/email";
import { revokeOrderAccess } from "./order-links";
import { addDaysToKey, dateKeyInTz, zonedTimeToUtc } from "./tz";

/**
 * Membresías que se pagan por email (la web no cobra): cada una dura un periodo (mes o año). 5 días
 * antes le llega un email para renovarla (lib/access-expiry.ts); el día que vence se bloquea sola.
 * En Comunidad › Miembros la dueña pulsa el tick verde cuando ha pagado (otro periodo más) o la X
 * para bloquearla ya, y elige si le llega un email. El último de los dos se puede deshacer (undoMemberChange):
 * vuelve todo como estaba y no le llega nada.
 */
export const periodMonths = (interval: string | null | undefined) => (interval === "year" ? 12 : 1);

/** Fin de un periodo que empieza hoy (en la zona de la dueña). */
export function firstPeriodEnd(interval: string | null | undefined, timeZone: string, now = new Date()): Date {
  const last = addMonthsToKey(dateKeyInTz(now, timeZone), periodMonths(interval));
  return zonedTimeToUtc(addDaysToKey(last, 1), 0, timeZone);
}

async function memberAccess(creatorId: string, accessId: string) {
  const a = await prisma.access.findFirst({
    where: { id: accessId, creatorId, product: { type: "MEMBERSHIP" } },
    include: { product: { select: { title: true, billingInterval: true } }, user: { select: { email: true, name: true } }, creator: { select: { timezone: true, displayName: true } } },
  });
  if (!a) throw new Error("Miembro no encontrado");
  return a;
}

async function setOrderMeta(orderId: string | null, set: Record<string, string>, remove: string[] = []) {
  if (!orderId) return;
  const o = await prisma.order.findUnique({ where: { id: orderId }, select: { metadata: true } });
  const meta = { ...((o?.metadata ?? {}) as Record<string, unknown>), ...set };
  for (const k of remove) delete meta[k];
  await prisma.order.update({ where: { id: orderId }, data: { metadata: meta as Prisma.InputJsonObject } });
}

/** Lo que el tick y la X cambian del pedido. */
const META_KEYS = ["accessUntil", "renewedAt", "revokedAt"] as const;

/** Cómo estaba antes de un tick o una X (Access.undo). `email`: la clave del email que se mandó, para pararlo si aún no ha salido. */
export type MemberUndo = { action: "renew" | "block"; status: string; expiresAt: string | null; meta: Record<string, string | null>; email: string | null };

export function readMemberUndo(raw: unknown): MemberUndo | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const u = raw as Record<string, unknown>;
  if ((u.action !== "renew" && u.action !== "block") || typeof u.status !== "string") return null;
  const meta: Record<string, string | null> = {};
  const m = u.meta && typeof u.meta === "object" && !Array.isArray(u.meta) ? (u.meta as Record<string, unknown>) : {};
  for (const k of META_KEYS) meta[k] = typeof m[k] === "string" ? (m[k] as string) : null;
  return { action: u.action, status: u.status, expiresAt: typeof u.expiresAt === "string" ? u.expiresAt : null, meta, email: typeof u.email === "string" ? u.email : null };
}

async function snapshot(a: { status: string; expiresAt: Date | null; orderId: string | null }, action: MemberUndo["action"]): Promise<MemberUndo> {
  const o = a.orderId ? await prisma.order.findUnique({ where: { id: a.orderId }, select: { metadata: true } }) : null;
  const m = (o?.metadata ?? {}) as Record<string, unknown>;
  const meta: Record<string, string | null> = {};
  for (const k of META_KEYS) meta[k] = typeof m[k] === "string" ? (m[k] as string) : null;
  return { action, status: a.status, expiresAt: a.expiresAt?.toISOString() ?? null, meta, email: null };
}

/**
 * Tick verde: ha pagado. Un periodo más desde que vencía (o desde hoy si ya estaba vencida o
 * bloqueada) y vuelve a entrar. Con `email`, le llega «Tu membresía está renovada».
 */
export async function renewMembership(creatorId: string, accessId: string, o: { email?: boolean } = {}, now = new Date()) {
  const a = await memberAccess(creatorId, accessId);
  const tz = a.creator.timezone;
  const live = a.status === "ACTIVE" && !!a.expiresAt && a.expiresAt > now;
  const fromKey = live ? lastDayKey(a.expiresAt!, tz) : addDaysToKey(dateKeyInTz(now, tz), -1);
  const until = zonedTimeToUtc(addDaysToKey(addMonthsToKey(fromKey, periodMonths(a.product.billingInterval)), 1), 0, tz);
  const undo = await snapshot(a, "renew");
  const emailKey = `membership-renewed:${a.id}:${until.getTime()}`;
  await prisma.access.update({ where: { id: a.id }, data: { status: "ACTIVE", expiresAt: until, undo: { ...undo, email: o.email === false ? null : emailKey } } });
  await setOrderMeta(a.orderId, { accessUntil: until.toISOString(), renewedAt: now.toISOString() }, ["revokedAt"]);
  const untilText = lastDayText(until, tz, now);
  if (o.email === false) return untilText;
  await enqueueEmail({
    to: a.user.email,
    creatorId,
    userId: a.userId,
    template: "MEMBERSHIP_RENEWED",
    dedupeKey: emailKey,
    ...(await inMail(a.user.email, () => ({
      subject: et("Tu membresía «{title}» está renovada", { title: a.product.title }),
      html: layout({
        brand: a.creator.displayName,
        title: et("Membresía renovada"),
        body: p(
          et("Gracias{name}. Tu membresía <strong>{title}</strong> sigue abierta hasta el <strong>{until}</strong> (incluido).", {
            name: a.user.name ? `, ${esc(a.user.name.split(" ")[0])}` : "",
            title: esc(a.product.title),
            until: esc(untilText),
          }),
        ),
        cta: { label: et("Entrar"), url: `${appUrl()}/area` },
      }),
    }))),
  });
  return untilText;
}

/**
 * X: no ha pagado. Se bloquea ya (con el tick verde vuelve a entrar). Con `email`, le llega «Tu acceso ha terminado»
 * (Automatizaciones: su texto, su asunto y su plantilla).
 */
export async function blockMembership(creatorId: string, accessId: string, o: { email?: boolean } = {}, now = new Date()) {
  const a = await memberAccess(creatorId, accessId);
  const undo = await snapshot(a, "block");
  const emailKey = o.email ? `membership-blocked:${a.id}:${now.getTime()}` : null;
  await prisma.access.update({ where: { id: a.id }, data: { status: "REVOKED", undo: { ...undo, email: emailKey } } });
  await setOrderMeta(a.orderId, { revokedAt: now.toISOString() });
  if (a.orderId) await revokeOrderAccess(a.orderId);
  if (!emailKey) return;
  const s = await automationSetting(creatorId, "ACCESS_ENDED");
  const custom = customEmail(s, { nombre: a.user.name?.trim().split(" ")[0] || null, mi_nombre: a.creator.displayName, producto: a.product.title });
  const mail = await inThemedMail(a.user.email, s.theme, () => accessEndedEmail({ creatorName: a.creator.displayName, productTitle: a.product.title, cta: null, introHtml: custom.introHtml }));
  await enqueueEmail({
    to: a.user.email,
    creatorId,
    userId: a.userId,
    template: "ACCESS_ENDED",
    dedupeKey: emailKey,
    ...(custom.subject ? { ...mail, subject: custom.subject } : mail),
  });
}

/**
 * «Deshacer» en Miembros: vuelve como estaba antes del último tick o X (su estado, su fin y lo del pedido) sin
 * mandar nada. Si el email de ese cambio aún no había salido, ya no sale. Devuelve qué se deshizo y si el email
 * se ha quedado sin salir (null: no había email).
 */
export async function undoMemberChange(creatorId: string, accessId: string): Promise<{ action: MemberUndo["action"]; emailStopped: boolean | null } | null> {
  const a = await memberAccess(creatorId, accessId);
  const u = readMemberUndo(a.undo);
  if (!u) return null;
  await prisma.access.update({ where: { id: a.id }, data: { status: u.status, expiresAt: u.expiresAt ? new Date(u.expiresAt) : null, undo: Prisma.DbNull } });
  const set: Record<string, string> = {};
  const remove: string[] = [];
  for (const [k, v] of Object.entries(u.meta)) {
    if (v === null) remove.push(k);
    else set[k] = v;
  }
  await setOrderMeta(a.orderId, set, remove);
  let emailStopped: boolean | null = null;
  if (u.email) {
    const stop = await prisma.emailMessage.updateMany({ where: { dedupeKey: u.email, status: "QUEUED" }, data: { status: "CANCELED", dedupeKey: null } });
    emailStopped = stop.count > 0;
  }
  return { action: u.action, emailStopped };
}
