/**
 * Texto con formato contra Postgres (lib/rich-text.ts, lib/email/rich-html.ts).
 *   npm run test:rich-text     (con la BD sembrada: npm run db:reset)
 *
 *   · las columnas de formato se guardan por creadora (tenantDb) y lo de antes queda en NULL;
 *   · la lista pública de novedades da un extracto en texto plano de una publicación MD y el de
 *     siempre de una de antes;
 * Usa datos temporales de Cirella y deja la BD como estaba.
 */
import "./load-env";
import { prisma } from "../lib/db";
import { getPublicPostList } from "../lib/public";
import { tenantDb } from "../lib/tenant";

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "✓" : "✗"} ${name}${!ok && detail !== undefined ? ` → ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failures++;
}

const TAG = `formato-${Date.now()}`;

async function main() {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  const db = tenantDb(ana.id);
  const created: { posts: string[]; products: string[]; users: string[] } = { posts: [], products: [], users: [] };
  try {
    // ── Columnas ──
    const legacyRows = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM "Post" WHERE "bodyFormat" IS NOT NULL AND slug NOT IN ('october-eclipse', 'full-moon-letting-go', 'new-gene-keys-reading')`;
    check("las publicaciones de antes (salvo las de la demo con formato) siguen con formato NULL", Number(legacyRows[0].n) === 0, legacyRows);
    const seedMd = await prisma.post.findFirst({ where: { creatorId: ana.id, slug: "october-eclipse" } });
    check("la publicación de la demo «Eclipse de octubre» es MD", seedMd?.bodyFormat === "MD");

    const now = new Date();
    const md = await db.post.create({
      data: { creatorId: ana.id, slug: `${TAG}-md`, title: "Con formato", body: "## Subtítulo\n\n**Hola** _mundo_ y [enlace](https://x.es)", bodyFormat: "MD", status: "PUBLISHED", publishedAt: now },
    });
    const legacy = await db.post.create({
      data: { creatorId: ana.id, slug: `${TAG}-legacy`, title: "De antes", body: "**Hola** _mundo_ tal cual", status: "PUBLISHED", publishedAt: new Date(now.getTime() - 1000) },
    });
    created.posts.push(md.id, legacy.id);
    check("tenantDb guarda bodyFormat MD y deja NULL lo de antes", md.bodyFormat === "MD" && legacy.bodyFormat === null);

    const list = await getPublicPostList(ana.id, ana.timezone, 1);
    const mdCard = list.posts.find((x) => x.id === md.id);
    const legacyCard = list.posts.find((x) => x.id === legacy.id);
    check("extracto de una publicación MD: texto plano sin ** ni ##", mdCard?.excerpt === "Subtítulo Hola mundo y enlace", mdCard?.excerpt);
    check("extracto de una de antes: exactamente como siempre", legacyCard?.excerpt === "**Hola** _mundo_ tal cual", legacyCard?.excerpt);

    const course = await db.product.create({ data: { creatorId: ana.id, type: "COURSE", slug: `${TAG}-curso`, title: "Curso de prueba", priceCents: 0, descriptionFormat: "MD", description: "- uno" } });
    created.products.push(course.id);
    const mod = await db.courseModule.create({ data: { creatorId: ana.id, productId: course.id, title: "M1", sortOrder: 0 } });
    const lesson = await db.lesson.create({ data: { creatorId: ana.id, productId: course.id, moduleId: mod.id, title: "L1", kind: "TEXT", body: "## T", bodyFormat: "MD", sortOrder: 0 } });
    const legacyLesson = await db.lesson.create({ data: { creatorId: ana.id, productId: course.id, moduleId: mod.id, title: "L2", kind: "TEXT", body: "texto", sortOrder: 1 } });
    check("lecciones: MD y NULL", lesson.bodyFormat === "MD" && legacyLesson.bodyFormat === null);
    check("producto: descriptionFormat", course.descriptionFormat === "MD");
    const club = await db.product.create({ data: { creatorId: ana.id, type: "MEMBERSHIP", slug: `${TAG}-club`, title: "Club", priceCents: 900 } });
    created.products.push(club.id);
    const mp = await db.membershipPost.create({ data: { creatorId: ana.id, productId: club.id, title: "P", body: "**x**", bodyFormat: "MD" } });
    check("membresía: bodyFormat", mp.bodyFormat === "MD");

  } finally {
    await prisma.emailMessage.deleteMany({ where: { to: { startsWith: TAG } } });
    await prisma.customer.deleteMany({ where: { userId: { in: created.users } } });
    await prisma.user.deleteMany({ where: { id: { in: created.users } } });
    await prisma.post.deleteMany({ where: { id: { in: created.posts } } });
    await prisma.product.deleteMany({ where: { id: { in: created.products } } });
  }
  console.log(failures ? `\n${failures} comprobaciones fallidas` : "\nTodo bien ✓");
  await prisma.$disconnect();
  process.exit(failures ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
