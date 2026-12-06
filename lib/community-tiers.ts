import "server-only";
import { prisma } from "./db";
import { readTierEmblem, type TierEmblem } from "./tier-card";
import { ancestorsOf, descendantsOf, orderTiers } from "./tiers";

export type CommunityTier = {
  id: string;
  title: string;
  emoji: string | null;
  priceCents: number;
  status: string;
  /** La membresía de los círculos de la luna (no es un nivel de las otras; lib/circle-post.ts). */
  moonCircle: boolean;
  /** El icono que la dueña eligió para ella (Mi página › Hacerte miembro); sin elegir, el de su puesto. */
  emblem?: TierEmblem;
  level: number;
  /** Niveles de abajo que incluye (sus miembros leen también lo de esos niveles). */
  includes: string[];
  /** Niveles de arriba que lo incluyen (también leen lo que se publica en este). */
  includedBy: string[];
};

/**
 * Las membresías de una creadora (sin archivar), en su orden:
 * Primero la de los círculos de la luna, si la hay, y luego los niveles de abajo arriba: «Esencia» → «Plena» →
 * «Luna completa» (lib/tiers.ts).
 */
export async function communityTiers(creatorId: string): Promise<CommunityTier[]> {
  const [memberships, edges] = await Promise.all([
    prisma.product.findMany({
      where: { creatorId, type: "MEMBERSHIP", status: { not: "ARCHIVED" } },
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, emoji: true, priceCents: true, status: true, moonCircle: true, pageTexts: true },
    }),
    prisma.productInclusion.findMany({ where: { creatorId }, select: { productId: true, includedProductId: true } }),
  ]);
  const ids = new Set(memberships.map((m) => m.id));
  return orderTiers(memberships, edges).map(({ tier: { pageTexts, ...tier }, level }) => ({
    ...tier,
    emblem: readTierEmblem(pageTexts),
    level,
    includes: descendantsOf(edges, tier.id).filter((id) => ids.has(id)),
    includedBy: ancestorsOf(edges, tier.id).filter((id) => ids.has(id)),
  }));
}
