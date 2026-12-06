"use server";
import { revalidatePath } from "next/cache";
import { requireCreator } from "@/lib/auth";
import { circleNoticeKey, circleRecipients } from "@/lib/circle-recordings";
import { creatorBrief } from "@/lib/customer";
import { appUrl } from "@/lib/env";
import { enqueueEmail } from "@/lib/email/outbox";
import { circleRecordingEmail } from "@/lib/email/templates";
import { inThemedMail } from "@/lib/email/mail-theme";
import { inMail } from "@/lib/i18n/email";
import { automationSetting, customEmail } from "@/lib/automations";
import { isPersonalMode } from "@/lib/site-mode";
import { tenantDb } from "@/lib/tenant";

export type NotifyResult = { ok: true; message: string } | { ok: false; error: string };

/** «Avisar a las alumnas»: email a las que marque la dueña de que ya tienen lo del círculo (vídeo, audio o PDF). */
export async function notifyCircleRecording(_prev: NotifyResult | null, form: FormData): Promise<NotifyResult> {
  const { creator } = await requireCreator();
  const id = String(form.get("productId") ?? "");
  const circle = await tenantDb(creator.id).product.findFirst({
    where: { id, moonCircle: true },
    select: { id: true, creatorId: true, title: true, eventStartAt: true, durationMin: true, files: { where: { postId: null, storageKey: { not: null } }, select: { kind: true } } },
  });
  if (!circle) return { ok: false, error: "No encuentro este círculo." };
  const video = circle.files.some((f) => f.kind === "VIDEO");
  const audio = circle.files.some((f) => f.kind === "AUDIO");
  const pdf = circle.files.some((f) => f.kind === "PDF");
  if (!video && !audio && !pdf) return { ok: false, error: "Sube primero el vídeo, el audio o el PDF." };
  const wanted = new Set(form.getAll("userId").map(String));
  if (!wanted.size) return { ok: false, error: "Marca al menos una alumna." };
  const people = (await circleRecipients(circle)).filter((r) => wanted.has(r.userId));
  if (!people.length) return { ok: false, error: "Ninguna de las marcadas tiene este círculo." };

  const brand = creatorBrief(creator).displayName;
  const url = `${appUrl()}/area/sessions/past`;
  // Web personal: su texto (arriba), su asunto y su plantilla (Automatizaciones › «Grabación del círculo»).
  const s = isPersonalMode() ? await automationSetting(creator.id, "CIRCLE_RECORDING") : null;
  const stamp = Date.now();
  for (const r of people) {
    const name = r.name?.trim().split(" ")[0] || null;
    const custom = s ? customEmail(s, { nombre: name, mi_nombre: brand, producto: circle.title }) : null;
    // En el idioma de cada alumna (lib/i18n/email.ts).
    const build = () => circleRecordingEmail({ creatorName: brand, name, title: circle.title, video, audio, pdf, url, introHtml: custom?.introHtml });
    const mail = await (s ? inThemedMail(r.email, s.theme, build) : inMail(r.email, build));
    await enqueueEmail({
      to: r.email,
      creatorId: creator.id,
      userId: r.userId,
      template: "CIRCLE_RECORDING",
      dedupeKey: `${circleNoticeKey(circle.id)}${r.userId}:${stamp}`,
      ...(custom?.subject ? { ...mail, subject: custom.subject } : mail),
    });
  }
  revalidatePath(`/panel/productos/${circle.id}`);
  return { ok: true, message: people.length === 1 ? "Aviso enviado a 1 alumna." : `Aviso enviado a ${people.length} alumnas.` };
}
