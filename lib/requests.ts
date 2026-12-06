import "server-only";
import { Prisma } from "@prisma/client";
import { asAccessMode } from "./access-mode";
import { day15ViolationFor, hasBookingClash, isGroupSession, isSlotAvailable, lockCreatorBookings, lockProductSeats, SESSION_DEFAULTS, seatsTaken } from "./booking";
import { requestPurchaseAt } from "./withdrawal";
import type { PersonalWaiverKind } from "./legal";
import { personalWaiverConsent } from "./personal-waiver";
import { prisma } from "./db";
import { appUrl } from "./env";
import { detailsTable } from "./email/booking-templates";
import { esc, p } from "./email/html";
import { enqueueEmail } from "./email/outbox";
import { automationSetting, customEmail } from "./automations";
import { layout } from "./email/templates";
import { intakeLines, type IntakeAnswers } from "./intake";
import { formatPrice } from "./money";
import { effectivePriceCents } from "./offers";
import { firstPeriodEnd } from "./membership-renewal";
import { fulfillOrder, type SessionOrderMeta } from "./orders";
import { canonicalTimezone } from "./timezones";
import { formatSessionDate, labelToMinutes, zonedTimeToUtc } from "./tz";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { et, inMail, recipientLocale, requestLocale, withMailLocale } from "@/lib/i18n/email";
import { withMailTheme } from "@/lib/email/mail-theme";

/**
 * Solicitudes: la web no cobra. En vez de pagar, la clienta rellena un formulario (sus datos, un
 * mensaje y, en una sesión, el día y la hora que quiere) y le llega a la dueña por email y a
 * /panel/clientes (pestaña «Nuevas»). Lo hablan por email y, cuando la dueña confirma, se entrega como un acceso dado
 * a mano: cuenta de la clienta, acceso al curso, reserva, emails y su área (fulfillOrder).
 *
 * Una solicitud es un pedido de 0 € («manual») con status REQUESTED: su hora queda guardada
 * (lib/booking.ts → holdWhere) hasta que la dueña la confirma o la descarta (DECLINED).
 */
export const REQUESTED = "REQUESTED";
export const DECLINED = "DECLINED";

export type RequestMeta = SessionOrderMeta & { request: true; phone?: string; priceCents?: number; declinedAt?: string; confirmedAt?: string };

export class RequestError extends Error {}

/** Producto que se puede solicitar: «con solicitud» (PAID), publicado y de una creadora activa. */
export async function getRequestableProduct(productId: string) {
  const product = await prisma.product.findUnique({ where: { id: productId }, include: { creator: { include: { user: { select: { email: true } } } } } });
  if (!product || product.status !== "PUBLISHED" || asAccessMode(product.accessMode) !== "PAID") return null;
  if (product.creator.status !== "ACTIVE" || !product.creator.published) return null;
  if (isGroupSession(product) && (!product.eventStartAt || product.eventStartAt <= new Date())) return null;
  return product;
}

export async function createRequest(input: {
  productId: string;
  name: string;
  email: string;
  phone?: string | null;
  message?: string | null;
  slotStart?: string | null;
  buyerTz?: string | null;
  intake?: IntakeAnswers | null;
  marketingOptIn?: boolean;
  visitorId?: string | null;
  ipHash?: string | null;
  /** La casilla «quiero empezar ya» que marcó (lo digital y la membresía de la web personal). */
  waiver?: PersonalWaiverKind | null;
}) {
  const product = await getRequestableProduct(input.productId);
  const locale = await requestLocale();
  if (!product) throw new RequestError("Este producto no está disponible ahora mismo.");
  const group = isGroupSession(product);
  const slotStart = product.type === "SESSION" && !group ? input.slotStart || null : null;
  const buyerTz = product.type === "SESSION" ? canonicalTimezone(input.buyerTz) : null;
  const meta: RequestMeta = {
    request: true,
    manual: "paid_elsewhere",
    priceCents: effectivePriceCents(product),
    ...(input.phone?.trim() ? { phone: input.phone.trim().slice(0, 40) } : {}),
    ...(input.message?.trim() ? { message: input.message.trim().slice(0, 2000) } : {}),
    ...(slotStart ? { slotStart } : {}),
    ...(buyerTz ? { buyerTz } : {}),
  };
  const order = await prisma.$transaction(async (tx) => {
    // La hora (o la plaza) se comprueba y se guarda bajo el cerrojo: dos personas no piden la misma.
    if (group) {
      await lockProductSeats(tx, product.id);
      if (product.capacity != null && (await seatsTaken(tx, product.id, { holds: true })) >= product.capacity) throw new RequestError("No quedan plazas en este taller.");
    } else if (slotStart) {
      await lockCreatorBookings(tx, product.creatorId);
      // Desde el día 15 contando desde que se confirmará (lib/withdrawal.ts → REQUEST_CONFIRM_DAYS).
      if (!(await isSlotAvailable(product, slotStart, { client: tx, holds: true, purchaseAt: requestPurchaseAt() }))) throw new RequestError("Ese horario acaba de ocuparse. Elige otro, por favor.");
    }
    return tx.order.create({
      data: {
        creatorId: product.creatorId,
        productId: product.id,
        productTitle: product.title,
        productType: product.type,
        buyerEmail: input.email.trim().toLowerCase(),
        locale,
        ...(input.waiver ? personalWaiverConsent(input.waiver, locale ?? DEFAULT_LOCALE) : {}),
        buyerName: input.name.trim() || null,
        status: REQUESTED,
        amountCents: 0,
        currency: product.currency,
        commissionBps: 0,
        platformFeeCents: 0,
        netCents: 0,
        paymentProvider: "manual",
        marketingOptIn: !!input.marketingOptIn,
        metadata: meta as Prisma.InputJsonObject,
        intake: input.intake ? (input.intake as unknown as Prisma.InputJsonObject) : undefined,
        intakeUpdatedAt: input.intake ? new Date() : null,
        visitorId: input.visitorId ?? null,
        ipHash: input.ipHash ?? null,
      },
    });
  });

  // Avisos: a la dueña (con todo) y a la clienta (recibido; se habla por email).
  const tz = product.creator.timezone;
  // La fecha y las líneas, en el idioma de cada email: se escriben dentro de inMail/withMailLocale.
  const when = () => (slotStart ? formatSessionDate(new Date(slotStart), tz) : group && product.eventStartAt ? formatSessionDate(product.eventStartAt, tz) : null);
  const price = meta.priceCents ? formatPrice(meta.priceCents, product.currency, product.billingInterval) : null;
  const lines = () => [
    { label: "Nombre", value: order.buyerName ?? "" },
    { label: "Email", value: order.buyerEmail },
    ...(meta.phone ? [{ label: "Teléfono", value: meta.phone }] : []),
    ...(when() ? [{ label: "Día y hora", value: when()! }] : []),
    ...(price ? [{ label: "Precio", value: price }] : []),
    ...(meta.message ? [{ label: "Mensaje", value: meta.message }] : []),
    ...(input.intake ? intakeLines(input.intake) : []),
  ].filter((l) => l.value);
  const ownerTo = product.creator.contactEmail || product.creator.user.email;
  const buyer = order.buyerName ?? order.buyerEmail;
  // En el idioma de su panel (lib/i18n/email.ts).
  const ownerMail = await inMail(ownerTo, () => ({
    subject: et("Nueva solicitud: {buyer} · {productTitle}", { buyer, productTitle: product.title }),
    html: layout({
      title: et("Nueva solicitud"),
      body:
        p(et("<strong>{buyer}</strong> quiere <strong>{productTitle}</strong>.", { buyer: esc(buyer), productTitle: esc(product.title) })) +
        detailsTable(lines()) +
        p(
          slotStart
            ? et("Respóndele a este email para hablar del pago. Cuando esté, confírmalo en el panel y recibirá el acceso y la reserva.")
            : et("Respóndele a este email para hablar del pago. Cuando esté, confírmalo en el panel y recibirá el acceso."),
        ),
      cta: { label: et("Ver la solicitud"), url: `${appUrl()}/panel/clientes` },
    }),
  }));
  await enqueueEmail({
    to: ownerTo,
    creatorId: product.creatorId,
    template: "REQUEST_OWNER",
    dedupeKey: `request-owner:${order.id}`,
    replyTo: order.buyerEmail,
    ...ownerMail,
  });
  const rs = await automationSetting(product.creatorId, "REQUEST_RECEIVED");
  if (rs.enabled) {
    const custom = () =>
      customEmail(rs, {
        nombre: order.buyerName?.trim().split(/\s+/)[0] || null,
        mi_nombre: product.creator.displayName,
        producto: product.title,
        fecha: when(),
      });
    await enqueueEmail({
      to: order.buyerEmail,
      creatorId: product.creatorId,
      template: "REQUEST_RECEIVED",
      dedupeKey: `request-received:${order.id}`,
      replyTo: product.creator.contactEmail || product.creator.user.email,
      // En el idioma en que escribió la carta (order.locale): aún no tiene cuenta, y recipientLocale le daría el de la
      // web por defecto (alemán) aunque la escribiera en español.
      ...(await withMailLocale(isLocale(order.locale) ? order.locale : await recipientLocale(order.buyerEmail), () => withMailTheme(rs.theme, () => {
        const c = custom();
        return {
          subject: c.subject || et("He recibido tu mensaje ✦ {title}", { title: product.title }),
          html: receivedEmailHtml({
            brand: product.creator.displayName,
            buyer: order.buyerName,
            productTitle: product.title,
            when: when(),
            price,
            message: meta.message ?? null,
            introHtml: c.introHtml,
          }),
        };
      }))),
    });
  }
  return order;
}

/**
 * Email «He recibido tu mensaje» a la clienta, como una carta: su mensaje citado, lo que pidió, la hora
 * que le guarda (si es una sesión), los tres pasos y la firma de la dueña. Sin enlaces que pagar.
 */
export function receivedEmailHtml(o: { brand: string; buyer: string | null; productTitle: string; when: string | null; price: string | null; message: string | null; introHtml?: string | null }) {
  const first = o.brand.split(" ")[0];
  const gold = "#d6bc88";
  const muted = "#ABA6BC";
  const box = (inner: string) => `<div style="margin:18px 0;padding:16px 18px;border:1px solid #6E5B3A;border-radius:14px;background:#1C1D3A">${inner}</div>`;
  const steps = [
    ["1", et("Me has escrito"), et("Ya tengo tu mensaje.")],
    ["2", et("Te respondo"), et("En persona, desde este mismo correo.")],
    ["3", et("Lo cerramos"), et("Te cuento cómo pagar y recibes tu acceso.")],
  ]
    .map(
      ([n, t, d], i) =>
        `<tr><td style="width:34px;vertical-align:top;padding:6px 0"><div style="width:26px;height:26px;line-height:26px;border-radius:13px;border:1px solid ${gold};color:${gold};text-align:center;font-size:12px;font-weight:600;${i === 0 ? `background:${gold};color:#1A1408;` : ""}">${n}</div></td><td style="padding:6px 0 6px 6px;font-size:14px;color:#F4EBD8"><strong>${t}</strong><br><span style="color:${muted};font-size:13px">${d}</span></td></tr>`,
    )
    .join("");
  return layout({
    brand: o.brand,
    title: et("He recibido tu mensaje"),
    preheader: et("Te responderé muy pronto, en persona, desde este mismo correo."),
    body:
      (o.introHtml ||
        p(et("Hola{name},", { name: o.buyer ? ` ${esc(o.buyer.split(" ")[0])}` : "" })) +
          p(et("gracias por escribirme. Me ha llegado tu mensaje sobre <strong>{title}</strong>{price} y te responderé muy pronto desde este mismo correo.", { title: esc(o.productTitle), price: o.price ? ` <span style="color:${muted}">(${esc(o.price)})</span>` : "" }))) +
      (o.when ? box(`<span style="color:${muted};font-size:12px;letter-spacing:.12em;text-transform:uppercase">${et("Tu hora, guardada")}</span><br><strong style="font-size:16px">${esc(o.when)}</strong><br><span style="color:${muted};font-size:13px">${et("Te la guardo mientras lo hablamos.")}</span>`) : "") +
      (o.message ? box(`<span style="color:${muted};font-size:12px;letter-spacing:.12em;text-transform:uppercase">${et("Tu mensaje")}</span><br><span style="font-style:italic;white-space:pre-line">${esc(o.message)}</span>`) : "") +
      `<table role="presentation" style="width:100%;border-collapse:collapse;margin:8px 0 14px">${steps}</table>` +
      p(et("Aquí no se paga nada: cuando lo hablemos te diré cómo hacerlo, con calma.")) +
      `<p style="margin:22px 0 0;font-family:Georgia,serif;font-style:italic;font-size:18px;color:${gold}">${et("Con cariño, {name}", { name: esc(first) })}</p>`,
    areaLink: false,
  });
}

/** Solicitud de esta creadora que sigue pendiente. */
async function pendingRequest(creatorId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, creatorId, status: REQUESTED }, include: { product: true, creator: { select: { timezone: true } } } });
  if (!order) throw new RequestError("Esta solicitud ya no está pendiente.");
  return order;
}

/**
 * Cambiar el día y la hora de una solicitud de sesión (hora de la dueña). Puede salirse de su horario,
 * pero no chocar con otra reserva confirmada ni con un taller.
 */
export async function rescheduleRequest(creatorId: string, orderId: string, date: string, time: string) {
  const order = await pendingRequest(creatorId, orderId);
  if (order.productType !== "SESSION" || isGroupSession(order.product)) throw new RequestError("Esta solicitud no lleva hora.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new RequestError("Escribe el día y la hora.");
  const start = zonedTimeToUtc(date, labelToMinutes(time), order.creator.timezone);
  if (Number.isNaN(start.getTime()) || start <= new Date()) throw new RequestError("Elige un día y una hora futuros.");
  // Es de pago: a partir del día 15 desde que la confirmes, para que la regla de los 3 días valga siempre.
  const early = day15ViolationFor(order.product, start, order.creator.timezone);
  if (early) throw new RequestError(`Elige el ${formatSessionDate(early, order.creator.timezone)} o después: una sesión de pago es a partir del día 15 desde que la confirmas.`);
  const end = new Date(start.getTime() + (order.product.durationMin ?? SESSION_DEFAULTS.durationMin) * 60000);
  await prisma.$transaction(async (tx) => {
    if (await hasBookingClash(tx, creatorId, start, end, order.product.bufferMin ?? SESSION_DEFAULTS.bufferMin)) throw new RequestError("Ya tienes otra sesión a esa hora.");
    const meta = { ...((order.metadata ?? {}) as RequestMeta), slotStart: start.toISOString(), ownerPlaced: true };
    await tx.order.update({ where: { id: order.id }, data: { metadata: meta as Prisma.InputJsonObject } });
  });
  return start;
}

/** Quitar la hora: se confirmará como «pendiente de fecha» y la clienta la elige desde su área. */
export async function clearRequestSlot(creatorId: string, orderId: string) {
  const order = await pendingRequest(creatorId, orderId);
  const { slotStart: _s, ownerPlaced: _o, ...meta } = (order.metadata ?? {}) as RequestMeta;
  await prisma.order.update({ where: { id: order.id }, data: { metadata: meta as Prisma.InputJsonObject } });
}

/**
 * Confirmar: ya lo habéis hablado y ha pagado. Se entrega como un acceso dado a mano (fulfillOrder):
 * acceso, reserva con su hora (si sigue libre; si no, pendiente de fecha) y los emails de siempre.
 */
export async function confirmRequest(creatorId: string, orderId: string) {
  const order = await pendingRequest(creatorId, orderId);
  // La compra se cierra ahora: su hora tiene que caer a partir del día 15 desde hoy (sus 14 días de desistimiento
  // terminan antes y la regla de cancelar hasta 3 días antes vale siempre).
  const slot = (order.metadata as RequestMeta | null)?.slotStart;
  if (order.productType === "SESSION" && slot && !isGroupSession(order.product)) {
    const early = day15ViolationFor(order.product, new Date(slot), order.creator.timezone);
    if (early)
      throw new RequestError(
        `Su hora cae antes del día 15 desde hoy. Cámbiala al ${formatSessionDate(early, order.creator.timezone)} o después, o quita la hora para que ella la elija desde su área.`,
      );
  }
  const meta = {
    ...((order.metadata ?? {}) as RequestMeta),
    confirmedAt: new Date().toISOString(),
    ...((order.metadata as RequestMeta | null)?.slotStart ? { ownerPlaced: true } : {}),
    // Membresía: un periodo (mes o año). 5 días antes le llega el aviso para renovar.
    ...(order.productType === "MEMBERSHIP" ? { accessUntil: firstPeriodEnd(order.product.billingInterval, order.creator.timezone).toISOString() } : {}),
  };
  await prisma.order.update({ where: { id: order.id }, data: { metadata: meta as Prisma.InputJsonObject, chargedAt: new Date() } });
  await fulfillOrder(order.id, "");
  const booking = await prisma.booking.findFirst({ where: { orderId: order.id }, orderBy: { createdAt: "asc" }, select: { id: true, status: true } });
  return { bookingId: booking?.id ?? null, bookingStatus: booking?.status ?? null, productType: order.productType };
}

/** Descartar: no sigue adelante. Su hora queda libre. */
export async function declineRequest(creatorId: string, orderId: string) {
  const order = await pendingRequest(creatorId, orderId);
  const meta = { ...((order.metadata ?? {}) as RequestMeta), declinedAt: new Date().toISOString() };
  await prisma.order.update({ where: { id: order.id }, data: { status: DECLINED, metadata: meta as Prisma.InputJsonObject } });
}

/** Volver a abrir una solicitud descartada (por si fue sin querer). */
export async function reopenRequest(creatorId: string, orderId: string) {
  const r = await prisma.order.updateMany({ where: { id: orderId, creatorId, status: DECLINED }, data: { status: REQUESTED } });
  if (!r.count) throw new RequestError("Esta solicitud ya no se puede recuperar.");
}

