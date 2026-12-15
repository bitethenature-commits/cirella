"use client";

import { Check, Crosshair, Loader2, Move, X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { saveImageFocusAction } from "@/app/panel/encuadre-actions";
import { getLocalFocus, setLocalFocus } from "@/components/image-focus-style";
import { focusKeyOf, type FocusPoint } from "@/lib/image-focus";
import { Tr, useT } from "@/lib/i18n/client-panel";

/**
 * «Encuadrar» una foto en su sitio: el botón va junto a «Cambiar foto»; al pulsarlo, encima de la foto se arrastra
 * con el ratón o el dedo hasta que se vea la parte que ella quiere, y «Guardar». Mueve el punto que se ve cuando la
 * foto no cabe entera en su hueco (lib/image-focus.ts): vale para todos los sitios donde sale esa foto.
 *
 * `box`: lo que envuelve a la foto (con position relative); ahí se pone la capa para arrastrar. `src`: la foto (sin
 * ella, o si no es una foto subida aquí, no sale el botón; sin pasarla, la de la <img> de `box`). `buttonClassName`: el
 * aspecto del botón en ese sitio.
 */
export function FramePhoto({ box, src, buttonClassName, iconOnly = false, onActiveChange }: { box: RefObject<HTMLElement | null>; src?: string | null; buttonClassName?: string; /** Solo el icono (las fotos redondas pequeñas). */ iconOnly?: boolean; onActiveChange?: (active: boolean) => void }) {
  const t = useT();
  // Sin `src`: la foto que hay dentro de `box` (se mira después de pintar, por si cambia).
  const [found, setFound] = useState<string | null>(null);
  useEffect(() => {
    if (src !== undefined) return;
    const s = box.current?.querySelector("img")?.getAttribute("src") ?? null;
    if (s !== found) setFound(s);
  });
  const key = focusKeyOf(src === undefined ? found : src);
  const [active, setActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fits, setFits] = useState(false);
  // Foto pequeña (un círculo, una miniatura): el aviso y los botones van fuera, encima y debajo, para no taparla.
  const [compact, setCompact] = useState(false);
  const before = useRef<FocusPoint>([50, 50]);
  const point = useRef<FocusPoint>([50, 50]);
  const drag = useRef<{ x: number; y: number; px: number; py: number; ow: number; oh: number } | null>(null);

  const img = () => box.current?.querySelector("img") ?? null;
  /** Lo que sobra de la foto en su hueco (lo que se puede mover), en píxeles. */
  const overflow = () => {
    const el = img();
    if (!el || !el.naturalWidth || !el.naturalHeight) return { ow: 0, oh: 0 };
    const w = el.clientWidth;
    const h = el.clientHeight;
    const scale = Math.max(w / el.naturalWidth, h / el.naturalHeight);
    return { ow: el.naturalWidth * scale - w, oh: el.naturalHeight * scale - h };
  };

  const set = (active: boolean) => {
    setActive(active);
    onActiveChange?.(active);
  };
  const open = () => {
    if (!key) return;
    before.current = getLocalFocus(key);
    point.current = before.current;
    const { ow, oh } = overflow();
    setFits(ow < 1 && oh < 1);
    setCompact((box.current?.clientWidth ?? 0) < 240);
    setError(null);
    set(true);
  };
  const cancel = () => {
    if (key) setLocalFocus(key, before.current);
    set(false);
  };
  const save = async () => {
    if (!key) return;
    setSaving(true);
    setError(null);
    try {
      const r = await saveImageFocusAction(key, point.current[0], point.current[1]);
      if (!r.ok) throw new Error();
      set(false);
    } catch {
      setError("No se pudo guardar el encuadre. Prueba otra vez.");
    } finally {
      setSaving(false);
    }
  };
  const move = (p: FocusPoint) => {
    if (!key) return;
    point.current = p;
    setLocalFocus(key, p);
  };

  // Escape: como estaba.
  useEffect(() => {
    if (!active) return;
    const doc = box.current?.ownerDocument ?? document;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    doc.addEventListener("keydown", onKey);
    return () => doc.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Otra foto en su sitio (se ha cambiado): se deja de encuadrar.
  useEffect(() => {
    if (active) set(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!key) return null;

  const layer =
    active && box.current
      ? createPortal(
          <div
            data-canva-ui
            className="absolute inset-0 z-40 cursor-move touch-none select-none"
            style={{ borderRadius: "inherit", boxShadow: "inset 0 0 0 2px #E8CF9C" }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              e.preventDefault();
              e.stopPropagation();
              (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, px: point.current[0], py: point.current[1], ...overflow() };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              // Arrastrar a la derecha enseña lo de la izquierda (como mover una foto con el dedo).
              const x = d.ow >= 1 ? d.px - ((e.clientX - d.x) / d.ow) * 100 : d.px;
              const y = d.oh >= 1 ? d.py - ((e.clientY - d.y) / d.oh) * 100 : d.py;
              move([Math.round(Math.min(100, Math.max(0, x))), Math.round(Math.min(100, Math.max(0, y)))]);
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <div className={`pointer-events-none absolute flex justify-center ${compact ? "bottom-full left-1/2 mb-2 w-max max-w-[16rem] -translate-x-1/2" : "inset-x-2 top-2"}`}>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0e0e10]/85 px-3 py-1.5 text-center text-xs font-semibold text-[#f3e2b3] shadow-lg">
                <Move className="h-3.5 w-3.5 shrink-0" />
                <Tr s={fits ? "Esta foto ya se ve entera: no hay nada que mover." : "Arrastra la foto hasta que se vea como quieres."} />
              </span>
            </div>
            <div className={`absolute flex flex-wrap justify-center gap-1.5 ${compact ? "left-1/2 top-full mt-2 w-max max-w-[16rem] -translate-x-1/2" : "inset-x-2 bottom-2"}`}>
              <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 rounded-full bg-[#E8CF9C] px-3 py-1.5 text-xs font-semibold text-[#0e0e10] shadow-lg">
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                <Tr s={"Guardar"} />
              </button>
              <button type="button" onClick={() => move([50, 50])} disabled={saving} className="inline-flex items-center gap-1.5 rounded-full bg-[#0e0e10]/85 px-3 py-1.5 text-xs font-semibold text-[#f3e2b3] shadow-lg">
                <Crosshair className="h-3.5 w-3.5" />
                <Tr s={"Centrar"} />
              </button>
              <button type="button" onClick={cancel} disabled={saving} className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg" aria-label={t("Cancelar")}>
                <X className="h-3.5 w-3.5" />
                <Tr s={"Cancelar"} />
              </button>
              {error && (
                <span className="w-full text-center text-xs font-semibold text-[#f2a99f]">
                  <Tr s={error} />
                </span>
              )}
            </div>
          </div>,
          box.current,
        )
      : null;

  return (
    <>
      <button
        type="button"
        data-canva-ui
        onClick={(e) => {
          e.stopPropagation();
          open();
        }}
        className={buttonClassName ?? "inline-flex items-center gap-1.5 rounded-full bg-[#0e0e10]/90 px-3 py-1.5 text-xs font-semibold text-[#f3e2b3] shadow-lg"}
      >
        <Move className="h-3.5 w-3.5" />
        {iconOnly ? <span className="sr-only"><Tr s={"Encuadrar"} /></span> : <Tr s={"Encuadrar"} />}
      </button>
      {layer}
    </>
  );
}
