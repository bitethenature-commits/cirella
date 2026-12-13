/**
 * Fotos de ejemplo en la página de algunos círculos de la luna (Product.pageImageUrl): el próximo de luna llena, el
 * próximo de luna nueva y el último que ya pasó. Los demás se quedan sin foto, para ver los dos casos.
 * Se puede repetir: `npx tsx prisma/demo-circle-photos.ts`.
 */
import "../scripts/load-env";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

(async () => {
  const ana = await prisma.creator.findFirst({ where: { username: "ana" }, select: { id: true } });
  if (!ana) throw new Error("No encuentro la cuenta de Cirella.");
  const circles = await prisma.product.findMany({
    where: { creatorId: ana.id, type: "SESSION", moonCircle: true, status: { not: "ARCHIVED" } },
    orderBy: { eventStartAt: "asc" },
    select: { id: true, title: true, emoji: true, status: true, eventStartAt: true, pageImageUrl: true },
  });
  const now = Date.now();
  const coming = circles.filter((c) => c.status === "PUBLISHED" && c.eventStartAt && c.eventStartAt.getTime() > now);
  const past = circles.filter((c) => c.eventStartAt && c.eventStartAt.getTime() <= now);
  const full = coming.find((c) => c.emoji === "🌕" || /llena/i.test(c.title));
  const nueva = coming.find((c) => c.emoji === "🌑" || /nueva/i.test(c.title));
  const last = past.at(-1);
  const picks: [typeof full, string][] = [
    [full, "/demo/circulo-luna-llena.webp"],
    [nueva, "/demo/circulo-velas.webp"],
    [last, "/demo/circulo-bosque.webp"],
  ];
  for (const [c, src] of picks) {
    if (!c) continue;
    await prisma.product.update({ where: { id: c.id }, data: { pageImageUrl: src } });
    console.log(`Con foto: ${c.title} (${c.eventStartAt?.toISOString().slice(0, 10)})`);
  }
  for (const c of circles) if (!picks.some(([p]) => p?.id === c.id)) console.log(`Sin foto: ${c.title} (${c.eventStartAt?.toISOString().slice(0, 10)}, ${c.status})`);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
