"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCreator } from "@/lib/auth";
import { defaultAccessMode, storedPriceCents } from "@/lib/access-mode";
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
 * luna y guarda lo de cada uno (lib/circle-post.ts). Se crea en borrador, para ponerle precio y textos en su
 * estudio. Si ya existe, lleva a ella.
 */
export async function createCirclesMembership() {
  const { creator } = await requireCreator();
  const existing = await circlesMembership(creator.id);
  if (existing) redirect(`/panel/productos/${existing.id}`);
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
  redirect(`/panel/productos/${product.id}`);
}
