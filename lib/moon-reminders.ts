import "server-only";
import { automationSetting, customEmail } from "./automations";
import { circlesMembership } from "./circle-post";
import { postPath } from "./community-notify";
import { prisma } from "./db";
import { appUrl } from "./env";
import { enqueueEmail } from "./email/outbox";
import { moonCircleReminderEmail } from "./email/templates";
import { meetingLabel } from "./meeting-url";
import { activeMembersPage } from "./membership-access";
import { captureError } from "./monitoring";
import { moonCircleSky } from "./moon-circle-sky";
import { createOrderLink, emailAlreadyQueued, orderLinkNote } from "./order-links";
import { sessionWhen } from "./tz";
import { inThemedMail } from "@/lib/email/mail-theme";

/**
 * Cron «lunaMiembros»: el recordatorio «Antes del círculo de la luna» a todas las que tienen acceso a los Círculos de
 * la Luna (la membresía), cuando llega su hora (las horas antes que eligió la dueña). Quien pidió ese círculo ya
 * tiene el suyo (lib/automations.ts → scheduleSessionReminders): a ella no. Lleva al círculo en su área, con el enlace
 * de la videollamada. Una vez por persona y fecha (dedupeKey); si alguien entra después, le llega en la siguiente vuelta.
 */

const PAGE = 100;
const BUDGET = 500;
const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || null;

export async function processMoonCircleMembers(now = new Date()): Promise<number> {
  const circles = await prisma.product.findMany({
    where: { moonCircle: true, type: "SESSION", status: "PUBLISHED", eventStartAt: { gt: now, lte: new Date(now.getTime() + 8 * 86_400_000) } },
    select: { id: true, title: true, creatorId: true, eventStartAt: true, meetingUrl: true, creator: { select: { timezone: true } } },
    orderBy: { eventStartAt: "asc" },
  });
  let budget = BUDGET;
  let done = 0;
  for (const c of circles) {
    if (budget <= 0) break;
    try {
      const start = c.eventStartAt!;
      const s = await automationSetting(c.creatorId, "MOON_CIRCLE_REMINDER");
      if (!s.enabled || now.getTime() < start.getTime() - s.delayMinutes * 60000) continue;
      const tier = await circlesMembership(c.creatorId);
      if (!tier) continue;
      const [post, seats] = await Promise.all([
        prisma.membershipPost.findUnique({ where: { circleProductId: c.id }, select: { id: true, productId: true, status: true, mediaUrl: true } }),
        prisma.booking.findMany({ where: { productId: c.id, status: "CONFIRMED", startAt: start }, select: { customer: { select: { userId: true } } } }),
      ]);
      const booked = new Set(seats.map((b) => b.customer.userId));
      const path = post?.status === "PUBLISHED" ? postPath(post.productId, post.id) : "/area";
      const meetingUrl = c.meetingUrl || post?.mediaUrl || null;
      let sky: ReturnType<typeof moonCircleSky> | null = null;
      try {
        sky = moonCircleSky(start);
      } catch {
        sky = null;
      }
      let cursor: string | null = null;
      while (budget > 0) {
        const members = await activeMembersPage(c.creatorId, tier.id, { afterUserId: cursor, take: PAGE, now });
        budget -= Math.max(members.length, 1);
        for (const m of members) {
          if (!m.email || booked.has(m.userId)) continue;
          const dedupeKey = `moon-member:${c.id}:${start.toISOString()}:${m.userId}`;
          if (await emailAlreadyQueued(dedupeKey)) continue;
          const link = m.orderId ? await createOrderLink({ orderId: m.orderId, path }) : null;
          const name = firstName(m.name);
          const mail = await inThemedMail(m.email, s.theme, () => {
            const when = sessionWhen(start, null, c.creator.timezone);
            const custom = customEmail(s, { nombre: name, mi_nombre: s.creator.displayName, producto: c.title, fecha: when, luna: sky?.title ?? "luna" });
            const m2 = moonCircleReminderEmail({
              introHtml: custom.introHtml,
              creatorName: s.creator.displayName,
              productTitle: c.title,
              when,
              url: link?.url ?? `${appUrl()}${path}`,
              linkNote: link ? orderLinkNote(link.expiresAt) : undefined,
              sky: sky ? { glyph: sky.glyph, title: sky.title, phrase: sky.phrase } : null,
              meetingUrl,
              ...(meetingUrl && meetingLabel(meetingUrl) !== "Enlace de la videollamada" ? { meetingLabel: meetingLabel(meetingUrl) } : {}),
            });
            return custom.subject ? { ...m2, subject: custom.subject } : m2;
          });
          await enqueueEmail({ to: m.email, creatorId: c.creatorId, userId: m.userId, template: "MOON_CIRCLE_REMINDER", dedupeKey, ...mail });
          done++;
        }
        if (members.length < PAGE) break;
        cursor = members[members.length - 1].userId;
      }
    } catch (e) {
      captureError(e, { area: "cron", tags: { job: "lunaMiembros" } });
    }
  }
  return done;
}
