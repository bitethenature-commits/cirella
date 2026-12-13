/**
 * Regalos de ejemplo (página Gifts de Cirella): un precio en cada tarjeta y sin el enlace de email de antes
 * (vacío: «Lo quiero» abre la carta en su página). Se puede repetir: `npx tsx prisma/demo-gift-prices.ts`.
 */
import "../scripts/load-env";
import { PrismaClient, type Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const PRICES: Record<string, string> = { "Calendarios lunares": "18 €", Manualidades: "desde 12 €", "Para regalar": "25 €" };

type Card = { title: string; price?: string; href?: string };
type Content = { blocks?: { kind: string; cards?: Card[] }[] };

function fix(c: Content | null): Content | null {
  if (!c?.blocks) return c;
  return {
    ...c,
    blocks: c.blocks.map((b) =>
      b.kind === "cards" && b.cards
        ? { ...b, cards: b.cards.map((card) => ({ ...card, price: card.price?.trim() || PRICES[card.title] || card.price, href: card.href && /^mailto:/i.test(card.href) ? undefined : card.href })) }
        : b,
    ),
  };
}

(async () => {
  const ana = await prisma.creator.findFirst({ where: { username: "ana" }, select: { id: true } });
  if (!ana) throw new Error("No encuentro la cuenta de Cirella.");
  const page = await prisma.sitePage.findFirst({ where: { creatorId: ana.id, slug: "gifts" }, select: { id: true, draft: true, published: true } });
  if (!page) return console.log("No hay página Gifts");
  await prisma.sitePage.update({
    where: { id: page.id },
    data: { draft: fix(page.draft as Content) as Prisma.InputJsonValue, ...(page.published ? { published: fix(page.published as Content) as Prisma.InputJsonValue } : {}) },
  });
  console.log("Regalos con precio:", Object.entries(PRICES).map(([k, v]) => `${k} ${v}`).join(", "));
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
