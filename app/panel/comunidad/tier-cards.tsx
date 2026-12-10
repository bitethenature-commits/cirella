"use client";
import { startTransition, useActionState, useRef, useState, type ReactNode } from "react";
import { Globe, GraduationCap, ImagePlus, Loader2 } from "lucide-react";
import { TierPortal } from "@/components/creator-page/tier-portal";
import { DeleteButton } from "@/components/ui/delete-button";
import { Flash } from "@/components/ui/flash";
import { deleteMessage } from "@/lib/delete-copy";
import { deleteProduct } from "../productos/actions";
import { uploadImageInfo } from "@/components/ui/image-upload";
import { TIER_INTRO_MAX, type TierEmblem } from "@/lib/tier-card";
import type { TierFeature } from "@/lib/tier-features";
import type { TierLook } from "@/lib/tier-look";
import { saveTierCard, type TierCardState } from "./actions";
import { Tr, useT } from "@/lib/i18n/client-panel";

export type EditableTier = {
  /** Ventas o suscripciones (para el aviso de borrar). */
  sales: number;
  id: string;
  title: string;
  emoji: string;
  imageUrl: string | null;
  price: string;
  /** La frase en la web. */
  intro: string;
  /** La frase del portal en el área de alumno. */
  area: string;
  features: TierFeature[];
  cta: string;
  /** «Nivel I», «Nivel II»…: cuando unas membresías incluyen a otras (nunca en la de los círculos). */
  showLevel: boolean;
  /** El icono del nivel (se elige en Mi página › Hacerte miembro); sin él, el de su nivel. */
  emblem?: TierEmblem;
  /** El diseño de su tarjeta (Mi página › Hacerte miembro, su pincel): con un paisaje dibujado, la foto no se ve. */
  look?: TierLook;
};

type View = "web" | "area";

/** Lo que se escribe directamente sobre el portal: sin caja, con una línea dorada suave al pasar o escribir. */
const inline =
  "rounded-lg bg-transparent outline-none ring-1 ring-[color:var(--n-gold,#d6bc88)]/15 transition placeholder:text-[color:var(--n-muted,#aba6bc)]/60 hover:ring-[color:var(--n-gold,#d6bc88)]/45 focus:ring-[color:var(--n-gold,#d6bc88)]/80";

/**
 * «Cartas» de Membresía: arriba eliges dónde verlas. «En la web», las tarjetas tal cual salen en la página Hacerte
 * miembro, con el mismo editor que Mi página (`web`, ya montado en el servidor con el diseño de esa página). «En el
 * área de alumno», los portales de «Mis membresías»: la foto y el nombre son los de la web; la frase, solo de aquí.
 */
export function TierCards({ tiers, web }: { tiers: EditableTier[]; web: ReactNode }) {
  const [view, setView] = useState<View>("web");
  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-full border border-line bg-white p-1" role="tablist" aria-label="Dónde se ve">
        {(
          [
            ["web", "En la web", Globe],
            ["area", "En el área de alumno", GraduationCap],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={view === k}
            onClick={() => setView(k)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${view === k ? "bg-ink text-cream" : "text-muted hover:text-ink"}`}
          >
            <Icon className="h-4 w-4" /> <Tr s={label} />
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">
        {view === "web"
          ? <Tr s={"Así salen en tu página Hacerte miembro. Escribe encima de lo que quieras: se publica al momento. El diseño de cada tarjeta, con su pincel (en Mi página)."} />
          : <Tr s={"Así los ven tus alumnas en «Mis membresías». La foto y el nombre son los de la web; la frase es solo de aquí."} />}
      </p>
      {view === "web" ? (
        web
      ) : (
        <div className="acc-root acc-preview rounded-[2rem] px-4 py-10 sm:px-8">
          <div className="grid items-stretch gap-6 md:grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))]">
            {tiers.map((t, i) => (
              <AreaCardEditor key={t.id} tier={t} level={i} />
            ))}
          </div>
        </div>
      )}
      {tiers.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <Tr s={"Borrar una membresía:"} />
          {tiers.map((t) => (
            <DeleteButton key={t.id} action={deleteProduct} id={t.id} what={t.title} variant="link" label={`«${t.title}»`} className="inline-flex" message={deleteMessage(`la membresía «${t.title}» con sus publicaciones`, t.sales)} />
          ))}
        </p>
      )}
    </div>
  );
}

/** Un portal del área de alumno: se cambian su foto, su nombre y su frase de aquí (lo demás de la carta se guarda igual). */
function AreaCardEditor({ tier, level }: { tier: EditableTier; level: number }) {
  const t = useT();
  const [state, action, pending] = useActionState<TierCardState, FormData>(saveTierCard, undefined);
  const [image, setImage] = useState(tier.imageUrl);
  const [title, setTitle] = useState(tier.title);
  const [area, setArea] = useState(tier.area);
  const [upload, setUpload] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const onPhoto = async (f: File) => {
    setUpload(0);
    setUploadError(null);
    try {
      setImage((await uploadImageInfo(f, { onProgress: setUpload })).url);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "No se ha podido subir la foto");
    } finally {
      setUpload(null);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="id" value={tier.id} />
      <input type="hidden" name="imageUrl" value={image ?? ""} />
      <input type="hidden" name="emoji" value={tier.emoji} />
      <input type="hidden" name="title" value={title} />
      <input type="hidden" name="price" value={tier.price} />
      <input type="hidden" name="card" value={JSON.stringify({ intro: tier.intro, area, features: tier.features.filter((f) => f.title.trim()), cta: tier.cta })} />
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        aria-label={t("Subir la foto")}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPhoto(f);
        }}
      />

      <TierPortal
        level={level}
        showLevel={tier.showLevel}
        emblem={tier.emblem}
        look={tier.look}
        tilt={false}
        image={image}
        open
        className="!transform-none"
        ariaLabel={`Portal de ${title}`}
        media={
          // Con un paisaje dibujado la foto no se ve: el botón solo sale si la tarjeta enseña su foto.
          (!tier.look || tier.look.scene === "photo") && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="absolute right-5 top-[22%] z-10 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[color:var(--n-gold,#d6bc88)]/50 bg-black/45 px-3 text-xs font-semibold text-[color:var(--n-gold-hi,#f0d9a4)] backdrop-blur transition hover:bg-black/65"
            >
              {upload !== null ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
              {upload !== null ? (upload < 100 ? `${upload} %` : t("Optimizando…")) : image ? t("Cambiar la foto") : t("Poner foto")}
            </button>
          )
        }
        title={<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required aria-label={t("Nombre de la membresía")} className={`w-full px-2 text-center [font:inherit] ${inline}`} />}
        intro={
          <textarea
            value={area}
            onChange={(e) => setArea(e.target.value)}
            maxLength={TIER_INTRO_MAX}
            rows={2}
            placeholder={t("La frase del portal en el área de alumno.")}
            aria-label={t("Frase en el área de alumno")}
            className={`block w-full resize-none px-2 text-center [font:inherit] [field-sizing:content] ${inline}`}
          />
        }
        bottom={
          <>
            <span className="portal-cta inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold"><Tr s={"✦ Entrar al portal"} /></span>
            <p className="mt-3 text-xs text-[color:var(--n-muted,#aba6bc)]"><Tr s={"Quien aún no lo tiene lo ve tenue, con un candado."} /></p>
          </>
        }
      />

      {uploadError && <p className="text-center text-sm text-rose"><Tr s={uploadError} /></p>}
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 text-sm">
          <Flash ok={state?.ok} error={state?.error} />
        </div>
        <button type="submit" disabled={pending || upload !== null} className="portal-cta inline-flex min-h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-50">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} {pending ? t("Guardando…") : t("Guardar")}
        </button>
      </div>
    </form>
  );
}
