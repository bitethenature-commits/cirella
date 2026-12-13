"use client";
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { CAPTION_LABEL, isCaptionLang, type CaptionLang } from "@/lib/captions-rules";
import { useLocale } from "@/lib/i18n/client";

type Info = { lang: string | null; langs: CaptionLang[] };

/**
 * Los subtítulos de un vídeo (los <track> que van dentro del <video>). Pregunta a /api/subtitulos cuáles
 * hay listos; si no hay, no añade nada. Si quien mira tiene la web en otro idioma que el del vídeo,
 * salen encendidos en su idioma; si no, apagados (se encienden con el botón del reproductor).
 * `target`: qué vídeo es (lib/captions-rules.ts → parseCaptionTarget); null = ninguno.
 */
export function useCaptionTracks(ref: RefObject<HTMLVideoElement | null>, target: string | null): ReactNode {
  const locale = useLocale();
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    setInfo(null);
    if (!target) return;
    let alive = true;
    fetch(`/api/subtitulos?t=${encodeURIComponent(target)}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { lang?: unknown; langs?: unknown } | null) => {
        if (!alive || !d || !Array.isArray(d.langs)) return;
        const langs = d.langs.filter(isCaptionLang);
        if (langs.length) setInfo({ lang: typeof d.lang === "string" ? d.lang : null, langs });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [target]);

  const want = info && info.lang !== locale && isCaptionLang(locale) && info.langs.includes(locale) ? locale : null;

  useEffect(() => {
    const el = ref.current;
    if (!el || !info) return;
    const apply = () => {
      for (const t of Array.from(el.textTracks)) t.mode = t.language === want ? "showing" : "disabled";
    };
    apply();
    el.textTracks.addEventListener("addtrack", apply);
    return () => el.textTracks.removeEventListener("addtrack", apply);
  }, [info, want, ref]);

  if (!info || !target) return null;
  // El idioma del vídeo, el primero del menú.
  const ordered = [...info.langs].sort((a, b) => (a === info.lang ? -1 : b === info.lang ? 1 : 0));
  return ordered.map((l) => (
    <track key={l} kind="subtitles" srcLang={l} label={CAPTION_LABEL[l]} src={`/api/subtitulos?t=${encodeURIComponent(target)}&l=${l}`} default={want === l} />
  ));
}
