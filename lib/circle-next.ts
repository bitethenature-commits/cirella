import "server-only";
import { moonPhasesBetween } from "./astro-calendar";
import { prisma } from "./db";
import { dateKeyInTz, zonedParts, zonedTimeToUtc } from "./tz";

const DAY = 86_400_000;

/**
 * La fecha de un círculo de la luna nuevo: el día de la próxima luna nueva o llena que todavía no tiene círculo (en la
 * zona horaria de la dueña), a la misma hora que su último círculo (sin ninguno, a las 19:00). Así, al crearlo, su luna
 * y su signo salen solos. Null si no encuentra ninguna en los próximos meses.
 */
export async function nextCircleDate(creatorId: string, timeZone: string, now = new Date()): Promise<Date | null> {
  const circles = await prisma.product.findMany({
    where: { creatorId, type: "SESSION", moonCircle: true, status: { not: "ARCHIVED" }, eventStartAt: { not: null } },
    orderBy: { eventStartAt: "desc" },
    select: { eventStartAt: true },
  });
  const last = circles[0]?.eventStartAt;
  const minutes = last ? (() => { const z = zonedParts(last, timeZone); return z.hour * 60 + z.minute; })() : 19 * 60;
  for (const e of moonPhasesBetween(now, new Date(now.getTime() + 120 * DAY))) {
    const at = zonedTimeToUtc(dateKeyInTz(e.at, timeZone), minutes, timeZone);
    if (at.getTime() <= now.getTime() + 3_600_000) continue;
    if (circles.some((c) => Math.abs(c.eventStartAt!.getTime() - at.getTime()) < 2 * DAY)) continue;
    return at;
  }
  return null;
}
