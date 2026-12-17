"use client";
import { Palette } from "lucide-react";
import { useCallback, useState } from "react";
import type { LiveTextMessage } from "@/components/creator-page/live-design";
import type { PageConfig } from "@/lib/page-config";
import { isSiteTextKey, SITE_TEXTS, unfillText, withSiteText, type SiteTexts } from "@/lib/site-texts";
import { canvaSrc, type Locale } from "@/lib/i18n/config";
import { localizeConfig } from "@/lib/i18n/localize-config";
import { saveCanvaTranslation, savePageText, saveSiteTexts } from "./actions";
import { CanvaLangNotice, CanvaLangSwitch } from "./canva-lang";
import { sourceAt } from "./paths";
import { saveLegalBlock, saveLegalField, toggleLegalEntity } from "../ajustes/legal/inline-actions";
import { BarButton, CanvaBar, CanvaShell, oneAtATime, type SaveState } from "./canva-ui";
import { DesignLive, DesignSheet, useDesignPanel, useSavedDesign, designNote } from "./design-side";
import { PagesMenu } from "./pages-menu";
import { useProductMedia } from "./media-sheet";
import { useDevice } from "./web-frame";
import type { PanelPage, CanvaMenu } from "./web-pages";
import { Tr, useT } from "@/lib/i18n/client-panel";

/** Una forma de ver la página (qué producto, «Entrar» o «Crear mi cuenta»…) y su dirección. */
export type CanvaView = { label: string; src: string };

/**
 * Mi página, una página que se crea sola (Cursos, Hacerte miembro, Ofertas, Sesiones, Aviso legal, la solicitud, el
 * 404…): se ve de verdad, con sus títulos y frases fijas escritos encima (los que llevan raya) y su diseño en
 * «Diseño», al lado. Lo demás (los cursos, las ofertas, los datos legales…) sale solo de lo que publica: se cambia en
 * su sitio del panel. Con `views`, abajo se elige qué se ve (p. ej. la solicitud de qué producto); sin ninguna, `empty`.
 */
export function BuiltinCanva({
  page,
  designKey,
  label,
  src,
  viewHref,
  manage,
  menu,
  personal,
  design: initialDesign,
  designPages,
  allowCustom,
  texts: initialTexts,
  views = [],
  hint,
  empty,
  lang,
}: {
  /** ES · DE · EN de la barra: la página se ve en ese idioma y, en DE y EN, lo escrito encima es su traducción. */
  lang: Locale;
  /** Su clave en «Mis páginas» (cursos, privacidad…). */
  page: string;
  /** Su clave en el diseño (las tres partes legales son una sola página: «legal»). */
  designKey: string;
  label: string;
  /** Su dirección en la web (con la parte, en la legal); null = no hay nada que enseñar (`empty`). */
  src: string | null;
  viewHref: string;
  /** Dónde se cambia lo que enseña. */
  manage: { href: string; label: string } | null;
  menu: CanvaMenu;
  personal: boolean;
  design: PageConfig;
  designPages: { title: string; slug: string }[];
  allowCustom: boolean;
  texts: SiteTexts;
  /** Lo que se puede elegir para ver (la primera, `src`). Con una sola, no sale el selector. */
  views?: CanvaView[];
  /** Lo que se dice abajo (si no, el aviso de las páginas que se hacen solas). */
  hint?: string;
  /** Lo que se dice si no hay nada que enseñar. */
  empty?: string;
}) {
  const t = useT();
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const [device, setDevice] = useDevice();
  const panel = useDesignPanel(designKey);
  const [design, setDesign] = useSavedDesign(initialDesign, setState);
  const [texts, setTexts] = useState<SiteTexts>(initialTexts);
  const [shown, setShown] = useState(src);
  // Tocar la foto o el icono de un producto (p. ej. la tarjeta de la solicitud): su ventanita; al guardar, se recarga.
  const [reload, setReload] = useState(0);
  const media = useProductMedia(() => setReload((n) => n + 1));
  const liveSrc = shown && reload ? (([p, h]) => `${p}${p.includes("?") ? "&" : "?"}v=${reload}${h ? `#${h}` : ""}`)(shown.split("#")) : shown;
  // En el idioma de la barra, sea cual sea el que eligió para ver su web.
  const frameSrc = liveSrc ? canvaSrc(liveSrc, lang) : null;

  /** Guarda y, si hace falta (cambió el orden de la página legal o un dato que sale en otro sitio), vuelve a cargarla. */
  const save = useCallback(async (run: () => Promise<{ ok: true; reload?: boolean } | { ok: false; error: string; reload?: boolean }>) => {
    setState({ kind: "saving" });
    const r = await oneAtATime(run).catch(() => ({ ok: false as const, error: "sin conexión", reload: false }));
    setState(r.ok ? { kind: "ok" } : { kind: "error", error: r.error });
    if (r.reload) setReload((n) => n + 1);
  }, []);

  /**
   * Lo escrito encima de la página: un texto fijo de la web, uno de la portada o, en el aviso legal, un trozo de sus
   * textos («l:») o uno de sus datos («i:»). Se publica al momento.
   */
  const onText = useCallback(
    async ({ target, value, vars, orig }: Omit<LiveTextMessage, "type">) => {
      const [kind, key] = [target.slice(0, 2), target.slice(2)];
      // En alemán o en inglés: lo escrito es la traducción de su texto en español (que no cambia).
      if (lang !== "es" && kind !== "i:") {
        if (kind === "l:") return setState({ kind: "error", error: "los textos legales cámbialos con ES" });
        const source = kind === "t:" && isSiteTextKey(key) ? texts[key]?.trim() || SITE_TEXTS[key] : kind === "c:" ? sourceAt(localizeConfig(design, "es"), key) : null;
        if (!source?.trim()) return setState({ kind: "error", error: "escribe primero este texto en ES" });
        return save(() => saveCanvaTranslation(source, lang, vars ? unfillText(value, vars) : value));
      }
      if (kind === "l:") return save(() => saveLegalBlock(key, orig ?? "", value));
      if (kind === "i:") return save(() => saveLegalField(key, value));
      let run: (() => Promise<{ ok: true } | { ok: false; error: string }>) | null = null;
      if (kind === "t:" && isSiteTextKey(key)) {
        const next = withSiteText(texts, key, vars ? unfillText(value, vars) : value);
        setTexts(next);
        run = () => saveSiteTexts(next);
      } else if (kind === "c:") {
        run = () => savePageText(key, value);
      }
      if (!run) return;
      setState({ kind: "saving" });
      const r = await oneAtATime(run).catch(() => ({ ok: false as const, error: "sin conexión" }));
      setState(r.ok ? { kind: "ok" } : { kind: "error", error: r.error });
    },
    [texts, save, lang, design],
  );
  // Tocar una foto o un icono: su ventanita; en el aviso legal, «cambiar a empresa / a persona física».
  const onMedia = useCallback(
    (m: { target: string; label: string }) => (m.target === "legal:entity" ? void save(toggleLegalEntity) : media.open(m)),
    [save, media],
  );

  return (
    <CanvaShell
      device={device}
      side={media.sheet ?? (panel.open && <DesignSheet panel={panel} cfg={design} setCfg={setDesign} label={t(label)} pages={designPages} allowCustom={allowCustom} canPick />)}
      live={
        shown ? (
          <DesignLive panel={panel} cfg={design} src={frameSrc ?? shown} allowCustom={allowCustom} onText={onText} onMedia={onMedia} underTabs={device === "pc"} />
        ) : (
          <div className="grid h-full place-items-center px-6 text-center text-sm text-[#f2ecdf]/70">
            <p className="max-w-sm"><Tr s={empty ?? "Aún no hay nada que enseñar aquí."} /></p>
          </div>
        )
      }
      bar={
        <CanvaBar
          menu={<PagesMenu pages={menu.pages} current={page} personal={personal} initialOpen={menu.initialOpen} hide={menu.hide} emails={menu.emails} />}
          state={state}
          viewHref={shown ?? viewHref}
          device={device}
          setDevice={setDevice}
          tools={
            <>
              <CanvaLangSwitch lang={lang} />
              <BarButton icon={Palette} label={t("Diseño")} note={designNote(design, designKey)} active={panel.open} onClick={() => panel.setOpen(!panel.open)} />
            </>
          }
          idle="Escribe encima de los textos con raya y toca una foto o un icono para cambiarlo: se publica al momento"
        />
      }
      notice={
        (manage || hint || views.length > 1 || lang !== "es") && (
          <div className="space-y-1.5">
            <CanvaLangNotice lang={lang} iframe />
            {views.length > 1 && <ViewPicker views={views} value={shown} onChange={setShown} />}
            {(manage || hint) && (
              <p><Tr s={hint ?? "Esta página se hace sola con lo que publicas: aquí cambias sus textos y su diseño."} />{" "}
                {manage && (
                  <a href={manage.href} className="panel-tab-title font-semibold underline underline-offset-4">
                    <Tr s={manage.label} />
                  </a>
                )}
              </p>
            )}
          </div>
        )
      }
    />
  );
}

/** Qué se ve: botones si son pocas (Entrar / Crear mi cuenta) o una lista si son muchas (los productos). */
function ViewPicker({ views, value, onChange }: { views: CanvaView[]; value: string | null; onChange: (src: string) => void }) {
  const t = useT();
  if (views.length <= 4)
    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {views.map((v) => (
          <button
            key={v.src}
            type="button"
            onClick={() => onChange(v.src)}
            aria-pressed={value === v.src}
            className={`rounded-full border px-2.5 py-1 font-semibold transition ${value === v.src ? "border-[#E8CF9C] bg-[#E8CF9C] text-[#0e0e10]" : "border-[#E8CF9C]/40 hover:border-[#E8CF9C]"}`}
          >
            <Tr s={v.label} />
          </button>
        ))}
      </div>
    );
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      aria-label={t("Qué ver")}
      className="h-9 w-full max-w-[24rem] rounded-full border border-[#E8CF9C]/50 bg-[#141414] px-3 text-xs font-semibold text-[#f2ecdf] outline-none focus:border-[#E8CF9C]"
    >
      {views.map((v) => (
        <option key={v.src} value={v.src}>
          {t(v.label)}
        </option>
      ))}
    </select>
  );
}
