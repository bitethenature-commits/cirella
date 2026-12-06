/**
 * Un círculo de la luna vive en dos sitios: su página de venta (Product, para quien va a uno suelto) y su
 * publicación «Círculo de la luna» en la membresía de los círculos (MembershipPost.circleProductId), que es la
 * que da derecho a todos. Se edita una vez, en su estudio, y aquí se copia a la publicación.
 *
 * La membresía de los círculos es una membresía más (sale en «Mis membresías» y en la página de membresía,
 * junto a las otras), marcada con Product.moonCircle. No es un nivel de las otras: no las incluye ni la incluyen.
 */
import type { Prisma } from "@prisma/client";
import { circleEndsAt } from "./community-rules";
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
  } else if (tier) {
    await prisma.membershipPost.create({ data: { ...data, creatorId: i.creatorId, productId: tier.id, circleProductId: i.productId, publishedAt: circlePublishedAt(i.eventAt) } });
  }
  await scheduleCirclePosts(i.creatorId);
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
  await scheduleCirclePosts(creatorId);
}

/**
 * En el área de la membresía de los círculos se ven todos los círculos ya celebrados y solo los 2 próximos. Cada
 * círculo aparece cuando termina el que va dos antes que él (el 9 de diciembre termina y aparece el del 7 de enero):
 * su publicación se programa para ese momento (publishedAt), así que aparece sola, sin cron, y a esa hora sale el
 * aviso por email a las miembros como con cualquier publicación programada. Se recalcula al guardar, publicar o
 * borrar un círculo. Los ya celebrados no se tocan.
 */
export async function scheduleCirclePosts(creatorId: string, now = new Date()) {
  const tier = await circlesMembership(creatorId);
  if (!tier) return;
  const posts = await prisma.membershipPost.findMany({
    where: { productId: tier.id, kind: "CIRCULO_LUNAR", status: "PUBLISHED", eventAt: { not: null } },
    orderBy: [{ eventAt: "asc" }, { id: "asc" }],
    select: { id: true, eventAt: true, publishedAt: true, circleProductId: true },
  });
  const circleIds = posts.map((p) => p.circleProductId).filter((x): x is string => !!x);
  const durations = new Map(
    (await prisma.product.findMany({ where: { id: { in: circleIds } }, select: { id: true, durationMin: true } })).map((c) => [c.id, c.durationMin]),
  );
  const endOf = (p: (typeof posts)[number]) => circleEndsAt(p.eventAt!, p.circleProductId ? durations.get(p.circleProductId) : null);
  for (const [i, p] of posts.entries()) {
    if (!p.circleProductId || endOf(p) <= now) continue;
    const from = i >= 2 ? endOf(posts[i - 2]) : null;
    // Aún no le toca: se programa para cuando termine el de dos antes. Ya le toca: visible desde ahora (si no lo era).
    const next = from && from > now ? from : p.publishedAt > now ? now : null;
    if (next && next.getTime() !== p.publishedAt.getTime()) await prisma.membershipPost.update({ where: { id: p.id }, data: { publishedAt: next } });
  }
}
