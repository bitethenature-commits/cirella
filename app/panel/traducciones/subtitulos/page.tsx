import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Captions, Loader2, PencilLine, RefreshCw, Trash2 } from "lucide-react";
import { Flash } from "@/components/ui/flash";
import { requireCreator } from "@/lib/auth";
import { captionsEnabled, listCreatorVideos } from "@/lib/captions";
import { CAPTION_LABEL, isCaptionLang, readCues, readyLangs } from "@/lib/captions-rules";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { translationEnabled } from "@/lib/i18n/translate-ai";
import { isPersonalMode } from "@/lib/site-mode";
import { Badge, PageHeader } from "../../ui";
import { createCaptionAction, deleteCaptionAction, retryCaptionAction } from "./actions";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Subtítulos de los vídeos") };
}

const FLASH: Record<string, string> = {
  "en-cola": "Hecho. En unos minutos empieza a escuchar el vídeo; según lo largo que sea, los subtítulos tardan de unos minutos a una hora.",
  traduciendo: "Traduciendo otra vez desde el original. En unos minutos lo tienes.",
  borrados: "Subtítulos borrados.",
};

/** El orden de los grupos. */
const PLACES = ["Cursos", "Membresía", "Productos", "Portal de Noticias", "Páginas", "Actualidades"];

/**
 * Traducciones › Subtítulos: todos sus vídeos subidos, con sus subtítulos (lib/captions.ts). Los nuevos se
 * hacen solos al subirlos; los de antes, con «Crear subtítulos». Solo en la web personal.
 */
export default async function CaptionsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  if (!isPersonalMode()) notFound();
  const { creator } = await requireCreator();
  const sp = await searchParams;
  const t = await getT();
  const enabled = captionsEnabled();
  const noKey = !env().ASSEMBLYAI_API_KEY?.trim();

  const [videos, rows] = await Promise.all([listCreatorVideos(creator.id), prisma.videoCaption.findMany({ where: { creatorId: creator.id } })]);
  const byKey = new Map(rows.map((r) => [r.videoKey, r]));
  const groups = new Map<string, typeof videos>();
  for (const v of videos) groups.set(v.place, [...(groups.get(v.place) ?? []), v]);
  const ordered = [...groups].sort(([a], [b]) => PLACES.indexOf(a) - PLACES.indexOf(b));

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Subtítulos de los vídeos"
        actions={
          <Link href="/panel/traducciones" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-4 w-4" />{" "}<Tr s={"Traducciones"} />
          </Link>
        }
      />
      <Flash ok={sp.ok ? FLASH[sp.ok] : null} error={sp.error ? "Ese vídeo ya no existe." : null} />

      {noKey && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-gold/50 bg-gold/10 px-4 py-3.5 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
          <p>
            <strong><Tr s={"Falta la clave de AssemblyAI."} /></strong>{" "}<Tr s={"Es el servicio que escucha tus vídeos y escribe lo que dices (con servidores en Europa). Crea una cuenta en assemblyai.com y pon su clave como"} />{" "}<code>ASSEMBLYAI_API_KEY</code>{" "}<Tr s={"en las variables del hosting. Mientras tanto, los vídeos se ven sin subtítulos."} />
          </p>
        </div>
      )}
      {!translationEnabled() && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-gold/50 bg-gold/10 px-4 py-3.5 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
          <p>
            <strong><Tr s={"Falta la clave de Claude."} /></strong>{" "}<Tr s={"Sin"} />{" "}<code>ANTHROPIC_API_KEY</code>{" "}<Tr s={"los subtítulos salen solo en el idioma en que hablas, sin traducir."} />
          </p>
        </div>
      )}

      <p className="mb-6 text-sm text-muted">
        <Tr s={"Una IA escucha cada vídeo y escribe lo que dices, y Claude lo traduce a los otros dos idiomas. Los vídeos nuevos los hace solos al subirlos. En los que ya tenías, pulsa «Crear subtítulos». Quien ve un vídeo con la web en otro idioma los ve encendidos en el suyo, y cualquiera los puede encender o apagar en el reproductor."} />
      </p>

      {videos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted"><Tr s={"Aún no has subido ningún vídeo."} /></p>
      ) : (
        <div className="space-y-4">
          {ordered.map(([place, list]) => (
            <section key={place} className="card">
              <h2 className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-3 font-semibold">
                <Tr s={place} />
                <span className="text-sm font-normal text-muted">
                  {list.length} <Tr s={list.length === 1 ? "vídeo" : "vídeos"} />
                </span>
              </h2>
              <ul className="divide-y divide-line">
                {list.map((v) => {
                  const row = byKey.get(v.key);
                  const langs = row ? readyLangs(readCues(row.cues)) : [];
                  const working = row && (row.status === "PENDING" || row.status === "SENT" || row.status === "TRANSLATING");
                  return (
                    <li key={v.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
                      <div className="min-w-0 flex-1">
                        <Link href={v.href} className="block truncate text-sm font-medium hover:underline">{v.name}</Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          {!row && <Badge><Tr s={"Sin subtítulos"} /></Badge>}
                          {row?.status === "READY" && <Badge tone="success"><Tr s={"Listos"} /></Badge>}
                          {row?.status === "FAILED" && <Badge tone="danger"><Tr s={"No se pudieron crear"} /></Badge>}
                          {working && (
                            <span className="inline-flex items-center gap-1">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                              <Tr s={row.status === "PENDING" ? "En cola" : row.status === "SENT" ? "Escuchando el vídeo…" : "Traduciendo…"} />
                            </span>
                          )}
                          {row && isCaptionLang(row.lang) && (
                            <span>
                              <Tr s={"Hablas en"} /> {CAPTION_LABEL[row.lang]}
                            </span>
                          )}
                          {langs.length > 0 && <span>· {langs.map((l) => CAPTION_LABEL[l]).join(", ")}</span>}
                        </div>
                        {row?.error && <p className="mt-1 text-xs text-[#9a3a2e]"><Tr s={row.error} /></p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {!row && (
                          <form action={createCaptionAction}>
                            <input type="hidden" name="key" value={v.key} />
                            <button className="btn btn-primary btn-sm" disabled={!enabled}>
                              <Captions className="h-4 w-4" />{" "}<Tr s={"Crear subtítulos"} />
                            </button>
                          </form>
                        )}
                        {row && langs.length > 0 && (
                          <Link href={`/panel/traducciones/subtitulos/${row.id}`} className="btn btn-outline btn-sm">
                            <PencilLine className="h-4 w-4" />{" "}<Tr s={"Corregir"} />
                          </Link>
                        )}
                        {row?.status === "FAILED" && (
                          <form action={retryCaptionAction}>
                            <input type="hidden" name="id" value={row.id} />
                            <button className="btn btn-outline btn-sm" disabled={!enabled}>
                              <RefreshCw className="h-4 w-4" />{" "}<Tr s={"Reintentar"} />
                            </button>
                          </form>
                        )}
                        {row && !working && (
                          <form action={deleteCaptionAction}>
                            <input type="hidden" name="id" value={row.id} />
                            <button className="btn btn-ghost btn-sm" aria-label={t("Borrar los subtítulos")} title={t("Borrar los subtítulos")}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
