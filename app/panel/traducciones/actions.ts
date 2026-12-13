"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { exactEntry } from "@/lib/i18n/dict";
import { LANGS, syncTranslations } from "@/lib/i18n/content";

const back = (q: string, id?: string) => redirect(`/panel/traducciones?${q}${id ? `#t-${id}` : ""}`);

const saveSchema = z.object({ id: z.string().min(1).max(40), de: z.string().max(20000).optional(), en: z.string().max(20000).optional(), es: z.string().max(20000).optional() });

/**
 * Guardar sus correcciones de un texto: lo que cambia queda «corregido a mano» y manda sobre el diccionario (mientras
 * el original sea el mismo). Un idioma que se deja vacío vuelve a salir como en el diccionario de sus textos.
 */
export async function saveTranslationAction(form: FormData) {
  const { creator } = await requireCreator();
  const d = saveSchema.parse(Object.fromEntries(form));
  const row = await prisma.textTranslation.findFirst({ where: { id: d.id, creatorId: creator.id } });
  if (!row) back("error=no-existe");
  // Sus textos se escriben en español (el diccionario va del español a los otros dos).
  const lang = row!.lang ?? "es";
  const manual = new Set(row!.manual);
  const data: { lang: string; de?: string | null; en?: string | null; es?: string | null; manual?: string[]; status: string } = { lang, status: "DONE" };
  let changed = false;
  for (const l of LANGS) {
    const v = d[l];
    if (v === undefined) continue;
    const next = v.replace(/\r\n/g, "\n").trim();
    const source = row!.source.trim();
    if (l === lang) {
      // Su propio idioma (el español): lo corregido aquí sale en la web en vez del original. Vacío o igual que el
      // original, vuelve a salir el original. Las traducciones siguen siendo las del original.
      const current = manual.has(l) && row![l] ? row![l]! : source;
      if (next === current) continue;
      changed = true;
      if (!next || next === source) {
        manual.delete(l);
        data[l] = source;
      } else {
        manual.add(l);
        data[l] = next;
      }
      continue;
    }
    // Lo que se ve ahora: lo corregido aquí o, si no, el diccionario de sus textos.
    const current = row![l] || (l === "es" ? "" : (exactEntry(l, source) ?? ""));
    if (next === current) continue;
    changed = true;
    if (!next) {
      manual.delete(l);
      data[l] = null;
    } else {
      manual.add(l);
      data[l] = next;
    }
  }
  if (!changed) back("ok=sin-cambios", row!.id);
  data.manual = [...manual];
  await prisma.textTranslation.update({ where: { id: row!.id }, data });
  revalidatePath("/", "layout");
  back("ok=guardado", row!.id);
}

// ─── Traducir en el chat con Claude Code: copiar lo que falta ───

/** Lo que cabe en una copia: lo bastante poco para que el chat lo traduzca de una vez. */
const COPY_MAX_ITEMS = 120;
const COPY_MAX_CHARS = 30_000;

const CHAT_PROMPT = `Traduce estos textos nuevos de mi web Cirella al alemán y al inglés y añádelos al diccionario de mis textos (lib/i18n/dict/contenido.ts), con el texto en español tal cual como clave. Cálido y natural, como lo escribiría yo, y de tú ("du" en alemán). No traduzcas enlaces, emails ni lo que va entre llaves, y deja las **negritas**, las listas y los saltos de línea como están. "Human Design" y "Gene Keys" se quedan en inglés. Después súbelo a GitHub.`;

/** ¿Ya tiene traducción? (guardada en la web o en el diccionario de sus textos). */
function translated(r: { source: string; lang: string | null; de: string | null; en: string | null }) {
  if (r.lang && r.de && r.en) return true;
  const s = r.source.trim();
  return exactEntry("de", s) !== null && exactEntry("en", s) !== null;
}

/**
 * «Copiar lo que falta»: apunta sus textos nuevos y devuelve los que aún no tienen traducción, con las
 * instrucciones para el chat delante. Como mucho una tanda (`more`: quedan más para otra copia).
 */
export async function exportPendingAction(): Promise<{ text: string; count: number; more: boolean }> {
  const { creator } = await requireCreator();
  await syncTranslations(creator.id);
  const rows = await prisma.textTranslation.findMany({
    where: { creatorId: creator.id },
    orderBy: { createdAt: "asc" },
    select: { source: true, lang: true, de: true, en: true },
  });
  const missing = rows.filter((r) => !translated(r));
  const items: string[] = [];
  let chars = 0;
  for (const r of missing) {
    if (items.length >= COPY_MAX_ITEMS || (items.length && chars + r.source.length > COPY_MAX_CHARS)) break;
    items.push(r.source.trim());
    chars += r.source.length;
  }
  if (!items.length) return { text: "", count: 0, more: false };
  return { text: `${CHAT_PROMPT}\n\n\`\`\`json\n${JSON.stringify(items, null, 1)}\n\`\`\``, count: items.length, more: missing.length > items.length };
}
