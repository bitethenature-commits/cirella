import "server-only";
import { prisma } from "./db";
import { waiverVersionOf } from "./checkout-consents";
import { layout } from "./email/templates";
import { esc, p } from "./email/html";
import { enqueueEmail } from "./email/outbox";
import { PERSONAL_WAIVER_TEXT, personalWaiverKind, type PersonalWaiverKind } from "./legal";
import { isPersonalMode } from "./site-mode";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/dict";
import { et, withMailLocale } from "@/lib/i18n/email";

/**
 * La casilla «quiero empezar ya y sé que pierdo el desistimiento» de la web personal sin cobros (lo que se paga
 * fuera; PERSONAL_WAIVER_TEXT en lib/legal.ts):
 *   · en el formulario de solicitud (lib/requests.ts guarda lo que marcó y el email de acceso lo confirma);
 *   · si la dueña le dio el acceso a mano como «pagado fuera» (sin formulario, p. ej. tras pagar en Hotmart), la
 *     primera vez que entra en su área: hasta que la marca, el área le enseña solo esa casilla (app/area/layout.tsx).
 * Un regalo no la pide (no hay nada que devolver).
 */

const INTL: Record<Locale, string> = { es: "es-ES", de: "de-DE", en: "en-GB" };

/** Lo que se guarda en el pedido: la casilla en el idioma en que la vio, con su huella y la hora. */
export function personalWaiverConsent(kind: PersonalWaiverKind, locale: Locale, at: Date = new Date()) {
  const text = tr(locale, PERSONAL_WAIVER_TEXT[kind]);
  return { waiverKind: kind, waiverText: text, waiverVersion: waiverVersionOf(text), waiverAcceptedAt: at };
}

/** «el 3 de diciembre de 2026, 18:05», en el idioma del email. */
export function waiverDateText(at: Date, locale: Locale, timeZone: string) {
  return at.toLocaleString(INTL[locale], { dateStyle: "long", timeStyle: "short", timeZone });
}

export type PendingWaiver = { orderId: string; productTitle: string; kind: PersonalWaiverKind };

/** Lo que le dieron a mano como «pagado fuera» y aún no ha confirmado (solo en la web personal). */
export async function pendingWaivers(email: string): Promise<PendingWaiver[]> {
  if (!isPersonalMode()) return [];
  const orders = await prisma.order.findMany({
    where: {
      buyerEmail: email.toLowerCase(),
      paymentProvider: "manual",
      status: "PAID",
      waiverAcceptedAt: null,
      productType: { in: ["COURSE", "DIGITAL", "MEMBERSHIP"] },
      metadata: { path: ["manual"], equals: "paid_elsewhere" },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, productTitle: true, productType: true, metadata: true, product: { select: { deliveryMode: true } } },
  });
  return orders.flatMap((o) => {
    // Un acceso que la dueña quitó no se pide.
    if ((o.metadata as { revokedAt?: string } | null)?.revokedAt) return [];
    const kind = personalWaiverKind(o.productType, o.product.deliveryMode);
    return kind ? [{ orderId: o.id, productTitle: o.productTitle, kind }] : [];
  });
}

/** Marca la casilla de un pedido suyo y le manda la confirmación por email (soporte duradero). */
export async function acceptPendingWaiver(email: string, orderId: string, locale: Locale) {
  const pending = (await pendingWaivers(email)).find((w) => w.orderId === orderId);
  if (!pending) return false;
  const consent = personalWaiverConsent(pending.kind, locale);
  const r = await prisma.order.updateMany({ where: { id: orderId, waiverAcceptedAt: null }, data: consent });
  if (!r.count) return false;
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { creatorId: true, buyerEmail: true, buyerName: true, productTitle: true, creator: { select: { displayName: true, timezone: true } } },
  });
  const mail = await withMailLocale(isLocale(locale) ? locale : DEFAULT_LOCALE, () => waiverConfirmationEmail({
    creatorName: order.creator.displayName,
    name: order.buyerName?.trim().split(/\s+/)[0] ?? null,
    productTitle: order.productTitle,
    text: consent.waiverText,
    at: waiverDateText(consent.waiverAcceptedAt, locale, order.creator.timezone),
    version: consent.waiverVersion,
  }));
  await enqueueEmail({ to: order.buyerEmail, creatorId: order.creatorId, template: "WAIVER_CONFIRMED", dedupeKey: `waiver:${orderId}`, ...mail });
  return true;
}

/** La línea de la confirmación, igual que en el recibo de una compra en la web (lib/email/templates.ts). */
export function waiverConfirmationLine(w: { text: string; at: string; version?: string | null }) {
  return et("<span style=\"font-size:13px\">Confirmación de tu consentimiento sobre el desistimiento: el {at} marcaste «{text}»{version}.</span>", {
    at: esc(w.at),
    text: esc(w.text),
    version: w.version ? ` (texto ${esc(w.version)})` : "",
  });
}

function waiverConfirmationEmail(o: { creatorName: string; name: string | null; productTitle: string; text: string; at: string; version: string }) {
  return {
    subject: et("Tu confirmación para «{productTitle}»", { productTitle: o.productTitle }),
    html: layout({
      brand: o.creatorName,
      title: et("Tu confirmación"),
      body:
        p(et("Hola{name}, esta es la copia de lo que confirmaste antes de empezar <strong>{productTitle}</strong>. Guárdala.", { name: o.name ? ` ${esc(o.name)}` : "", productTitle: esc(o.productTitle) })) +
        p(waiverConfirmationLine(o)),
    }),
  };
}
