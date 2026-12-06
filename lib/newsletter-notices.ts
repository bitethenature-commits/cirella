import "server-only";
import { automationSetting, customEmail } from "./automations";
import type { AutomationTrigger } from "./automation-catalog";
import { prisma } from "./db";
import { appUrl } from "./env";
import { enqueueEmail } from "./email/outbox";
import { newsletterGoodbyeEmail, newsletterWelcomeEmail } from "./email/newsletter-templates";
import { captureError } from "./monitoring";
import { brandName } from "./newsletter";
import { unsubscribeUrl } from "./newsletter-tokens";
import { emailAlreadyQueued } from "./order-links";
import { isPersonalMode } from "./site-mode";
import { inThemedMail } from "@/lib/email/mail-theme";

/**
 * Cron «avisosNewsletter» (solo la web personal): la bienvenida a quien acaba de confirmar el alta en la newsletter y
 * la confirmación a quien acaba de darse de baja ella misma. Mira las últimas 2 horas (el cron pasa cada 5 minutos) y
 * cada email lleva su dedupeKey (con la fecha del alta o de la baja): sale una vez por alta y una por baja.
 * Las listas importadas o puestas a mano no reciben bienvenida, y las bajas por rebote, queja o hechas por la dueña,
 * no reciben nada.
 */

const WINDOW_MS = 2 * 3_600_000;
const WELCOME_SOURCES = ["FORM", "FREEBIE", "CHECKOUT", "SIGNUP", "PROFILE"];
const OWN_UNSUBSCRIBE = ["LINK", "ONE_CLICK", "PROFILE"];

const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || null;

export async function processNewsletterNotices(now = new Date()): Promise<number> {
  if (!isPersonalMode()) return 0;
  const since = new Date(now.getTime() - WINDOW_MS);
  const [joined, left] = await Promise.all([
    prisma.subscriber.findMany({ where: { status: "CONFIRMED", confirmedAt: { gte: since, lte: now }, source: { in: WELCOME_SOURCES } }, include: { creator: true }, take: 300 }),
    prisma.subscriber.findMany({ where: { status: "UNSUBSCRIBED", unsubscribedAt: { gte: since, lte: now }, unsubscribeVia: { in: OWN_UNSUBSCRIBE } }, include: { creator: true }, take: 300 }),
  ]);
  const settings = new Map<string, Awaited<ReturnType<typeof automationSetting>>>();
  const setting = async (creatorId: string, t: AutomationTrigger) => {
    const k = `${creatorId}:${t}`;
    if (!settings.has(k)) settings.set(k, await automationSetting(creatorId, t));
    return settings.get(k)!;
  };
  let done = 0;
  for (const [list, trigger] of [[joined, "NEWSLETTER_WELCOME"], [left, "NEWSLETTER_GOODBYE"]] as const) {
    for (const sub of list) {
      try {
        const at = trigger === "NEWSLETTER_WELCOME" ? sub.confirmedAt : sub.unsubscribedAt;
        if (!at) continue;
        const dedupeKey = `${trigger === "NEWSLETTER_WELCOME" ? "nl-welcome" : "nl-bye"}:${sub.id}:${at.getTime()}`;
        if (await emailAlreadyQueued(dedupeKey)) continue;
        const s = await setting(sub.creatorId, trigger);
        if (!s.enabled) continue;
        const brand = brandName(sub.creator);
        const name = firstName(sub.name);
        const custom = customEmail(s, { nombre: name, mi_nombre: brand });
        const url = `${appUrl()}/`;
        const mail = await inThemedMail(sub.email, s.theme, () =>
          trigger === "NEWSLETTER_WELCOME"
            ? newsletterWelcomeEmail({ creatorName: brand, name, url, unsubscribeUrl: unsubscribeUrl(sub.id), introHtml: custom.introHtml })
            : newsletterGoodbyeEmail({ creatorName: brand, name, url, introHtml: custom.introHtml }),
        );
        await enqueueEmail({
          to: sub.email,
          creatorId: sub.creatorId,
          template: trigger,
          dedupeKey,
          ...(custom.subject ? { ...mail, subject: custom.subject } : mail),
        });
        done++;
      } catch (e) {
        captureError(e, { area: "cron", tags: { job: "avisosNewsletter" } });
      }
    }
  }
  return done;
}
