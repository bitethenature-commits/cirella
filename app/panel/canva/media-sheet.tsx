"use client";

import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ProductImage } from "@/components/creator-page/product-art";
import { ImageUpload } from "@/components/ui/image-upload";
import { getProductMedia, saveProductMedia, type ProductMedia } from "./actions";
import { CanvaSheet } from "./canva-ui";
import { Tr, useT } from "@/lib/i18n/client-panel";

/** Algunos emojis para elegir con un toque (también se puede escribir otro). */
const EMOJIS = ["✦", "🌙", "🌕", "🌑", "☀️", "✨", "💫", "🔮", "🪐", "⭐", "🌿", "🕯️", "📜", "🎴", "💎", "❤️"];

/**
 * La foto o el icono de un producto, al tocarlo en la web dentro de Mi página (su tarjeta en la portada, su ficha, la
 * solicitud…): se sube otra foto, se quita (sale su emoji) o se cambia el emoji. Sale igual en todas sus tarjetas.
 * `useProductMedia` da lo que abre la ventanita y la ventanita; `onSaved`, para volver a cargar lo que se ve.
 */
export function useProductMedia(onSaved: () => void) {
  const [target, setTarget] = useState<string | null>(null);
  const open = useCallback((m: { target: string }) => setTarget(m.target), []);
  const sheet = target ? <ProductMediaSheet key={target} id={target} onClose={() => setTarget(null)} onSaved={onSaved} /> : null;
  return { open, sheet };
}

function ProductMediaSheet({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [p, setP] = useState<ProductMedia | null | undefined>(undefined);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [emoji, setEmoji] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getProductMedia(id)
      .then((r) => {
        if (!live) return;
        setP(r);
        if (r) {
          setImageUrl(r.imageUrl);
          setEmoji(r.emoji);
        }
      })
      .catch(() => live && setP(null));
    return () => {
      live = false;
    };
  }, [id]);

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await saveProductMedia({ id, imageUrl, emoji }).catch(() => ({ ok: false as const, error: "sin conexión" }));
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved();
    onClose();
  };

  return (
    <CanvaSheet title={p ? `${t("Foto o icono")} · ${p.title}` : t("Foto o icono")} onClose={onClose}>
      {p === undefined ? (
        <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> <Tr s={"Cargando…"} /></p>
      ) : p === null ? (
        <p className="text-sm text-muted"><Tr s={"Este producto ya no existe."} /></p>
      ) : (
        <div className="space-y-5" data-product-media>
          <p className="text-sm text-muted">
            <Tr s={"Sale igual en todas sus tarjetas: la portada, su ficha y la página para pedirlo."} />
            {p.type === "MEMBERSHIP" && <> <Tr s={"La foto es también la de su tarjeta en «Hacerte miembro»."} /></>}
          </p>
          <div className="mx-auto h-32 w-32 overflow-hidden rounded-2xl">
            <ProductImage src={imageUrl} emoji={emoji} title={p.title} sizes="128px" />
          </div>
          <section>
            <p className="field-label"><Tr s={"Foto"} /></p>
            <ImageUpload value={imageUrl} onChange={setImageUrl} label={t("Subir una foto")} />
            <p className="field-hint"><Tr s={"Sin foto, se ve el emoji sobre un fondo con los colores de tu web."} /></p>
          </section>
          <section>
            <label className="field-label" htmlFor="media-emoji"><Tr s={"Emoji"} /></label>
            <input id="media-emoji" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} className="input w-28 text-center text-xl" placeholder="✦" />
            <div className="mt-2 flex flex-wrap gap-1">
              {EMOJIS.map((e) => (
                <button key={e} type="button" onClick={() => setEmoji(e)} aria-pressed={emoji === e} className={`grid h-10 w-10 place-items-center rounded-xl text-xl transition ${emoji === e ? "bg-gold/20 ring-1 ring-gold" : "hover:bg-sand"}`}>
                  {e}
                </button>
              ))}
            </div>
          </section>
          {error && <p className="text-sm text-rose" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={busy} className="btn btn-primary">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} <Tr s={busy ? "Guardando…" : "Guardar"} />
            </button>
            <button type="button" onClick={onClose} className="btn btn-ghost"><Tr s={"Cancelar"} /></button>
          </div>
        </div>
      )}
    </CanvaSheet>
  );
}

/**
 * La portada y las páginas suyas se ven aquí mismo (no en un marco): tocar la foto o el icono de un producto en la web
 * de Mi página abre su ventanita. Mientras \`enabled\`, esas fotos llevan una raya suave (app/globals.css).
 */
export function useInlineMediaClicks(enabled: boolean, open: (m: { target: string }) => void) {
  useEffect(() => {
    if (!enabled) return;
    const html = document.documentElement;
    html.setAttribute("data-live-media", "");
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>(".cp [data-edit-media]");
      if (!el?.dataset.editMedia) return;
      e.preventDefault();
      e.stopPropagation();
      open({ target: el.dataset.editMedia });
    };
    document.addEventListener("click", onClick, true);
    return () => {
      html.removeAttribute("data-live-media");
      document.removeEventListener("click", onClick, true);
    };
  }, [enabled, open]);
}
