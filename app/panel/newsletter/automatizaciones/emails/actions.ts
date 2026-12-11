"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { automationDefaultOn, EDITABLE_EMAILS, type AutomationTrigger } from "@/lib/automation-catalog";
import { parseDesignStrict } from "@/lib/email-blocks";
import { sampleAutomaticEmail } from "@/lib/email/automatic-sample";
import { enqueueEmail } from "@/lib/email/outbox";
import { lintDesign } from "@/lib/email-blocks";
import { limitNewsletterTest } from "@/lib/limits";
import { brandName } from "@/lib/newsletter";
import { tenantDb } from "@/lib/tenant";
import { prisma } from "@/lib/db";
import { automaticTheme, CLASSIC_TEMPLATE } from "@/lib/email/automatic-theme";
import { requireNewsletterOwner } from "../../guard";

const triggers = Object.keys(EDITABLE_EMAILS) as [AutomationTrigger, ...AutomationTrigger[]];
const triggerSchema = z.enum(triggers);

/** `template`: la plantilla elegida en el email (null = la general; «classic» = la de siempre). */
export type EmailPayload = { subject: string; design: unknown; template?: string | null };

async function context(trigger: string) {
  const { creator, user } = await requireNewsletterOwner();
  const t = triggerSchema.parse(trigger);
  const product = await tenantDb(creator.id).product.findFirst({ where: { status: "PUBLISHED" }, orderBy: { createdAt: "asc" }, select: { title: true } });
  return { creator, user, t, sample: { productTitle: product?.title ?? "Lectura de carta natal", siteName: brandName(creator) } };
}

/** La dirección de esta petición: la vista previa carga las imágenes y las letras de la plantilla desde aquí (también en local). */
async function requestBase() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return host ? `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https")}://${host}` : undefined;
}

/** Una plantilla suya, «classic» o nada (null); lo demás no vale. */
async function validTemplate(creatorId: string, raw: unknown): Promise<string | null | false> {
  if (raw === null || raw === undefined || raw === "") return null;
  if (raw === CLASSIC_TEMPLATE) return CLASSIC_TEMPLATE;
  if (typeof raw !== "string") return false;
  return (await tenantDb(creatorId).newsletterTemplate.findFirst({ where: { id: raw }, select: { id: true } }))?.id ?? false;
}

function read(p: EmailPayload) {
  const subject = String(p.subject ?? "").trim();
  if (subject.length > 150) return { ok: false as const, error: "El asunto: máximo 150 caracteres" };
  const design = parseDesignStrict(p.design);
  if (!design.ok) return design;
  return { ok: true as const, subject: subject || null, design: design.value };
}

export async function previewAutomaticEmail(trigger: string, p: EmailPayload): Promise<{ html: string; subject: string; warnings: string[] } | { error: string }> {
  const { creator, t, sample } = await context(trigger);
  const r = read(p);
  if (!r.ok) return { error: r.error };
  const theme = await automaticTheme(creator.id, typeof p.template === "string" ? p.template : null, creator.autoEmailTemplateId);
  const mail = sampleAutomaticEmail(t, creator, { subject: r.subject, design: r.design, theme }, { ...sample, baseUrl: await requestBase() });
  if (!mail) return { error: "Este email no se puede editar" };
  return { ...mail, warnings: r.design.blocks.length ? lintDesign(r.design) : [] };
}

export type Result = { ok: true; message: string } | { ok: false; error: string };

/** Guarda su versión (asunto y texto). Lo demás de la automatización (activada, retraso) no cambia. */
export async function saveAutomaticEmail(trigger: string, p: EmailPayload): Promise<Result> {
  const { creator, t } = await context(trigger);
  const r = read(p);
  if (!r.ok) return { ok: false, error: r.error };
  const db = tenantDb(creator.id);
  await db.automation.upsert({
    where: { creatorId_trigger: { creatorId: creator.id, trigger: t } },
    create: { creatorId: creator.id, trigger: t, subject: r.subject, design: r.design, enabled: automationDefaultOn(t) },
    update: { subject: r.subject, design: r.design },
  });
  revalidatePath("/panel/newsletter/automatizaciones");
  return { ok: true, message: "Guardado: los próximos emails saldrán así." };
}

/** «Restaurar el original»: fuera su texto y su asunto; vuelve el email de siempre. */
export async function restoreOriginalEmail(trigger: string): Promise<Result> {
  const { creator, t } = await context(trigger);
  await tenantDb(creator.id).automation.updateMany({ where: { trigger: t }, data: { design: Prisma.DbNull, subject: null } });
  revalidatePath("/panel/newsletter/automatizaciones");
  return { ok: true, message: "Restaurado: vuelve a salir el email original." };
}

/** Prueba a ella misma, con los datos de ejemplo. */
export async function sendAutomaticTest(trigger: string, p: EmailPayload): Promise<Result> {
  const { creator, user, t, sample } = await context(trigger);
  const gate = await limitNewsletterTest(creator.id);
  if (!gate.ok) return { ok: false, error: gate.message };
  const r = read(p);
  if (!r.ok) return { ok: false, error: r.error };
  const theme = await automaticTheme(creator.id, typeof p.template === "string" ? p.template : null, creator.autoEmailTemplateId);
  const mail = sampleAutomaticEmail(t, creator, { subject: r.subject, design: r.design, theme }, sample);
  if (!mail) return { ok: false, error: "Este email no se puede editar" };
  const to = (creator.contactEmail || user.email).toLowerCase();
  await enqueueEmail({ to, creatorId: creator.id, template: "NEWSLETTER_TEST", replyTo: null, subject: `[Prueba] ${mail.subject}`, html: mail.html });
  return { ok: true, message: `Prueba enviada a ${to}.` };
}

/** La plantilla de este email: null = como todos (la general), «classic» = la de siempre, o una de sus plantillas. Se guarda al momento. */
export async function saveEmailTemplate(trigger: string, template: string | null): Promise<Result> {
  const { creator, t } = await context(trigger);
  const v = await validTemplate(creator.id, template);
  if (v === false) return { ok: false, error: "Esa plantilla ya no existe." };
  await tenantDb(creator.id).automation.upsert({
    where: { creatorId_trigger: { creatorId: creator.id, trigger: t } },
    create: { creatorId: creator.id, trigger: t, templateId: v, enabled: automationDefaultOn(t) },
    update: { templateId: v },
  });
  revalidatePath("/panel/newsletter/automatizaciones");
  return { ok: true, message: "Plantilla guardada: los próximos emails saldrán así." };
}

/** La plantilla de todos los emails automáticos para clientas (null = la de siempre). Se guarda al momento. */
export async function saveGeneralTemplate(template: string | null): Promise<Result> {
  const { creator } = await requireNewsletterOwner();
  const v = await validTemplate(creator.id, template);
  if (v === false) return { ok: false, error: "Esa plantilla ya no existe." };
  await prisma.creator.update({ where: { id: creator.id }, data: { autoEmailTemplateId: v === CLASSIC_TEMPLATE ? null : v } });
  revalidatePath("/panel/newsletter/automatizaciones");
  return { ok: true, message: "Plantilla guardada: los emails automáticos saldrán así." };
}
