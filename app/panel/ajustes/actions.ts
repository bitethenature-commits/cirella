"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword, requireCreator, revokeOtherSessions, verifyPassword } from "@/lib/auth";
import { isUsernameAvailable } from "@/lib/creator";
import { prisma } from "@/lib/db";
import { isPersonalMode } from "@/lib/site-mode";
import { normalizeUsername } from "@/lib/slug";
import { forgetDevices } from "@/lib/two-factor";
import { notifyTwoFactorChange } from "@/lib/two-factor-notify";
import { notifyPasswordChanged } from "@/lib/account-emails";
import { COMING_SOON_MAX } from "@/lib/coming-soon";
import { setSetting } from "@/lib/settings";

const back = (k: "ok" | "error", msg: string) => redirect(`/panel/ajustes?${k}=${encodeURIComponent(msg)}`);

export async function updateAccount(form: FormData) {
  const { creator } = await requireCreator();
  const schema = z.object({
    contactEmail: z.string().trim().email("Email de contacto no válido").or(z.literal("")),
    username: z.string(),
  });
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back("error", parsed.error.issues[0].message);
  const d = parsed.data!;
  // Modo personal: el usuario de la dueña lo fija OWNER_USERNAME; no se cambia desde aquí.
  const username = isPersonalMode() ? creator.username : normalizeUsername(d.username);
  if (username !== creator.username) {
    const ok = await isUsernameAvailable(username, creator.id);
    if (!ok.ok) back("error", ok.error);
  }
  await prisma.creator.update({
    where: { id: creator.id },
    data: { contactEmail: d.contactEmail || null, username },
  });
  revalidatePath("/panel", "layout");
  back("ok", "Ajustes guardados");
}

/**
 * Ajustes › Web en pausa: «Próximamente» encendido o apagado y su frase (lib/coming-soon.ts). Solo la web personal.
 * El middleware lo nota en unos segundos (guarda la respuesta un momento: lib/coming-soon-gate.ts).
 */
export async function saveComingSoon(form: FormData) {
  await requireCreator();
  if (!isPersonalMode()) back("error", "Solo en la web personal");
  const on = form.get("on") === "on";
  const text = String(form.get("text") ?? "").trim().slice(0, COMING_SOON_MAX);
  await setSetting("comingSoon", { on, text });
  revalidatePath("/panel/ajustes");
  back("ok", on ? "Tu web muestra «Próximamente». Tú la sigues viendo con tu sesión." : "Tu web vuelve a estar abierta para todos.");
}

/**
 * Ajustes › Google y redes: el título y la descripción para Google, el favicon y la imagen al compartir. Las imágenes
 * son suyas, ya subidas (/media/<su id>/…); vacías = su logo (web personal) o la que se genera con su diseño.
 */
export async function updateSeo(form: FormData) {
  const { creator } = await requireCreator();
  const own = new RegExp(`^/media/${creator.id}/[a-f0-9]{20}\\.webp$`);
  const image = z.string().trim().refine((v) => !v || own.test(v), "Imagen no válida");
  const schema = z.object({
    seoTitle: z.string().trim().max(70, "El título es demasiado largo (máximo 70 caracteres)"),
    seoDescription: z.string().trim().max(160, "La descripción es demasiado larga (máximo 160 caracteres)"),
    faviconUrl: image,
    ogImageUrl: image,
  });
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back("error", parsed.error.issues[0].message);
  const d = parsed.data!;
  await prisma.creator.update({
    where: { id: creator.id },
    data: { seoTitle: d.seoTitle || null, seoDescription: d.seoDescription || null, faviconUrl: d.faviconUrl || null, ogImageUrl: d.ogImageUrl || null },
  });
  revalidatePath("/", "layout");
  back("ok", "Google y redes guardado");
}

export async function changePassword(form: FormData) {
  const { user } = await requireCreator();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < 8) back("error", "La nueva contraseña debe tener al menos 8 caracteres");
  if (user.passwordHash && !(await verifyPassword(current, user.passwordHash))) back("error", "La contraseña actual no es correcta");
  if (!user.passwordHash && !user.sessionVerified) back("error", "Entra con el enlace mágico de tu email para crear tu contraseña");
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  await revokeOtherSessions(user.id);
  // También olvida los dispositivos recordados de la verificación en dos pasos.
  if ((await forgetDevices(user.id)) > 0 || user.totpEnabledAt) await notifyTwoFactorChange(user.id, "password");
  else await notifyPasswordChanged(user.id, !user.passwordHash);
  back("ok", "Contraseña actualizada. Hemos cerrado tus otras sesiones.");
}
