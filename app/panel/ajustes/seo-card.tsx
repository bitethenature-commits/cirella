"use client";
/* eslint-disable @next/next/no-img-element -- vistas previas pequeñas de sus propias imágenes */

import { ImagePlus, Loader2, Search, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { uploadImageInfo } from "@/components/ui/image-upload";
import { Tr, useT } from "@/lib/i18n/client-panel";
import { updateSeo } from "./actions";

/**
 * Ajustes › Google y redes: el título y la descripción para Google, el favicon y la imagen al compartir el enlace, con
 * cómo se ven (en Google y en un mensaje). Sin favicon ni imagen propios salen los de siempre (`current`: su logo en
 * la web personal o los que se generan con su diseño), los mismos que sirve la web (lib/brand-asset.ts).
 */
export function SeoCard({
  defaults,
  fallbackTitle,
  fallbackDescription,
  current,
  host,
  personal,
}: {
  defaults: { seoTitle: string; seoDescription: string; faviconUrl: string; ogImageUrl: string };
  fallbackTitle: string;
  fallbackDescription: string;
  current: { favicon: string; og: string };
  host: string;
  personal: boolean;
}) {
  const t = useT();
  const [title, setTitle] = useState(defaults.seoTitle);
  const [description, setDescription] = useState(defaults.seoDescription);
  const [favicon, setFavicon] = useState(defaults.faviconUrl);
  const [og, setOg] = useState(defaults.ogImageUrl);
  // Lo que sale ahora sin imagen propia (con la versión, para no ver la de antes guardada en el navegador).
  const faviconSrc = favicon || current.favicon;
  const ogSrc = og || current.og;
  const shownTitle = title.trim() || fallbackTitle;
  const shownDescription = description.trim() || fallbackDescription;
  const none = personal ? "Sin imagen propia sale tu logo." : "Sin imagen propia se genera con tu diseño.";

  return (
    <form id="google" action={updateSeo} className="card scroll-mt-20 space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><Search className="h-4 w-4" />{" "}<Tr s={"Google y redes"} /></h2>
        <p className="mt-1 text-sm text-muted"><Tr s={"Cómo sale tu web en Google, en la pestaña del navegador y al compartir el enlace (WhatsApp, Instagram, Facebook…)."} /></p>
      </div>
      <input type="hidden" name="faviconUrl" value={favicon} />
      <input type="hidden" name="ogImageUrl" value={og} />

      <div>
        <label htmlFor="seo-title" className="field-label flex items-baseline justify-between gap-2">
          <Tr s={"Título para Google"} />
          <span className={`text-xs font-normal ${title.length > 60 ? "text-[#b4532a]" : "text-muted"}`}>{title.length}/70</span>
        </label>
        <input id="seo-title" name="seoTitle" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={70} className="input" placeholder={fallbackTitle} />
        <p className="field-hint"><Tr s={"Hasta 60 caracteres se ve entero. Vacío: sale tu nombre y tu frase."} /></p>
      </div>
      <div>
        <label htmlFor="seo-description" className="field-label flex items-baseline justify-between gap-2">
          <Tr s={"Descripción"} />
          <span className={`text-xs font-normal ${description.length > 150 ? "text-[#b4532a]" : "text-muted"}`}>{description.length}/160</span>
        </label>
        <textarea id="seo-description" name="seoDescription" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={160} rows={3} className="input" placeholder={fallbackDescription || t("Una frase que resuma lo que ofreces.")} />
        <p className="field-hint"><Tr s={"Una o dos frases que resuman lo que ofreces. Vacía: sale el texto de tu presentación."} /></p>
      </div>

      <div className="grid gap-5 sm:grid-cols-[11rem_1fr]">
        <ImagePick
          label="Favicon"
          hint={`${t("Cuadrada, de al menos 180 × 180 px. Es el icono de la pestaña y el del móvil.")} ${t(none)}`}
          value={favicon}
          onChange={setFavicon}
          preview={<img src={faviconSrc} alt="" className="h-full w-full object-cover" />}
          box="aspect-square w-32"
        />
        <ImagePick
          label="Imagen al compartir"
          hint={`${t("Mejor de 1200 × 630 px. Si tiene otra forma, sale entera sobre un fondo borroso de ella misma.")} ${t(none)}`}
          value={og}
          onChange={setOg}
          preview={<OgPreview src={ogSrc} />}
          box="aspect-[1200/630] w-full"
        />
      </div>

      <div className="space-y-3">
        <p className="field-label"><Tr s={"Así se ve"} /></p>
        <div className="grid gap-3 lg:grid-cols-2">
          {/* En Google. */}
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="mb-2 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted">Google</p>
            <div className="flex items-center gap-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-[#f1f3f4]">
                <img src={faviconSrc} alt="" className="h-[18px] w-[18px] rounded-sm object-cover" />
              </span>
              <span className="min-w-0 text-xs leading-tight">
                <span className="block truncate text-[#202124]">{fallbackTitle.split(" · ")[0]}</span>
                <span className="block truncate text-[#4d5156]">https://{host}</span>
              </span>
            </div>
            <p className="mt-2 line-clamp-1 text-[1.05rem] leading-snug text-[#1a0dab]">{shownTitle}</p>
            <p className="mt-1 line-clamp-2 text-[0.8rem] leading-relaxed text-[#4d5156]">{shownDescription}</p>
          </div>
          {/* En un mensaje (WhatsApp, Facebook…). */}
          <div className="rounded-2xl border border-line bg-[#e7f5e9] p-3">
            <p className="mb-2 px-1 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted"><Tr s={"Al compartir el enlace"} /></p>
            <div className="overflow-hidden rounded-xl bg-white shadow-sm">
              <div className="aspect-[1200/630] w-full overflow-hidden"><OgPreview src={ogSrc} /></div>
              <div className="space-y-0.5 px-3 py-2.5">
                <p className="line-clamp-1 text-sm font-semibold text-[#111b21]">{shownTitle}</p>
                <p className="line-clamp-2 text-xs text-[#667781]">{shownDescription}</p>
                <p className="text-[0.7rem] text-[#8696a0]">{host}</p>
              </div>
            </div>
          </div>
        </div>
        <p className="field-hint"><Tr s={"Las redes guardan la imagen un tiempo: si ya habías compartido el enlace, la nueva puede tardar unos días en salir."} /></p>
      </div>

      <SubmitButton pendingLabel={t("Guardando…")}><Tr s={"Guardar"} /></SubmitButton>
    </form>
  );
}

/** La imagen al compartir como sale de verdad: entera, sobre ella misma ampliada y borrosa (lib/brand-asset.ts). */
function OgPreview({ src }: { src: string }) {
  return (
    <span className="relative block h-full w-full overflow-hidden bg-[#0d0d0f]">
      <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
      <img src={src} alt="" className="relative h-full w-full object-contain" />
    </span>
  );
}

/** Una imagen: su vista previa, «Subir imagen» y, si es propia, «Quitar» (vuelve a la de siempre). */
function ImagePick({
  label,
  hint,
  value,
  onChange,
  preview,
  box,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (url: string) => void;
  preview: React.ReactNode;
  box: string;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setPct(0);
    try {
      onChange((await uploadImageInfo(file, { onProgress: setPct })).url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la imagen");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="min-w-0">
      <p className="field-label"><Tr s={label} /></p>
      <div className={`relative overflow-hidden rounded-2xl border border-line bg-paper ${box}`}>
        {preview}
        {busy && (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-white/75 text-xs font-medium text-ink" aria-live="polite">
            <Loader2 className="h-5 w-5 animate-spin" />
            {pct < 100 ? `${pct} %` : t("Optimizando…")}
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="btn btn-outline btn-sm">
          <ImagePlus className="h-3.5 w-3.5" /> {value ? t("Cambiar") : t("Subir imagen")}
        </button>
        {value && (
          <button type="button" onClick={() => onChange("")} disabled={busy} className="btn btn-outline btn-sm">
            <Trash2 className="h-3.5 w-3.5" /> <Tr s={"Quitar"} />
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      {error && <p role="alert" className="mt-1.5 text-xs text-[#b4532a]"><Tr s={error} /></p>}
      <p className="field-hint">{hint}</p>
    </div>
  );
}
