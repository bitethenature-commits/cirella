import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Flash } from "@/components/ui/flash";
import { requireCreator } from "@/lib/auth";
import { listCreatorVideos } from "@/lib/captions";
import { CAPTION_LABEL, CAPTION_LANGS, isCaptionLang, readCues, readyLangs, shortStamp } from "@/lib/captions-rules";
import { prisma } from "@/lib/db";
import { translationEnabled } from "@/lib/i18n/translate-ai";
import { isPersonalMode } from "@/lib/site-mode";
import { Badge, PageHeader } from "../../../ui";
import { retranslateCaptionAction, saveCuesAction } from "../actions";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Corregir subtítulos") };
}

const FLASH: Record<string, string> = {
  guardado: "Guardado: ya salen así en el vídeo.",
  "sin-cambios": "No habías cambiado nada.",
};

/**
 * Corregir los subtítulos de un vídeo, idioma a idioma: cada trozo con su momento. Si se corrige el original
 * (el idioma en que habla), «Traducir otra vez desde el original» rehace los otros dos.
 */
export default async function CaptionEditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ l?: string; ok?: string }> }) {
  if (!isPersonalMode()) notFound();
  const { creator } = await requireCreator();
  const { id } = await params;
  const sp = await searchParams;
  const row = await prisma.videoCaption.findFirst({ where: { id, creatorId: creator.id } });
  if (!row) notFound();
  const cues = readCues(row.cues);
  const ready = readyLangs(cues);
  const source = isCaptionLang(row.lang) ? row.lang : null;
  const lang = isCaptionLang(sp.l) && ready.includes(sp.l) ? sp.l : (source ?? ready[0]);
  if (!lang) notFound();
  const video = (await listCreatorVideos(creator.id)).find((v) => v.key === row.videoKey);
  const t = await getT();

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Corregir subtítulos"
        actions={
          <Link href="/panel/traducciones/subtitulos" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-4 w-4" />{" "}<Tr s={"Todos los vídeos"} />
          </Link>
        }
      />
      <Flash ok={sp.ok ? FLASH[sp.ok] : null} />

      <h2 className="mb-1 text-lg font-semibold">{video?.name ?? <Tr s={"Vídeo"} />}</h2>
      <p className="mb-5 text-sm text-muted">
        <Tr s={"Cada línea es lo que sale en pantalla en ese momento. Corrige lo que haga falta y guarda."} />
        {source && (
          <>
            {" "}
            <Tr s={"Si corriges el original, pulsa después «Traducir otra vez desde el original» para que los otros idiomas lo recojan."} />
          </>
        )}
      </p>

      <nav aria-label={t("Idioma")} className="mb-5 flex flex-wrap gap-2">
        {CAPTION_LANGS.filter((l) => ready.includes(l)).map((l) => (
          <Link
            key={l}
            href={`/panel/traducciones/subtitulos/${row.id}?l=${l}`}
            aria-current={lang === l ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition ${lang === l ? "border-gold bg-gold/15 font-semibold" : "border-line hover:border-gold/60"}`}
          >
            {CAPTION_LABEL[l]}
            {l === source && <Badge tone="dark"><Tr s={"Original"} /></Badge>}
          </Link>
        ))}
      </nav>

      <form action={saveCuesAction} className="card">
        <input type="hidden" name="id" value={row.id} />
        <input type="hidden" name="l" value={lang} />
        <ol className="divide-y divide-line">
          {cues.map((c, i) => (
            <li key={i} className="flex items-start gap-3 px-4 py-2.5">
              <span className="w-24 shrink-0 pt-2 font-mono text-xs text-muted">
                {shortStamp(c.s)} – {shortStamp(c.e)}
              </span>
              <div className="min-w-0 flex-1">
                <textarea name={`c${i}`} defaultValue={c[lang]} rows={2} lang={lang} maxLength={300} aria-label={`${shortStamp(c.s)}`} className="input w-full resize-y text-sm" />
                {lang !== source && source && <p className="mt-1 text-xs text-muted">{c[source]}</p>}
              </div>
            </li>
          ))}
        </ol>
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3 backdrop-blur" style={{ background: "color-mix(in oklab, var(--c-bg) 88%, transparent)" }}>
          {source && (
            <button formAction={retranslateCaptionAction} className="btn btn-outline btn-sm" disabled={!translationEnabled()} title={t("Los otros idiomas se traducen de nuevo desde el original (se pierde lo corregido en ellos)")}>
              <RefreshCw className="h-4 w-4" />{" "}<Tr s={"Traducir otra vez desde el original"} />
            </button>
          )}
          <button className="btn btn-primary btn-sm"><Tr s={"Guardar"} /></button>
        </div>
      </form>
    </div>
  );
}
