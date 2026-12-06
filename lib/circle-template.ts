import "server-only";
import type { Prisma } from "@prisma/client";
import { circleTitle, readTitlePrefix } from "./circle-title";
import { prisma } from "./db";
import { moonCircleSky } from "./moon-circle-sky";
import { readMoonChoice, readOwnCircle, type MoonChoice } from "./product-texts";

/**
 * Lo que es igual en todos los círculos de la luna: su página (el texto breve, lo que incluye, las frases, los pasos,
 * el botón, la duración y el precio), lo de delante de su título, su texto y su botón en la membresía de los círculos
 * y sus opiniones. En cada círculo solo cambia lo suyo: cuándo es (día, hora, plazas, Zoom) y su luna.
 *
 * Al guardar un círculo, lo común se copia a todos los demás (también a los que ya existen) y el título de cada uno se
 * vuelve a escribir con su propia luna. Un círculo nuevo nace con lo común del último que se guardó.
 *
 * Un círculo puede ir «a su aire» (pageTexts.ownCircle): entonces lo suyo es solo suyo; ni se copia a los demás ni le
 * llega lo de los demás. Si vuelve a ir como todos, al guardar toma lo común.
 */

const SHARED_SELECT = {
  summary: true,
  description: true,
  descriptionFormat: true,
  priceCents: true,
  ctaLabel: true,
  durationMin: true,
  testimonials: true,
  pageTexts: true,
} as const;

type CircleRow = { id: string; pageTexts: Prisma.JsonValue; eventStartAt: Date | null };

/** La luna de un círculo: la elegida en su estudio o, si no, la de su fecha. */
export function circleMoon(c: { pageTexts: Prisma.JsonValue; eventStartAt: Date | null }): Pick<MoonChoice, "phase" | "sign"> | null {
  const chosen = readMoonChoice(c.pageTexts);
  if (chosen) return chosen;
  const sky = c.eventStartAt ? moonCircleSky(c.eventStartAt) : null;
  return sky ? { phase: sky.phase, sign: sky.sign } : null;
}

const asObject = (v: Prisma.JsonValue): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Las frases, los iconos, los pasos, el botón y lo de delante del título: lo común de su pageTexts (sin su luna). */
function sharedTexts(v: Prisma.JsonValue): Record<string, unknown> {
  const o = asObject(v);
  const out: Record<string, unknown> = {};
  for (const k of ["perks", "icons", "steps", "cardCta", "titlePrefix"]) if (o[k] !== undefined) out[k] = o[k];
  return out;
}

/** Copia lo común del círculo `fromId` a los círculos `targets` (y a sus publicaciones en la membresía de los círculos). */
async function copyShared(creatorId: string, fromId: string, targets: CircleRow[]) {
  const from = await prisma.product.findFirst({ where: { id: fromId, creatorId }, select: { ...SHARED_SELECT } });
  if (!from) return false;
  const post = await prisma.membershipPost.findFirst({ where: { circleProductId: fromId }, select: { body: true, joinLabel: true } });
  const prefix = readTitlePrefix(from.pageTexts);
  const texts = sharedTexts(from.pageTexts);
  for (const c of targets) {
    const title = circleTitle(prefix, circleMoon(c));
    await prisma.product.update({
      where: { id: c.id },
      data: {
        title,
        summary: from.summary,
        description: from.description,
        descriptionFormat: from.descriptionFormat,
        priceCents: from.priceCents,
        ctaLabel: from.ctaLabel,
        durationMin: from.durationMin,
        testimonials: (from.testimonials ?? []) as Prisma.InputJsonValue,
        pageTexts: { ...asObject(c.pageTexts), ...texts } as Prisma.InputJsonObject,
      },
    });
    await prisma.membershipPost.updateMany({
      where: { circleProductId: c.id },
      data: { title, ...(post ? { body: post.body, joinLabel: post.joinLabel } : {}) },
    });
  }
  return true;
}

/** Los círculos de la luna que van como todos (no a su aire), del más reciente al más antiguo. */
async function commonCircles(creatorId: string, exceptId?: string) {
  const rows = await prisma.product.findMany({
    where: { creatorId, type: "SESSION", moonCircle: true, status: { not: "ARCHIVED" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    orderBy: { updatedAt: "desc" },
    select: { id: true, pageTexts: true, eventStartAt: true },
  });
  return rows.filter((c) => !readOwnCircle(c.pageTexts));
}

/**
 * Copia lo común del círculo `fromId` a todos los demás círculos de la luna de la creadora que van como todos. Si
 * `fromId` va a su aire, no copia nada. Devuelve los que ha cambiado.
 */
export async function applyCircleTemplate(creatorId: string, fromId: string): Promise<string[]> {
  const from = await prisma.product.findFirst({ where: { id: fromId, creatorId }, select: { pageTexts: true } });
  if (!from || readOwnCircle(from.pageTexts)) return [];
  const others = await commonCircles(creatorId, fromId);
  await copyShared(creatorId, fromId, others);
  return others.map((c) => c.id);
}

/**
 * Un círculo que iba a su aire y vuelve a ir como todos: toma lo común del último círculo que va como todos. Si no
 * hay ninguno, devuelve false (lo suyo pasa a ser lo común).
 */
export async function joinCircleTemplate(creatorId: string, id: string): Promise<boolean> {
  const [source] = await commonCircles(creatorId, id);
  const self = await prisma.product.findFirst({ where: { id, creatorId }, select: { id: true, pageTexts: true, eventStartAt: true } });
  if (!source || !self) return false;
  return copyShared(creatorId, source.id, [self]);
}

/** Lo común para un círculo nuevo: el del último círculo que va como todos (o null si no hay ninguno). */
export async function circleTemplate(creatorId: string, exceptId?: string) {
  const [common] = await commonCircles(creatorId, exceptId);
  const last = common ? await prisma.product.findFirst({ where: { id: common.id, creatorId }, select: { id: true, ...SHARED_SELECT } }) : null;
  if (!last) return null;
  const post = await prisma.membershipPost.findFirst({ where: { circleProductId: last.id }, select: { body: true, joinLabel: true } });
  return {
    product: {
      title: readTitlePrefix(last.pageTexts),
      summary: last.summary,
      description: last.description,
      descriptionFormat: last.descriptionFormat,
      priceCents: last.priceCents,
      ctaLabel: last.ctaLabel,
      durationMin: last.durationMin,
      testimonials: (last.testimonials ?? []) as Prisma.InputJsonValue,
      pageTexts: sharedTexts(last.pageTexts) as Prisma.InputJsonObject,
    },
    post: post ? { body: post.body, joinLabel: post.joinLabel } : null,
  };
}
