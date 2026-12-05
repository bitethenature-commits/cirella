"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCreator } from "@/lib/auth";
import { asAccessMode, defaultAccessMode, publishPriceError, storedPriceCents } from "@/lib/access-mode";
import { translateSoon } from "@/lib/i18n/content";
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
 * luna y guarda lo de cada uno (lib/circle-post.ts). Se crea en borrador; se publica en Círculos de la Luna y sus
 * textos se cambian en el Canva.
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
  redirect(`/panel/circulos?${new URLSearchParams({ ok: "Suscripción creada en borrador. Publícala y luego cambia sus textos en el Canva." })}`);
}

/** «Publicarla»: la suscripción en borrador pasa a salir en la web (y en el Canva, donde se cambian sus textos). */
export async function publishCirclesMembership() {
  const { creator } = await requireCreator();
  const existing = await circlesMembership(creator.id);
  if (!existing) redirect("/panel/circulos");
  const db = tenantDb(creator.id);
  const product = await db.product.findFirst({ where: { id: existing.id }, select: { id: true, accessMode: true, priceCents: true } });
  if (!product) redirect("/panel/circulos");
  const priceError = publishPriceError(asAccessMode(product.accessMode), product.priceCents);
  if (priceError) redirect(`/panel/circulos?${new URLSearchParams({ error: priceError })}`);
  await db.product.update({ where: { id: product.id }, data: { status: "PUBLISHED" } });
  revalidatePath("/panel/circulos");
  revalidatePath("/panel/comunidad");
  revalidatePath("/area/membership", "layout");
  revalidatePath("/[username]", "page");
  revalidatePath(`/${creator.username}`, "layout");
  translateSoon(creator.id, true);
  redirect(`/panel/circulos?${new URLSearchParams({ ok: "Publicada: ya sale en tu web. Sus textos y su diseño se cambian en el Canva." })}`);
}
