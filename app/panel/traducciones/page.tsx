import type { Metadata } from "next";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Flash } from "@/components/ui/flash";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { collectCreatorTexts, hashText, LANGS, type Lang } from "@/lib/i18n/content";
import { exactEntry } from "@/lib/i18n/dict";
import { fromGerman, pendingFromGerman } from "@/lib/i18n/from-german";
import { Badge, PageHeader } from "../ui";
import { saveTranslationAction } from "./actions";
import { ChatTranslate } from "./chat-translate";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Traducciones") };
}

const LANG_NAME: Record<Lang, string> = { de: "Alemán", en: "Inglés", es: "Español" };

const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "pendientes", label: "Por traducir" },
  { key: "corregidos", label: "Corregidos a mano" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

const FLASH: Record<string, string> = {
  guardado: "Corrección guardada: ya sale así en la web.",
  "sin-cambios": "No habías cambiado nada.",
};

/** Alto del cuadro según lo largo del texto. */
const rowsFor = (s: string) => Math.min(14, Math.max(2, Math.ceil(s.length / 70) + (s.match(/\n/g)?.length ?? 0)));

/**
 * «Traducciones» (junto a Actualidades y Ofertas): todos sus textos de la web pública en alemán, inglés y español,
 * agrupados por dónde salen. Se traducen en el chat con Claude Code («Copiar lo que falta»), que los añade al
 * diccionario de sus textos (lib/i18n/dict/contenido.ts) y los sube a GitHub; aquí se corrigen. El original no se
 * cambia aquí: se cambia donde lo escribió y vuelve a salir como «Por traducir».
 */
export default async function TranslationsPage({ searchParams }: { searchParams: Promise<{ f?: string; ok?: string; error?: string }> }) {
  const { creator } = await requireCreator();
  const sp = await searchParams;
  const filter: Filter = FILTERS.some((f) => f.key === sp.f) ? (sp.f as Filter) : "todos";

  const [texts, rows] = await Promise.all([
    collectCreatorTexts(creator.id),
    prisma.textTranslation.findMany({ where: { creatorId: creator.id } }),
  ]);
  const byHash = new Map(rows.map((r) => [r.hash, r]));

  // Cada texto una vez, en el primer sitio donde sale.
  type Item = { text: string; place: string; row: (typeof rows)[number] | null };
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const t of texts) {
    const h = hashText(t.text);
    if (seen.has(h)) continue;
    seen.add(h);
    items.push({ text: t.text, place: t.place, row: byHash.get(h) ?? null });
  }
  // Traducido: guardado en la web (corregido aquí) o en el diccionario de sus textos.
  const inDict = (s: string) => exactEntry("de", s.trim()) !== null && exactEntry("en", s.trim()) !== null;
  // También lo que cambió en alemán y aún no se ha traducido desde ese alemán (lib/i18n/from-german.ts).
  const fromDe = (i: Item) => !!i.row && pendingFromGerman(i.row);
  const pending = (i: Item) => (!(i.row?.lang && i.row.de && i.row.en) && !inDict(i.text)) || fromDe(i);
  const manual = (i: Item) => !!i.row?.manual.length;
  const counts = { todos: items.length, pendientes: items.filter(pending).length, corregidos: items.filter(manual).length };
  const shown = items.filter((i) => (filter === "pendientes" ? pending(i) : filter === "corregidos" ? manual(i) : true));

  const groups = new Map<string, Item[]>();
  for (const i of shown) groups.set(i.place, [...(groups.get(i.place) ?? []), i]);
  const flash = sp.ok ? FLASH[sp.ok] : null;

  return (
    <div className="max-w-5xl">
      <PageHeader title="Traducciones" />
      <Flash ok={flash} error={sp.error ? "Ese texto ya no existe." : null} />

      <p className="mb-5 text-sm text-muted"><Tr s={"Escribe tus textos en español. Para traducirlos, pulsa «Copiar lo que falta» y pégalo en el chat con Claude Code: los traduce al alemán y al inglés y los sube a GitHub, y al actualizarse la web salen traducidos. Aquí puedes corregir cualquier texto, también el español: tu corrección se guarda al momento y es la que sale en la web. Si un texto lleva formato (negritas, enlaces, listas), deja sus marcas como están."} /></p>

      <ChatTranslate />

      <nav aria-label="Filtrar" className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "todos" ? "/panel/traducciones" : `/panel/traducciones?f=${f.key}`}
            aria-current={filter === f.key ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition ${
              filter === f.key ? "border-gold bg-gold/15 font-semibold" : "border-line hover:border-gold/60"
            }`}
          >
            <Tr s={f.label} /> <span className="text-muted">{counts[f.key]}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
          {items.length === 0 ? <Tr s={"Aún no hay textos tuyos en la web."} /> : <Tr s={"No hay nada aquí."} />}
        </p>
      ) : (
        <div className="space-y-4">
          {[...groups].map(([place, list]) => (
            <details key={place} className="card group" open={groups.size <= 3}>
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold">
                <span className="min-w-0 truncate"><Tr s={place} /></span>
                <span className="shrink-0 text-sm font-normal text-muted">
                  {list.length} <Tr s={list.length === 1 ? "texto" : "textos"} />
                </span>
              </summary>
              <ul className="divide-y divide-line border-t border-line">
                {list.map((i) => (
                  <TextRow key={i.row?.id ?? hashText(i.text)} item={i} pending={pending(i)} fromDe={fromDe(i)} />
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

async function TextRow({
  item,
  pending,
  fromDe,
}: {
  item: { text: string; row: { id: string; source: string; lang: string | null; de: string | null; en: string | null; es: string | null; manual: string[] } | null };
  pending: boolean;
  /** Cambió el alemán y falta traducirlo desde él al español y al inglés. */
  fromDe: boolean;
}) {
  const { row, text } = item;
  // Sus textos se escriben en español; las traducciones, lo corregido aquí o, si no, el diccionario de sus textos.
  const lang = (row?.lang as Lang | null | undefined) ?? "es";
  // Lo traducido desde el alemán que ella escribió va antes que lo de siempre (lo corregido a mano, antes que todo).
  const german = (l: Lang) => (row && l !== "de" && !row.manual.includes(l) ? fromGerman(row, l) : null);
  const value = (l: Lang) =>
    german(l) ?? (l === lang ? (row?.manual.includes(l) && row[l] ? row[l]! : text) : row?.[l] || (l === "es" ? "" : (exactEntry(l, text.trim()) ?? "")));
  return (
    <li id={row ? `t-${row.id}` : undefined} className="scroll-mt-24 px-4 py-4">
      {/* El original, tal cual lo escribió */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone="dark"><Tr s={"Original"} />{` · ${LANG_NAME[lang]}`}</Badge>
        {pending && (
          <span className="inline-flex items-center gap-1 text-xs text-muted">
            <Loader2 className="h-3.5 w-3.5" aria-hidden /> <Tr s={fromDe ? "Pendiente: traducir desde el alemán" : "Por traducir"} />
          </span>
        )}
      </div>
      <p className="mb-3 whitespace-pre-line break-words rounded-xl bg-sand/40 px-3 py-2 text-sm"><Tr s={text} /></p>

      {row && (
        <form action={saveTranslationAction}>
          <input type="hidden" name="id" value={row.id} />
          <div className="grid gap-3 md:grid-cols-3">
            {[lang, ...LANGS.filter((l) => l !== lang)].map((l) => (
              <label key={l} className="block text-sm">
                <span className="mb-1 flex items-center gap-2 font-medium">
                  <Tr s={LANG_NAME[l]} />
                  {row.manual.includes(l) && <Badge tone="success"><Tr s={"Corregido a mano"} /></Badge>}
                </span>
                <textarea name={l} defaultValue={value(l)} rows={rowsFor(value(l) || text)} lang={l} className="input w-full resize-y text-sm" />
              </label>
            ))}
          </div>
          <div className="mt-3 flex justify-end">
            <button className="btn btn-primary btn-sm"><Tr s={"Guardar"} /></button>
          </div>
        </form>
      )}
    </li>
  );
}
