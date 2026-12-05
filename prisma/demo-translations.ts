/**
 * Las traducciones al alemán y al inglés de los textos de Cirella (hechas a mano), para que cualquier ordenador
 * las tenga sin la API de traducción: prisma/demo-translations.json, con el texto original y sus traducciones.
 * Apunta las que falten y completa las que no estén traducidas; lo corregido a mano en el panel (`manual`) no se
 * toca. Se llama desde el seed y también se puede ejecutar sola: `npx tsx prisma/demo-translations.ts`.
 */
import "../scripts/load-env";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

type Entry = { source: string; lang: string | null; de: string | null; en: string | null; manual?: string[] };

/** Igual que hashText (lib/i18n/content.ts): el original sin espacios a los lados. */
const hashOf = (s: string) => createHash("sha256").update(s.trim()).digest("hex");

export async function seedTranslations(prisma: PrismaClient, creatorId: string) {
  const entries: Entry[] = JSON.parse(readFileSync(path.join(process.cwd(), "prisma", "demo-translations.json"), "utf8"));
  const existing = new Map(
    (await prisma.textTranslation.findMany({ where: { creatorId }, select: { id: true, hash: true, manual: true } })).map((r) => [r.hash, r]),
  );
  let created = 0;
  let updated = 0;
  for (const e of entries) {
    const source = e.source.trim();
    const hash = hashOf(source);
    const values = { de: e.de, en: e.en, es: e.lang === "es" ? source : null };
    const row = existing.get(hash);
    if (!row) {
      await prisma.textTranslation.create({ data: { creatorId, hash, source, lang: e.lang, ...values, manual: e.manual ?? [], status: "DONE" } });
      created++;
      continue;
    }
    // Lo que ella corrigió a mano en el panel se queda como está.
    const keep = new Set(row.manual);
    const data: Record<string, unknown> = { lang: e.lang, status: "DONE", error: null };
    for (const l of ["de", "en", "es"] as const) if (!keep.has(l) && values[l]) data[l] = values[l];
    await prisma.textTranslation.update({ where: { id: row.id }, data });
    updated++;
  }
  return { created, updated };
}

// Sola: `npx tsx prisma/demo-translations.ts` (para la web de «ana»).
if (process.argv[1] && /demo-translations\.ts$/.test(process.argv[1])) {
  const prisma = new PrismaClient();
  (async () => {
    const ana = await prisma.creator.findUnique({ where: { username: "ana" }, select: { id: true } });
    if (!ana) throw new Error("No existe la creadora «ana»: prepara antes la base de datos (npm run setup).");
    const r = await seedTranslations(prisma, ana.id);
    console.log(`✓ Traducciones: ${r.created} nuevas y ${r.updated} puestas al día.`);
  })()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
