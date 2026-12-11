import "server-only";
import { SIGN_GLYPHS, SIGNS } from "./astro-calendar";
import { automationSetting, customEmail } from "./automations";
import { prisma } from "./db";
import { appUrl } from "./env";
import { enqueueEmail } from "./email/outbox";
import { birthdayEmail } from "./email/templates";
import { captureError } from "./monitoring";
import { bodyLongitude, localToUtc } from "./natal-chart";
import { brandName } from "./newsletter";
import { unsubscribeUrl } from "./newsletter-tokens";
import { emailAlreadyQueued } from "./order-links";
import { getOwnerCreator, isPersonalMode } from "./site-mode";
import { inThemedMail } from "@/lib/email/mail-theme";

/**
 * Cron «cumpleanos» (solo la web personal): «Feliz cumpleaños» el día de su cumpleaños, desde las 9:00 de la hora
 * de la dueña, con su signo solar y su frase. Solo con la fecha que ella guardó como suya en «Mi energía»
 * (BirthProfile.isOwn), guardada con la casilla que lo dice (birthdayConsent), y solo si recibe la newsletter (una felicitación de una empresa es publicidad: hace falta su
 * permiso). Quien nació un 29 de febrero, los años que no son bisiestos, el 28. Una vez al año (dedupeKey).
 */

const SEND_HOUR = 9;
const BUDGET = 300;

/** Una frase para su nuevo año, según su signo solar. */
const PHRASES: Record<(typeof SIGNS)[number], string> = {
  Aries: "Tu fuego abre caminos: que este año te atrevas con todo lo que te ilusiona.",
  Tauro: "Que este año vayas a tu ritmo y disfrutes de todo lo que siembras.",
  Géminis: "Que tu curiosidad te lleve este año a lugares, personas e ideas nuevas.",
  Cáncer: "Que este año tu casa y tu corazón sean un refugio lleno de ternura.",
  Leo: "Tu luz es un regalo: que este año brilles sin pedir permiso.",
  Virgo: "Que este año cuides de ti con el mismo mimo con el que cuidas de todo.",
  Libra: "Que este año encuentres tu equilibrio y te rodees de belleza y de buena compañía.",
  Escorpio: "Que este año te atrevas a ir hondo y salgas de ahí aún más fuerte.",
  Sagitario: "Que este año te traiga horizontes nuevos y muchas ganas de aprender.",
  Capricornio: "Paso a paso llegas lejos: que este año veas crecer lo que construyes.",
  Acuario: "Que este año te sientas libre de ser exactamente quien eres.",
  Piscis: "Que este año confíes en tu intuición y te dejes llevar por tus sueños.",
};

/** Su signo solar: dónde estaba el Sol al nacer (sin hora, a mediodía: solo cambia en el día exacto del cambio de signo). */
export function sunSign(p: { birthDate: string; birthTime: string | null; tz: string }) {
  const [year, month, day] = p.birthDate.split("-").map(Number);
  const [hour, minute] = (p.birthTime ?? "12:00").split(":").map(Number);
  const at = localToUtc({ year, month, day, hour, minute }, p.tz).utc;
  const i = Math.floor(bodyLongitude("sun", at) / 30) % 12;
  return { glyph: SIGN_GLYPHS[i], name: SIGNS[i], phrase: PHRASES[SIGNS[i]] };
}

/** La fecha y la hora de ahora en una zona: «2026», «12», «06», 9. */
function localNow(now: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day"), hour: Number(get("hour")) };
}

const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const firstName = (name: string | null | undefined) => name?.trim().split(" ")[0] || null;

export async function processBirthdays(now = new Date()): Promise<number> {
  if (!isPersonalMode()) return 0;
  const owner = await getOwnerCreator();
  if (!owner) return 0;
  const s = await automationSetting(owner.id, "BIRTHDAY");
  if (!s.enabled) return 0;
  const today = localNow(now, owner.timezone || "Europe/Madrid");
  if (today.hour < SEND_HOUR) return 0;
  const days = [`-${today.month}-${today.day}`];
  if (today.month === "02" && today.day === "28" && !leap(Number(today.year))) days.push("-02-29");
  const profiles = await prisma.birthProfile.findMany({
    where: { creatorId: owner.id, isOwn: true, birthdayConsent: true, OR: days.map((d) => ({ birthDate: { endsWith: d } })) },
    select: { userId: true, name: true, birthDate: true, birthTime: true, tz: true, user: { select: { email: true, name: true } } },
    take: BUDGET,
  });
  const brand = brandName(owner);
  let done = 0;
  for (const p of profiles) {
    try {
      const dedupeKey = `birthday:${owner.id}:${p.userId}:${today.year}`;
      if (await emailAlreadyQueued(dedupeKey)) continue;
      // Solo a quien recibe la newsletter (con su permiso confirmado).
      const sub = await prisma.subscriber.findFirst({ where: { creatorId: owner.id, email: p.user.email.toLowerCase(), status: "CONFIRMED" }, select: { id: true, name: true } });
      if (!sub) continue;
      let sign: ReturnType<typeof sunSign> | null = null;
      try {
        sign = sunSign(p);
      } catch {
        sign = null;
      }
      const name = firstName(p.user.name) ?? firstName(sub.name) ?? firstName(p.name);
      const custom = customEmail(s, { nombre: name, mi_nombre: brand, signo: sign?.name ?? null });
      const mail = await inThemedMail(p.user.email, s.theme, () =>
        birthdayEmail({ name, creatorName: brand, sign, url: `${appUrl()}/area`, unsubscribeUrl: unsubscribeUrl(sub.id), introHtml: custom.introHtml }),
      );
      await enqueueEmail({
        to: p.user.email,
        creatorId: owner.id,
        userId: p.userId,
        template: "BIRTHDAY",
        dedupeKey,
        ...(custom.subject ? { ...mail, subject: custom.subject } : mail),
      });
      done++;
    } catch (e) {
      captureError(e, { area: "cron", tags: { job: "cumpleanos" } });
    }
  }
  return done;
}
