import "server-only";
import { automationSetting, customEmail } from "./automations";
import { prisma } from "./db";
import { appUrl } from "./env";
import { enqueueEmail } from "./email/outbox";
import { accountWelcomeEmail, passwordChangedEmail } from "./email/templates";
import { emailAlreadyQueued } from "./order-links";
import { loginPath } from "./public-paths";
import { getOwnerCreator, isPersonalMode } from "./site-mode";
import { formatDate } from "./tz";
import { inThemedMail } from "@/lib/email/mail-theme";
import { inMail } from "@/lib/i18n/email";

/**
 * Emails de la cuenta del área: la bienvenida al crearla, el aviso de contraseña cambiada y los del cambio de email.
 * Nunca lanzan: un email que no sale no debe impedir entrar ni guardar la contraseña.
 */

const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || null;

/** El nombre de pila de quien tiene esa cuenta (para {nombre}); null si no hay cuenta con ese email. */
export async function accountFirstName(email: string) {
  const u = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { name: true } });
  return firstName(u?.name);
}

/**
 * Un email de la cuenta de una alumna de la web personal (cambio de email): con la plantilla de «Email o contraseña
 * cambiados» y, arriba, el texto que la dueña escribió en ese email. A la dueña y en la plataforma, el de siempre.
 * `nameFrom`: el email de su cuenta, si `to` ya no lo es (el de antes, cuando el cambio está hecho).
 */
export async function inAccountMail<T>(to: string, build: (introHtml: string | null) => T, nameFrom = to): Promise<Awaited<T>> {
  const owner = isPersonalMode() ? await getOwnerCreator() : null;
  const s = owner && owner.user.email !== to.toLowerCase() && owner.user.email !== nameFrom.toLowerCase() ? await automationSetting(owner.id, "PASSWORD_CHANGED") : null;
  const intro = s ? customEmail(s, { nombre: await accountFirstName(nameFrom), mi_nombre: s.creator.displayName }).introHtml : null;
  return inThemedMail(to, s?.theme ?? null, () => build(intro));
}

/**
 * «Bienvenida a tu área» (automatización «Bienvenida a su área», solo la web personal): al confirmar «Crear mi
 * cuenta» por primera vez. Una sola vez por persona (dedupeKey).
 */
export async function sendAccountWelcome(creatorId: string, userId: string) {
  try {
    if (!isPersonalMode()) return;
    const dedupeKey = `account-welcome:${creatorId}:${userId}`;
    if (await emailAlreadyQueued(dedupeKey)) return;
    const [s, user] = await Promise.all([automationSetting(creatorId, "ACCOUNT_WELCOME"), prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true } })]);
    if (!s.enabled || !user) return;
    const name = firstName(user.name);
    const custom = customEmail(s, { nombre: name, mi_nombre: s.creator.displayName });
    const mail = await inThemedMail(user.email, s.theme, () =>
      accountWelcomeEmail({ name, creatorName: s.creator.displayName, url: `${appUrl()}/area`, introHtml: custom.introHtml }),
    );
    await enqueueEmail({
      to: user.email,
      creatorId,
      userId,
      template: "ACCOUNT_WELCOME",
      dedupeKey,
      ...(custom.subject ? { ...mail, subject: custom.subject } : mail),
    });
  } catch (e) {
    console.error("Bienvenida al área no enviada", e);
  }
}

/**
 * «Tu contraseña ha cambiado» (o «Ya tienes contraseña», la primera vez): a quien la pone o la cambia, por si no ha
 * sido ella. En la web personal, a las alumnas con la marca, la plantilla, el texto y el asunto de la dueña
 * (automatización «Email o contraseña cambiados»); a la dueña y en la plataforma, el email de siempre.
 */
export async function notifyPasswordChanged(userId: string, created: boolean) {
  try {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, creator: { select: { id: true, timezone: true } } } });
    if (!u) return;
    const owner = isPersonalMode() && !u.creator ? await getOwnerCreator() : null;
    const s = owner ? await automationSetting(owner.id, "PASSWORD_CHANGED") : null;
    const tz = u.creator?.timezone ?? owner?.timezone ?? "Europe/Madrid";
    const now = new Date();
    const when = formatDate(now, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }, tz);
    const custom = s ? customEmail(s, { nombre: firstName(u.name), mi_nombre: s.creator.displayName, fecha: when }) : null;
    const loginUrl = owner ? `${appUrl()}${loginPath(owner.username)}?next=%2Farea` : `${appUrl()}/login`;
    const build = () => passwordChangedEmail({ created, when, creatorName: owner?.displayName, loginUrl, introHtml: custom?.introHtml });
    const mail = await (s ? inThemedMail(u.email, s.theme, build) : inMail(u.email, build));
    await enqueueEmail({
      to: u.email,
      template: "PASSWORD_CHANGED",
      userId: u.id,
      creatorId: owner?.id ?? null,
      dedupeKey: `password:${u.id}:${now.toISOString().slice(0, 16)}`,
      // Su asunto, si lo ha cambiado en Automatizaciones.
      ...(custom?.subject ? { ...mail, subject: custom.subject } : mail),
    });
  } catch (e) {
    console.error("Aviso de contraseña cambiada no enviado", e);
  }
}
