/**
 * Un círculo de la luna vive en dos sitios: su página de venta (Product, para quien va a uno suelto) y su
 * publicación «Círculo de la luna» en la membresía de los círculos (MembershipPost.circleProductId), que es la
 * que da derecho a todos. Se edita una vez, en su estudio, y aquí se copia a la publicación.
 *
 * La membresía de los círculos es una membresía más (sale en «Mis membresías» y en la página de membresía,
 * junto a las otras), marcada con Product.moonCircle. No es un nivel de las otras: no las incluye ni la incluyen.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { readMoonChoice } from "./product-texts";

export const JOIN_LABEL_MAX = 40;
export const CIRCLE_JOIN_DEFAULT = "Enlace a Zoom";

/** La membresía de los círculos de la luna (la que da todos los círculos y guarda lo de cada uno), o null. */
export async function circlesMembership(creatorId: string): Promise<{ id: string; title: string } | null> {
  return prisma.product.findFirst({
    where: { creatorId, type: "MEMBERSHIP", moonCircle: true, status: { not: "ARCHIVED" } },
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true },
  });
}

/** Crea o actualiza la publicación del círculo con lo guardado en su estudio. */
export async function syncCirclePost(i: {
  creatorId: string;
  productId: string;
  title: string;
  published: boolean;
  eventAt: Date | null;
  meetingUrl: string | null;
  body: string;
  joinLabel: string;
  pageTexts: FormDataEntryValue | null;
}) {
  let moon: Prisma.InputJsonValue | undefined;
  try {
    const m = typeof i.pageTexts === "string" ? readMoonChoice(JSON.parse(i.pageTexts)) : null;
    if (m) moon = m;
  } catch {
    moon = undefined;
  }
  const data = {
    title: i.title,
    body: i.body.trim().slice(0, 20000),
    bodyFormat: null,
    kind: "CIRCULO_LUNAR",
    eventAt: i.eventAt,
    mediaUrl: i.meetingUrl,
    joinLabel: i.joinLabel.trim().slice(0, JOIN_LABEL_MAX) || null,
    moon,
    status: i.published ? "PUBLISHED" : "DRAFT",
  };
  const [existing, tier] = await Promise.all([
    prisma.membershipPost.findUnique({ where: { circleProductId: i.productId }, select: { id: true, status: true, productId: true } }),
    circlesMembership(i.creatorId),
  ]);
  if (existing) {
    await prisma.membershipPost.update({
      where: { id: existing.id },
      data: {
        ...data,
        // Al publicarse por primera vez: en el feed, en su sitio (lib/circle-post.ts → circlePublishedAt).
        ...(existing.status !== "PUBLISHED" && i.published ? { publishedAt: circlePublishedAt(i.eventAt) } : {}),
        // Si estaba en otra membresía (de antes de la de los círculos), pasa a la de los círculos.
        ...(tier && existing.productId !== tier.id ? { productId: tier.id } : {}),
      },
    });
    return;
  }
  if (!tier) return;
  await prisma.membershipPost.create({ data: { ...data, creatorId: i.creatorId, productId: tier.id, circleProductId: i.productId, publishedAt: circlePublishedAt(i.eventAt) } });
}

/**
 * Cuándo cuenta como publicada la publicación de un círculo (lo que ordena el feed): hoy o, si el círculo ya pasó, el
 * día del círculo, para que salga entre los de su fecha. Nunca más tarde que ahora: si no, nadie la vería hasta ese día.
 */
function circlePublishedAt(eventAt: Date | null, now = new Date()): Date {
  return eventAt && eventAt < now ? eventAt : now;
}

/** Al borrar el círculo, se borra también su publicación (con sus comentarios y «me gusta»). */
export async function deleteCirclePost(creatorId: string, productId: string) {
  await prisma.membershipPost.deleteMany({ where: { creatorId, circleProductId: productId } });
}
