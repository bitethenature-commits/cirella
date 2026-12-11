"use server";

import { revalidatePath } from "next/cache";
import { scopeAllows } from "@/lib/auth-utils";
import { emit } from "@/lib/automations";
import { getBuyerSession, requireBuyerFor, requireBuyerFull } from "@/lib/buyer-access";
import { openLessonIds } from "@/lib/course-access";
import { prisma } from "@/lib/db";
import { scopeCoversProduct } from "@/lib/membership-access";
import { cancelSubscription, resumeSubscription } from "@/lib/subscriptions";
import { Prisma } from "@prisma/client";
import { asksIntake, parseIntakeAnswers, readIntakeConfig } from "@/lib/intake";
import { intakeLocked } from "@/lib/intake-lock";
import { acceptPendingWaiver } from "@/lib/personal-waiver";
import { getLocale } from "@/lib/i18n/server";

export async function toggleLessonComplete(lessonId: string, complete: boolean) {
  const b = await getBuyerSession();
  if (!b) return { ok: false };
  const user = b.user;
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
  if (!lesson) return { ok: false };
  // Solo lecciones publicadas y ya abiertas (apertura poco a poco): lib/course-access.ts.
  const open = await openLessonIds(user.id, lesson.productId);
  if (!open || (complete && !open.has(lesson.id))) return { ok: false };
  // Una sesión limitada solo avanza el curso de su pedido; una de cuenta, si está verificada.
  // (o un curso incluido en la membresía de su pedido).
  if (b.scope ? !(scopeAllows(b.scope, { productId: lesson.productId }) || (await scopeCoversProduct(b.scope, lesson.productId))) : !b.verified) return { ok: false };
  if (complete)
    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: user.id, lessonId } },
      create: { userId: user.id, lessonId, productId: lesson.productId, creatorId: lesson.creatorId },
      update: {},
    });
  else await prisma.lessonProgress.deleteMany({ where: { userId: user.id, lessonId } });
  revalidatePath(`/area/courses/${lesson.productId}`);
  return { ok: true };
}

export type IntakeSaveState = { ok?: string; error?: string; field?: string } | undefined;

/**
 * La clienta completa o corrige sus datos para la lectura desde su área, hasta que empieza la sesión o
 * hasta que recibe la lectura. La dueña recibe un aviso (agrupado si corrige varias veces seguidas).
 */
export async function saveIntake(_: IntakeSaveState, form: FormData): Promise<IntakeSaveState> {
  const orderId = String(form.get("orderId") ?? "");
  const { user } = await requireBuyerFor({ orderId }, `/area/orders/${orderId}`);
  const order = await prisma.order.findFirst({
    where: { id: orderId, customer: { userId: user.id } },
    include: { product: { select: { intake: true, type: true, deliveryMode: true } }, bookings: { select: { startAt: true, groupSeat: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!order || order.status !== "PAID") return { error: "Esta compra no está disponible" };
  if (intakeLocked(order)) return { error: "Ya no se pueden cambiar. Si algo no está bien, escribe a la creadora." };
  const cfg = readIntakeConfig(order.product.intake);
  if (!asksIntake(order.product.type, order.product.deliveryMode, cfg)) return { error: "Esta compra no pide datos" };
  const parsed = parseIntakeAnswers(cfg, Object.fromEntries(form));
  if (!parsed.ok) return { error: parsed.error, field: parsed.field };
  const first = !order.intake;
  await prisma.order.update({
    where: { id: order.id },
    data: { intake: parsed.value ? (parsed.value as unknown as Prisma.InputJsonObject) : Prisma.DbNull, intakeUpdatedAt: new Date() },
  });
  await emit({ type: "intake.updated", orderId: order.id, first });
  revalidatePath("/area", "layout");
  return { ok: "Datos guardados. Se los hemos enviado." };
}

export async function cancelMembership(form: FormData) {
  const user = await requireBuyerFull("/area/membership");
  await cancelSubscription(String(form.get("subscriptionId")), user.id);
  revalidatePath("/area", "layout");
}

export async function resumeMembership(form: FormData) {
  const user = await requireBuyerFull("/area/membership");
  await resumeSubscription(String(form.get("subscriptionId")), user.id);
  revalidatePath("/area", "layout");
}

export type ProfileState = { ok?: string; error?: string } | undefined;

export async function updateProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  // Sesión verificada (como todo el perfil). La contraseña, la foto y el email tienen su propia
  // tarjeta (app/area/profile/actions.ts).
  const user = await requireBuyerFull("/area/settings");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "Escribe tu nombre" };
  await prisma.user.update({ where: { id: user.id }, data: { name } });
  await prisma.customer.updateMany({ where: { userId: user.id }, data: { name } });
  revalidatePath("/area", "layout");
  return { ok: "Perfil actualizado" };
}

/** Su frase, junto a su nombre en los comentarios (vacía = sin frase). */
export async function updateTagline(_: ProfileState, form: FormData): Promise<ProfileState> {
  const user = await requireBuyerFull("/area/settings");
  const tagline = String(form.get("tagline") ?? "").replace(/s+/g, " ").trim().slice(0, 80);
  await prisma.user.update({ where: { id: user.id }, data: { tagline: tagline || null } });
  revalidatePath("/area", "layout");
  return { ok: tagline ? "Frase guardada" : "Frase quitada" };
}

/**
 * «Antes de empezar» (app/area/waiver-gate.tsx): marca la casilla «quiero empezar ya» de algo que la dueña le dio a
 * mano como pagado en otra web, y le llega la copia por email (lib/personal-waiver.ts).
 */
export async function acceptWaiver(form: FormData) {
  const b = await getBuyerSession();
  if (!b) return;
  if (form.get("confirm") !== "on") return;
  await acceptPendingWaiver(b.user.email, String(form.get("orderId") ?? ""), await getLocale());
  revalidatePath("/area", "layout");
}
