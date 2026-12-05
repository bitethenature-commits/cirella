"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCreator } from "@/lib/auth";
import { asAccessMode, defaultAccessMode, publishPriceError, storedPriceCents } from "@/lib/access-mode";
import { translateSoon } from "@/lib/i18n/content";
import { parseMoneyToCents } from "@/lib/money";
import { circlesMembership } from "@/lib/circle-post";
import { uniqueProductSlug } from "@/lib/creator";
import { normalizeDeliveryMode } from "@/lib/delivery";
import { hasPaymentProvider } from "@/lib/payments";
import { canSellType } from "@/lib/plans";
import { siteMode } from "@/lib/site-mode";
import { tenantDb } from "@/lib/tenant";
import { DEFAULT_CTA } from "@/lib/types";

/**
 * «Crear la membresía de los círculos»: una membresía aparte (Product.moonCircle) que da todos los círculos de la
 * luna y guarda lo de cada uno (lib/circle-post.ts). Se crea en borrador, para ponerle precio y textos arriba
 * en Círculos de la Luna.
 */
export async function createCirclesMembership() {
  const { creator } = await requireCreator();
  const existing = await circlesMembership(creator.id);
  if (existing) redirect("/panel/circulos");
  if (!canSellType(creator.plan, "MEMBERSHIP")) redirect("/panel/circulos?limite=1");
  const db = tenantDb(creator.id);
  const count = await db.product.count({ where: { status: { not: "ARCHIVED" } } });
  if (creator.plan.maxProducts != null && count >= creator.plan.maxProducts) redirect("/panel/circulos?limite=1");
  const accessMode = defaultAccessMode(siteMode(), "MEMBERSHIP", hasPaymentProvider());
  const title = "Círculos de la luna";
  const product = await db.product.create({
    data: {
      creatorId: creator.id,
      type: "MEMBERSHIP",
      moonCircle: true,
      title,
      slug: await uniqueProductSlug(creator.id, title),
      priceCents: storedPriceCents(accessMode, 3300),
      status: "DRAFT",
      deliveryMode: normalizeDeliveryMode("MEMBERSHIP"),
      accessMode,
      ctaLabel: accessMode === "FREE_EMAIL" ? "Quiero el acceso gratis" : DEFAULT_CTA.MEMBERSHIP,
      sortOrder: count + 1,
      billingInterval: "month",
      emoji: "🌙",
      summary: "Todos los círculos de la luna en directo y lo de cada uno, guardado para volver cuando quieras.",
    },
  });
  revalidatePath("/panel/circulos");
  redirect(`/panel/circulos?${new URLSearchParams({ ok: "Suscripción creada en borrador. Ponle precio y textos y publícala." })}`);
}

export type CirclesSubState = { ok?: string; error?: string; at?: number } | undefined;

/**
 * La suscripción de los círculos, guardada desde arriba de Círculos de la Luna: su título, sus textos, el precio
 * al mes y si sale en la web. Lo demás (cómo se paga, el botón…) se queda como estaba.
 */
export async function saveCirclesMembership(_: CirclesSubState, form: FormData): Promise<CirclesSubState> {
  const { creator } = await requireCreator();
  const existing = await circlesMembership(creator.id);
  if (!existing) return { error: "Primero crea la suscripción." };
  const db = tenantDb(creator.id);
  const product = await db.product.findFirst({ where: { id: existing.id }, select: { id: true, accessMode: true } });
  if (!product) return { error: "No hemos encontrado la suscripción." };
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const title = text("title", 100);
  if (title.length < 2) return { error: "Ponle un título." };
  const published = form.get("status") === "PUBLISHED";
  const accessMode = asAccessMode(product.accessMode);
  const priceCents = storedPriceCents(accessMode, parseMoneyToCents(String(form.get("price") ?? "")));
  const priceError = published ? publishPriceError(accessMode, priceCents) : null;
  if (priceError) return { error: priceError };
  await db.product.update({
    where: { id: product.id },
    data: { title, summary: text("summary", 240) || null, description: text("description", 5000) || null, descriptionFormat: null, priceCents, billingInterval: "month", status: published ? "PUBLISHED" : "DRAFT" },
  });
  revalidatePath("/panel/circulos");
  revalidatePath("/panel/comunidad");
  revalidatePath("/area/membership", "layout");
  revalidatePath("/[username]", "page");
  revalidatePath(`/${creator.username}`, "layout");
  translateSoon(creator.id, true);
  return { ok: published ? "Guardado. Sale en tu web." : "Guardado. Está en borrador: no sale en tu web.", at: Date.now() };
}
