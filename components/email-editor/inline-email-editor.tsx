"use client";

import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Columns2,
  Film,
  GripVertical,
  Heading,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Minus,
  MousePointerClick,
  MoveVertical,
  PanelTop,
  Plus,
  Redo2,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { RichTextEditor } from "@/components/rich-text/rich-text-editor";
import { uploadFile } from "@/components/ui/upload-client";
import {
  BLOCK_LABEL,
  DEFAULT_EMAIL_STYLE,
  EMAIL_BLOCKS_MAX,
  EMAIL_FONTS,
  EMAIL_TEXT_MAX,
  RADIUS_PX,
  SOCIAL_NETWORKS,
  SOCIAL_NETWORK_LABEL,
  buttonColors,
  hexOr,
  newBlock,
  type EmailBlock,
  type EmailBlockType,
  type EmailDesign,
  type EmailFontKey,
  type EmailStyle,
  type EmailVars,
  type SocialNetwork,
} from "@/lib/email-blocks";
import { contrastRatio, mixHex, rgba, textOn } from "@/lib/colors";
import { cornerCss, patternCss } from "@/lib/email-patterns";
import { BlockSettings } from "./block-editor";
import { StylePanel } from "./style-panel";
import { Tr, useT } from "@/lib/i18n/client-panel";

/** Las variables, en palabras: lo que se cambia solo en cada email. */
const VAR_LABEL: Record<keyof EmailVars, string> = {
  nombre: "Su nombre",
  mi_nombre: "Tu nombre",
  producto: "El producto",
  fecha: "La fecha",
  luna: "La luna",
  publicacion: "La publicación",
  signo: "Su signo",
  quien: "Quién",
} as Record<keyof EmailVars, string>;

/** Lo que se puede añadir escribiendo encima (el resto, con «Ajustes»). */
const ADD: EmailBlockType[] = ["title", "text", "button", "image", "spotlight", "divider", "hero", "columns", "video", "social", "spacer"];

/** Lo que se escribe encima del email: sin caja, con una línea dorada suave al pasar o escribir. */
const inline =
  "rounded-lg bg-transparent outline-none ring-1 ring-[rgb(217_191_140/.16)] transition placeholder:text-[#ABA6BC]/50 hover:ring-[rgb(217_191_140/.45)] focus:ring-[rgb(217_191_140/.8)]";

const uid = () => Math.random().toString(36).slice(2, 10);

/** Un textarea que crece con lo escrito. */
function Grow({ value, onChange, className = "", placeholder, label, maxLength, style }: { value: string; onChange: (v: string) => void; className?: string; placeholder?: string; label: string; maxLength?: number; style?: React.CSSProperties }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, style?.fontSize, style?.fontFamily]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      className={`block w-full resize-none overflow-hidden px-2 py-1 ${inline} ${className}`}
      style={style}
    />
  );
}

/** Subir una foto del email: el campo escondido, abrirlo, si está subiendo y si ha fallado. */
function usePhotoUpload(onChange: (url: string) => void) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      hidden
      onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        setBusy(true);
        setError(null);
        try {
          const r = await uploadFile(f, { purpose: "image", email: true });
          if (r.url) onChange(r.url);
        } catch (err) {
          setError(err instanceof Error ? err.message : "No se pudo subir la foto");
        } finally {
          setBusy(false);
        }
      }}
    />
  );
  return { field, pick: () => input.current?.click(), busy, error };
}

/** Una foto del email: se toca para subirla o cambiarla. */
function Photo({ url, onChange, className = "", label = "Añadir foto", radius = 12 }: { url: string; onChange: (url: string) => void; className?: string; label?: string; radius?: number }) {
  const up = usePhotoUpload(onChange);
  return (
    <div className={`group/photo relative overflow-hidden ${className}`} style={{ borderRadius: radius }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="block h-full w-full object-cover" />
      ) : (
        <button
          type="button"
          onClick={up.pick}
          className="flex h-full min-h-40 w-full flex-col items-center justify-center gap-2 border border-dashed border-current/40 text-sm opacity-70 transition hover:opacity-100"
          style={{ borderRadius: radius }}
        >
          <ImagePlus className="h-7 w-7" strokeWidth={1.3} />
          <Tr s={label} />
        </button>
      )}
      {url && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
          <button type="button" onClick={up.pick} className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur"><Tr s={"Cambiar foto"} /></button>
          <button type="button" onClick={() => onChange("")} className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur"><Tr s={"Quitar"} /></button>
        </div>
      )}
      {up.busy && (
        <div className="absolute inset-0 grid place-items-center bg-black/50 text-white">
          <Loader2 className="h-7 w-7 animate-spin" />
        </div>
      )}
      {up.error && <p className="absolute inset-x-2 top-2 rounded-lg bg-red-600/90 px-2 py-1 text-center text-xs text-white"><Tr s={up.error} /></p>}
      {up.field}
    </div>
  );
}

/** La foto de fondo de la portada: con botones en una esquina, porque encima va su texto. */
function PhotoButtons({ url, onChange, label }: { url: string; onChange: (url: string) => void; label: string }) {
  const up = usePhotoUpload(onChange);
  return (
    <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
      {up.error && <span className="rounded-lg bg-red-600/90 px-2 py-1 text-xs text-white"><Tr s={up.error} /></span>}
      <button type="button" onClick={up.pick} disabled={up.busy} className="inline-flex items-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
        {up.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />} <Tr s={url ? "Cambiar foto" : label} />
      </button>
      {url && (
        <button type="button" onClick={() => onChange("")} className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur"><Tr s={"Quitar"} /></button>
      )}
      {up.field}
    </div>
  );
}

/** El texto con formato, escrito encima (negrita, cursiva, listas, enlaces, títulos y resaltar). */
function Body({ value, onChange, label, placeholder = "Escribe aquí…" }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string }) {
  return (
    <div className="studio-rte page-rte mail-rte">
      <RichTextEditor ariaLabel={label} value={value} initialFormat="MD" onChange={onChange} maxLength={EMAIL_TEXT_MAX} tools="basic" headings highlight preview={false} tone="page" rows={3} placeholder={placeholder} />
    </div>
  );
}

const alignClass = (a?: string) => (a === "center" ? "text-center" : a === "right" ? "text-right" : "text-left");

// Las mismas medidas que el email de verdad (lib/email/blocks-html.ts), para que lo escrito encima se vea igual.
const TITLE_PX = { s: 20, m: 24, l: 30, xl: 38 } as const;
const TEXT_PX = { s: 13, m: 15, l: 17 } as const;
const SPACER_PX = { s: 12, m: 24, l: 40 } as const;
const HERO_PAD = { s: 40, m: 72, l: 112 } as const;
const IMG_RADIUS = { none: 0, s: 6, l: 12 } as const;
const BAND_PAD = { s: 12, m: 20, l: 32 } as const;
const font = (k: EmailFontKey | undefined, fallback: EmailFontKey) => EMAIL_FONTS[k ?? fallback]?.stack ?? EMAIL_FONTS[fallback].stack;

/** Color del pie sobre el fondo (como mutedOn de lib/email/blocks-html.ts). */
const mutedColor = (bg: string, preferred = "#8A8698") => (contrastRatio(preferred, bg) >= 3.5 ? preferred : mixHex(textOn(bg), bg, 0.25));

/** Las letras «web» del email (Playfair, Lora…), cargadas en el panel para verlas al escribir. */
function WebFonts({ keys }: { keys: (EmailFontKey | undefined)[] }) {
  const families = [...new Set(keys.map((k) => (k ? EMAIL_FONTS[k]?.web : null)).filter((f): f is NonNullable<typeof f> => !!f))];
  if (!families.length) return null;
  // eslint-disable-next-line @next/next/no-css-tags
  return <link rel="stylesheet" href={`/api/fonts/css?${families.map((f) => `family=${f}`).join("&")}&display=swap`} />;
}

/** El «Fondo» de un bloque (franja de color con su margen y sus esquinas), como en el email. */
function Band({ block: b, look, children }: { block: EmailBlock; look: EmailStyle; children: ReactNode }) {
  const band = "band" in b && b.band ? hexOr(b.band, "") : "";
  if (!band || !("band" in b)) return <>{children}</>;
  const pad = BAND_PAD[b.bandPad ?? "m"];
  return (
    <div style={{ backgroundColor: band, padding: `${pad}px ${pad + 4}px`, borderRadius: b.bandRound ? Math.max(8, Math.min(RADIUS_PX[look.radius], 16)) : 0 }}>
      {children}
    </div>
  );
}

const BLOCK_ICON: Record<EmailBlockType, LucideIcon> = {
  hero: PanelTop,
  title: Heading,
  text: AlignLeft,
  image: ImageIcon,
  button: MousePointerClick,
  spotlight: Sparkles,
  video: Film,
  columns: Columns2,
  social: Share2,
  divider: Minus,
  spacer: MoveVertical,
};

/** Una línea para reconocer el bloque en la estructura. */
function blockSummary(b: EmailBlock): string {
  const clip = (s: string) => s.replace(/[#*_>`\[\]()]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  switch (b.t) {
    case "title":
      return clip(b.text);
    case "text":
      return clip(b.body);
    case "button":
      return clip(b.label);
    case "image":
      return b.url ? "Con foto" : "Sin foto";
    case "spotlight":
    case "hero":
    case "video":
    case "columns":
      return clip(b.title);
    case "social":
      return `${Object.values(b.links).filter(Boolean).length} redes`;
    default:
      return "";
  }
}

/** ¿Pantalla ancha? (las 3 zonas: bloques, email y ajustes). */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1280px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

const DRAG_TYPE = "text/x-email-block";

/** Línea dorada donde caerá el bloque que se arrastra. */
const DropLine = () => <div className="my-1 h-0.5 rounded-full bg-[#d6bc88] shadow-[0_0_10px_#d6bc88]" aria-hidden />;

/**
 * El email escrito encima, en 3 zonas (en pantallas anchas):
 *   · izquierda: los bloques para añadir (se arrastran al email o se tocan) y la estructura del
 *     email (saltar a un bloque o reordenarlo arrastrando);
 *   · centro: el email como le llega (noche y oro), con su asunto, escrito donde está;
 *   · derecha: los ajustes del bloque elegido o, sin ninguno, el estilo de todo el email.
 * En el móvil y la tablet, el email solo, con «Añadir aquí» y los ajustes en una ventana.
 * Deshacer y rehacer (botones y Ctrl+Z / Ctrl+Y fuera de los campos de texto).
 */
export function InlineEmailEditor(p: {
  value: EmailDesign;
  onChange: (d: EmailDesign) => void;
  vars: (keyof EmailVars)[];
  brand: string;
  subject: string;
  onSubject: (s: string) => void;
  defaultSubject: string;
  /** Lo que se añade solo debajo (o «» si nada). */
  fixed: string;
  mode: "body" | "intro";
  palette: string[];
  socials: Partial<Record<SocialNetwork, string>>;
  siteUrl: string;
  videoUploads?: boolean;
  /** El mensaje del pie, escrito encima (newsletter): el mismo en todas; sin él, solo se dice lo que pone el email. */
  footer?: { message: string; onChange: (v: string) => void; placeholder: string; error: string | null };
  /** Un email automático (no la newsletter): sale con el marco de siempre o con el de su plantilla (`theme`). */
  automatic?: boolean;
  /** La plantilla con la que sale (email automático): su marco, sus colores y sus letras; sin ella, el marco de siempre. */
  theme?: EmailStyle | null;
  /** Lo que va encima del estilo (el selector de plantilla del email automático). */
  aside?: ReactNode;
}) {
  const blocks = p.value.blocks;
  const t = useT();
  const style = p.theme ?? p.value.style ?? DEFAULT_EMAIL_STYLE;
  // La newsletter se ve con su estilo entero (fondo, tarjeta, ancho…); los automáticos, dentro de su marco de siempre o,
  // con una plantilla elegida, dentro del de la plantilla (como la newsletter, pero con lo que el email pone solo).
  const newsletter = p.mode === "body" && !p.automatic;
  const framed = newsletter || !!p.theme;
  const wide = useWide();
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [adding, setAdding] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<{ at: number; zone: "mail" | "list" } | null>(null);
  const dragging = useRef<string | null>(null);
  const last = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const blockEls = useRef(new Map<string, HTMLDivElement>());

  // ── Deshacer / rehacer ──
  const valueRef = useRef(p.value);
  valueRef.current = p.value;
  const onChangeRef = useRef(p.onChange);
  onChangeRef.current = p.onChange;
  const hist = useRef<{ past: EmailDesign[]; future: EmailDesign[]; at: number }>({ past: [], future: [], at: 0 });
  const [, bump] = useState(0);
  /** merge: lo que se escribe seguido (menos de 1 s) cuenta como un solo paso. */
  const commit = (next: EmailDesign, merge = false) => {
    const h = hist.current;
    const now = Date.now();
    if (!merge || now - h.at > 1000) {
      h.past.push(valueRef.current);
      if (h.past.length > 100) h.past.shift();
    }
    h.at = merge ? now : 0;
    h.future = [];
    bump((x) => x + 1);
    p.onChange(next);
  };
  const undo = () => {
    const h = hist.current;
    const prev = h.past.pop();
    if (!prev) return;
    h.future.push(valueRef.current);
    h.at = 0;
    bump((x) => x + 1);
    onChangeRef.current(prev);
  };
  const redo = () => {
    const h = hist.current;
    const next = h.future.pop();
    if (!next) return;
    h.past.push(valueRef.current);
    h.at = 0;
    bump((x) => x + 1);
    onChangeRef.current(next);
  };
  const undoRef = useRef({ undo, redo });
  undoRef.current = { undo, redo };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      // En un campo de texto, deshace el navegador (letra a letra).
      if (t && (t.closest("input, textarea, select, [contenteditable='true']") || t.isContentEditable)) return;
      if (e.key === "Escape") {
        setSelected(null);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undoRef.current.undo();
      } else if (k === "y" || (k === "z" && e.shiftKey)) {
        e.preventDefault();
        undoRef.current.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ── Cambios ──
  const set = (next: EmailBlock[], merge = false) => commit({ ...p.value, blocks: next }, merge);
  /**
   * El estilo del email. Las burbujas (destacados) guardan su color al crearse: las que siguen con el color de antes
   * del estilo pasan al nuevo (las que se cambiaron a mano se quedan con el suyo).
   */
  const setStyle = (s: EmailStyle) =>
    commit(
      {
        ...p.value,
        style: s,
        blocks: blocks.map((b) =>
          b.t === "spotlight"
            ? { ...b, bg: b.bg.toUpperCase() === style.bubble.toUpperCase() ? s.bubble : b.bg, accent: b.accent.toUpperCase() === style.accent.toUpperCase() ? s.accent : b.accent }
            : b,
        ),
      },
      true,
    );
  const stylePanel = (open: boolean) => (
    <div className="space-y-2">
      {p.aside}
      {p.theme ? (
        <p className="card p-3 text-xs leading-relaxed text-muted"><Tr s={"Los colores, las letras y el marco son los de la plantilla elegida. Tu texto sale con ellos."} /></p>
      ) : (
        <StylePanel value={style} palette={p.palette} onChange={setStyle} defaultOpen={open} frame={newsletter} />
      )}
    </div>
  );
  const patch = (id: string, change: Partial<EmailBlock>) => set(blocks.map((b) => (b.id === id ? ({ ...b, ...change } as EmailBlock) : b)), true);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };
  /** Lleva el bloque `id` al hueco `to` (0 = arriba del todo, blocks.length = abajo del todo). */
  const moveTo = (id: string, to: number) => {
    const from = blocks.findIndex((b) => b.id === id);
    if (from < 0) return;
    const at = from < to ? to - 1 : to;
    if (at === from) return;
    const next = [...blocks];
    const [b] = next.splice(from, 1);
    next.splice(at, 0, b);
    set(next);
  };
  const focusBlock = (id: string) => {
    setSelected(id);
    requestAnimationFrame(() => blockEls.current.get(id)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const add = (at: number, t: EmailBlockType) => {
    if (blocks.length >= EMAIL_BLOCKS_MAX) return;
    const nb = newBlock(t, style);
    const b = { ...(nb.t === "social" ? { ...nb, links: { ...p.socials } } : nb), id: uid() } as EmailBlock;
    const next = [...blocks];
    next.splice(at, 0, b);
    set(next);
    setAdding(null);
    focusBlock(b.id);
    if (!wide && !["title", "text", "button", "image", "spotlight", "divider", "spacer", "hero"].includes(t)) setSheet(true);
  };
  const remove = (id: string) => {
    set(blocks.filter((x) => x.id !== id));
    if (selected === id) setSelected(null);
  };
  /** Tocar un bloque de la izquierda: va debajo del elegido (o al final). */
  const addHere = (t: EmailBlockType) => {
    const i = selected ? blocks.findIndex((b) => b.id === selected) : -1;
    add(i >= 0 ? i + 1 : blocks.length, t);
  };
  const openSettings = (id: string) => {
    setSelected(id);
    if (!wide) setSheet(true);
  };

  // ── Arrastrar ──
  const startDrag = (e: React.DragEvent, what: string, image?: HTMLElement | null) => {
    dragging.current = what;
    e.dataTransfer.setData(DRAG_TYPE, what);
    e.dataTransfer.effectAllowed = what.startsWith("new:") ? "copy" : "move";
    if (image) e.dataTransfer.setDragImage(image, 24, 16);
  };
  const overItem = (e: React.DragEvent, i: number, zone: "mail" | "list") => {
    if (!dragging.current) return;
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const at = e.clientY < r.top + r.height / 2 ? i : i + 1;
    if (dropAt?.at !== at || dropAt.zone !== zone) setDropAt({ at, zone });
  };
  const endDrag = () => {
    dragging.current = null;
    setDropAt(null);
  };
  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    const what = dragging.current;
    const at = dropAt?.at;
    endDrag();
    if (!what || at === undefined) return;
    if (what.startsWith("new:")) add(at, what.slice(4) as EmailBlockType);
    else moveTo(what.slice(5), at);
  };

  /** Pone una variable ({nombre}…) donde está el cursor (en el último sitio en que escribió). */
  const insertVar = (k: keyof EmailVars) => {
    const el = last.current;
    const token = `{${k}}`;
    if (!el || !document.body.contains(el)) {
      void navigator.clipboard?.writeText(token).catch(() => {});
      return;
    }
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    setter?.call(el, el.value.slice(0, start) + token + el.value.slice(end));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
    el.setSelectionRange(start + token.length, start + token.length);
  };

  const AddHere = ({ at }: { at: number }) =>
    wide || blocks.length >= EMAIL_BLOCKS_MAX ? null : (
      <div className="relative flex justify-center py-1.5">
        <button
          type="button"
          onClick={() => setAdding(adding === at ? null : at)}
          className="inline-flex items-center gap-1 rounded-full border border-[#d6bc88]/30 px-3 py-1 text-[0.72rem] text-[#d6bc88]/80 opacity-60 transition hover:opacity-100"
        >
          <Plus className="h-3.5 w-3.5" />{" "}<Tr s={"Añadir aquí"} /></button>
        {adding === at && (
          <div className="absolute top-full z-20 mt-1 grid w-[min(22rem,90vw)] grid-cols-2 gap-1 rounded-2xl border border-line bg-white p-2 text-ink shadow-lift sm:grid-cols-3">
            {ADD.map((t) => (
              <button key={t} type="button" onClick={() => add(at, t)} className="rounded-xl px-2.5 py-2 text-left text-sm hover:bg-sand">
                <Tr s={BLOCK_LABEL[t]} />
              </button>
            ))}
          </div>
        )}
      </div>
    );

  const editing = selected ? blocks.find((b) => b.id === selected) ?? null : null;
  const canUndo = hist.current.past.length > 0;
  const canRedo = hist.current.future.length > 0;

  /** Los ajustes de un bloque: el editor de bloques con solo ese bloque. */
  const settingsFor = (b: EmailBlock) => (
    <BlockSettings block={b} style={style} palette={p.palette} videoUploads={p.videoUploads} onChange={(nb) => set(blocks.map((x) => (x.id === b.id ? nb : x)), true)} />
  );

  const full = blocks.length >= EMAIL_BLOCKS_MAX;

  return (
    <div className="min-[1280px]:mx-[max(-12rem,min(0px,calc(36rem+124px+1.5rem-50vw)))]">
      <div className="min-[1280px]:grid min-[1280px]:grid-cols-[12rem_minmax(0,1fr)_17.5rem] min-[1280px]:items-start min-[1280px]:gap-4 min-[1600px]:grid-cols-[14rem_minmax(0,1fr)_20rem]">
        {/* ── Izquierda: bloques y estructura ── */}
        {wide && (
          <aside className="mail-side sticky top-20 max-h-[calc(100dvh-6rem)] space-y-4 overflow-y-auto">
            <div className="card p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted"><Tr s={"Bloques"} /></p>
              <div className="grid grid-cols-2 gap-1.5">
                {ADD.map((t) => {
                  const Icon = BLOCK_ICON[t];
                  return (
                    <button
                      key={t}
                      type="button"
                      draggable={!full}
                      disabled={full}
                      onDragStart={(e) => startDrag(e, `new:${t}`)}
                      onDragEnd={endDrag}
                      onClick={() => addHere(t)}
                      title={`Arrástralo al email, o tócalo y va ${selected ? "debajo del bloque elegido" : "al final"}`}
                      className="mail-tool flex cursor-grab flex-col items-center gap-1 rounded-xl px-1.5 py-2.5 text-center text-[0.72rem] font-medium active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.6} />
                      <Tr s={BLOCK_LABEL[t]} />
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[0.7rem] leading-snug text-muted">{full ? `Máximo ${EMAIL_BLOCKS_MAX} bloques.` : <Tr s={"Arrástralo al email o tócalo."} />}</p>
            </div>

            <div className="card p-3" onDragOver={(e) => dragging.current && blocks.length === 0 && (e.preventDefault(), setDropAt({ at: 0, zone: "list" }))} onDrop={drop}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted"><Tr s={"Estructura"} /></p>
              {blocks.length === 0 ? (
                <p className="text-xs text-muted"><Tr s={"Aún no hay bloques."} /></p>
              ) : (
                <ol className="space-y-0.5">
                  {blocks.map((b, i) => {
                    const Icon = BLOCK_ICON[b.t];
                    const sum = blockSummary(b);
                    return (
                      <li key={b.id} onDragOver={(e) => overItem(e, i, "list")} onDrop={drop}>
                        {dropAt?.zone === "list" && dropAt.at === i && <DropLine />}
                        <button
                          type="button"
                          draggable
                          onDragStart={(e) => startDrag(e, `move:${b.id}`)}
                          onDragEnd={endDrag}
                          onClick={() => focusBlock(b.id)}
                          aria-current={selected === b.id ? "true" : undefined}
                          className="mail-row flex w-full cursor-grab items-center gap-2 rounded-lg px-1.5 py-1.5 text-left text-xs active:cursor-grabbing"
                        >
                          <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-40" />
                          <Icon className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          <span className="min-w-0 flex-1 truncate">
                            <span className="font-semibold"><Tr s={BLOCK_LABEL[b.t]} /></span>
                            {sum && <span className="text-muted"> · <Tr s={sum} /></span>}
                          </span>
                        </button>
                        {dropAt?.zone === "list" && dropAt.at === blocks.length && i === blocks.length - 1 && <DropLine />}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </aside>
        )}

        {/* ── Centro: el email ── */}
        <div className={`min-w-0 ${wide ? "" : "mx-auto max-w-3xl"}`}>
          {!wide && <div className="mb-4">{stylePanel(false)}</div>}
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
            {p.vars.length > 0 && (
              <>
                <span><Tr s={"Toca para ponerlo donde escribes:"} /></span>
                {p.vars.map((k) => (
                  <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insertVar(k)} className="chip" title={`Se cambia solo por ${VAR_LABEL[k]?.toLowerCase() ?? k}`}>
                    <Tr s={VAR_LABEL[k] ?? k} /> <code className="opacity-60">{`{${k}}`}</code>
                  </button>
                ))}
              </>
            )}
            <span className="ml-auto inline-flex gap-1">
              <button type="button" onClick={undo} disabled={!canUndo} className="btn btn-ghost btn-sm disabled:opacity-30" aria-label="Deshacer" title="Deshacer (Ctrl+Z)">
                <Undo2 className="h-4 w-4" /> <span className="hidden sm:inline"><Tr s={"Deshacer"} /></span>
              </button>
              <button type="button" onClick={redo} disabled={!canRedo} className="btn btn-ghost btn-sm disabled:opacity-30" aria-label="Rehacer" title="Rehacer (Ctrl+Y)">
                <Redo2 className="h-4 w-4" /> <span className="hidden sm:inline"><Tr s={"Rehacer"} /></span>
              </button>
            </span>
          </div>

          <div
            className="mail-canvas overflow-hidden rounded-[1.6rem] border border-line shadow-lift"
            onFocusCapture={(e) => {
              const t = e.target;
              if (t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type === "text")) last.current = t;
            }}
          >
            {/* Como en el buzón: de quién y el asunto. */}
            <div className="border-b border-[#2C2D48] bg-[#120F30] px-4 py-3 text-sm sm:px-6">
              <p className="text-xs text-[#ABA6BC]"><Tr s={"De:"} />{" "}<span className="text-[#E4DAC6]"><Tr s={p.brand} /></span>
              </p>
              <label className="mt-1 flex items-center gap-2">
                <span className="shrink-0 text-xs text-[#ABA6BC]"><Tr s={"Asunto:"} /></span>
                <input
                  type="text"
                  value={p.subject}
                  onChange={(e) => p.onSubject(e.target.value)}
                  maxLength={150}
                  placeholder={p.defaultSubject}
                  aria-label="Asunto"
                  className={`w-full px-2 py-1 text-[1rem] font-semibold text-[#F4EBD8] ${inline}`}
                />
              </label>
            </div>

            <WebFonts keys={[style.headingFont, style.bodyFont, ...blocks.map((b) => ("font" in b ? b.font : undefined))]} />
            <div
              className={framed ? "px-2 py-8 sm:px-3" : "mail-sky px-3 py-10 sm:px-8 min-[1280px]:px-4 min-[1600px]:px-8"}
              style={framed ? { backgroundImage: "none", ...patternCss(style) } : undefined}
              onMouseDown={(e) => {
                // Tocar fuera de los bloques: vuelve al estilo del email.
                if (!(e.target as HTMLElement).closest("[data-email-block]")) setSelected(null);
              }}
            >
              <div className="mx-auto" style={{ maxWidth: framed ? style.width : 560 }}>
                {framed ? (
                  // Como el email de verdad (lib/email/design-layout.ts): su nombre arriba y la tarjeta con su estilo.
                  <p className="px-1.5 pb-5 text-[20px] tracking-[0.02em]" style={{ fontFamily: font(style.headingFont, "georgia"), color: contrastRatio(style.heading, style.bg) >= 3 ? style.heading : textOn(style.bg) }}>
                    <Tr s={p.brand} />
                  </p>
                ) : (
                  <div className="mb-6 text-center font-serif">
                    <p className="text-[0.62rem] tracking-[0.6em] text-[#d6bc88]">✦ ✦ ✦</p>
                    <p className="mt-2 text-[1.5rem] tracking-[0.08em] text-[#EDD7A6]"><Tr s={p.brand} /></p>
                  </div>
                )}
                <div className={framed ? "" : "rounded-[24px] border border-[#6E5B3A] p-[5px]"}>
                  <div
                    className={framed ? "px-5 py-8 sm:px-8" : "rounded-[19px] border border-[#2C2D48] bg-[#12132A] px-4 py-8 sm:px-8 min-[1280px]:px-5"}
                    style={{
                      ...(framed
                        ? {
                            backgroundColor: style.content,
                            border: `1px solid ${mixHex(style.bg, style.text, 0.08)}`,
                            borderRadius: RADIUS_PX[style.radius],
                            ...cornerCss({ bg: style.content, pattern: style.cornerPattern, patternColor: style.patternColor, patternStrength: style.patternStrength, pos: style.cornerPos }),
                          }
                        : {}),
                      color: style.text,
                      fontFamily: font(style.bodyFont, "system"),
                      fontSize: 15,
                      lineHeight: 1.65,
                      ["--c-text" as string]: style.text,
                      ["--c-gold" as string]: style.accent,
                      ["--c-bg" as string]: framed ? style.content : "#12132A",
                      ["--c-muted" as string]: mixHex(style.text, framed ? style.content : "#12132A", 0.4),
                    }}
                    onDragOver={(e) => {
                      if (!dragging.current) return;
                      e.preventDefault();
                      if (blocks.length === 0 && dropAt?.at !== 0) setDropAt({ at: 0, zone: "mail" });
                    }}
                    onDrop={drop}
                  >
                    {p.mode === "intro" && blocks.length === 0 && (
                      <p className={`mb-2 text-center text-xs ${framed ? "" : "text-[#ABA6BC]"}`} style={framed ? { color: mutedColor(style.content) } : undefined}><Tr s={"Tu texto va aquí arriba, antes de lo que el email pone solo. Añade un bloque si quieres escribir algo."} /></p>
                    )}
                    {wide && blocks.length === 0 && (
                      <div className={`rounded-2xl border border-dashed px-4 py-10 text-center text-sm ${framed ? "" : "border-[#d6bc88]/40 text-[#ABA6BC]"}`} style={framed ? { borderColor: rgba(mutedColor(style.content), 40), color: mutedColor(style.content) } : undefined}><Tr s={"Arrastra aquí un bloque de la izquierda, o tócalo."} /></div>
                    )}
                    <AddHere at={0} />
                    {blocks.map((b, i) => (
                      <div key={b.id}>
                        {dropAt?.zone === "mail" && dropAt.at === i && <DropLine />}
                        <div
                          ref={(el) => {
                            if (el) blockEls.current.set(b.id, el);
                            else blockEls.current.delete(b.id);
                          }}
                          className={`group/block relative rounded-xl py-2 transition ${selected === b.id ? "ring-1 ring-[#d6bc88]/70 ring-offset-4 ring-offset-transparent" : "hover:ring-1 hover:ring-[#d6bc88]/25"}`}
                          data-email-block={b.t}
                          onMouseDownCapture={() => setSelected(b.id)}
                          onFocusCapture={() => setSelected(b.id)}
                          onDragOver={(e) => overItem(e, i, "mail")}
                          onDrop={drop}
                        >
                          {/* La barra del bloque */}
                          <div
                            className={`absolute -top-3 right-0 z-10 flex items-center gap-0.5 rounded-full border border-line bg-white px-1 py-0.5 text-ink shadow-soft transition group-hover/block:opacity-100 group-focus-within/block:opacity-100 ${selected === b.id ? "opacity-100" : "opacity-0"}`}
                          >
                            {wide && (
                              <span
                                draggable
                                onDragStart={(e) => startDrag(e, `move:${b.id}`, blockEls.current.get(b.id))}
                                onDragEnd={endDrag}
                                className="grid h-7 w-7 cursor-grab place-items-center rounded-full hover:bg-sand active:cursor-grabbing"
                                title="Arrastra para moverlo"
                                aria-hidden
                              >
                                <GripVertical className="h-3.5 w-3.5" />
                              </span>
                            )}
                            <span className="px-2 text-[0.68rem] font-semibold text-muted"><Tr s={BLOCK_LABEL[b.t]} /></span>
                            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="grid h-7 w-7 place-items-center rounded-full hover:bg-sand disabled:opacity-30" aria-label="Subir">
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} className="grid h-7 w-7 place-items-center rounded-full hover:bg-sand disabled:opacity-30" aria-label="Bajar">
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            {!wide && (
                              <button type="button" onClick={() => openSettings(b.id)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-sand" aria-label="Ajustes" title="Colores, tamaños y más">
                                <Settings2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button type="button" onClick={() => remove(b.id)} className="grid h-7 w-7 place-items-center rounded-full text-rose hover:bg-sand" aria-label="Borrar">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <BlockOnMail block={b} look={style} patch={(c) => patch(b.id, c)} onSettings={() => openSettings(b.id)} />
                        </div>
                        {dropAt?.zone === "mail" && dropAt.at === blocks.length && i === blocks.length - 1 && <DropLine />}
                        <AddHere at={i + 1} />
                      </div>
                    ))}

                    {/* Lo que el email pone solo */}
                    {p.fixed && !newsletter && (
                      <div className={`mt-4 rounded-2xl border border-dashed px-4 py-4 text-center ${framed ? "" : "border-[#d6bc88]/35"}`} style={framed ? { borderColor: rgba(mutedColor(style.content), 40) } : undefined}>
                        <p className={`text-[0.62rem] uppercase tracking-[0.3em] ${framed ? "" : "text-[#d6bc88]"}`} style={framed ? { color: style.heading } : undefined}><Tr s={"Esto lo pone el email solo"} /></p>
                        <p className={`mt-1.5 text-[0.82rem] leading-relaxed ${framed ? "" : "text-[#ABA6BC]"}`} style={framed ? { color: mutedColor(style.content) } : undefined}><Tr s={p.fixed} /></p>
                      </div>
                    )}
                  </div>
                </div>
                {newsletter ? (
                  p.footer ? (
                    // El pie, como sale en el email: su mensaje se escribe aquí (vale para todas las newsletters).
                    <div className="px-1.5 pt-[22px] text-[12px] leading-[1.6]" style={{ color: mutedColor(style.bg), fontFamily: font(style.bodyFont, "system") }}>
                      <Grow value={p.footer.message} onChange={p.footer.onChange} placeholder={p.footer.placeholder} label={t("Mensaje del pie")} maxLength={400} className="!px-1 text-[12px] leading-[1.6]" style={{ color: mutedColor(style.bg) }} />
                      <p className="px-1"><span className="underline">{t("Darme de baja")}</span>.</p>
                      <p className="px-1 opacity-80"><Tr s={"Y debajo, tus datos legales (nombre, dirección y email)."} /></p>
                      <p className="mt-2 px-1 text-[11px] opacity-70"><Tr s={"Este mensaje es el mismo en todas tus newsletters: si lo cambias aquí, cambia en todas."} /></p>
                      {p.footer.error && <p className="mt-1 px-1 text-[11px] text-rose" role="alert"><Tr s={p.footer.error} /></p>}
                    </div>
                  ) : (
                    p.fixed && (
                      <div className="mt-4 rounded-2xl border border-dashed px-4 py-3 text-[12px] leading-relaxed" style={{ borderColor: rgba(mutedColor(style.bg), 35), color: mutedColor(style.bg) }}>
                        <p className="text-[0.62rem] uppercase tracking-[0.3em]"><Tr s={"Esto lo pone el email solo"} /></p>
                        <p className="mt-1"><Tr s={p.fixed} /></p>
                      </div>
                    )
                  )
                ) : framed ? null : (
                  <p className="mt-5 text-center text-[0.7rem] tracking-[0.5em] text-[#6E5B3A]">✦</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Derecha: ajustes del bloque elegido o estilo del email ── */}
        {wide && (
          <aside className="mail-side sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            {editing ? (
              <div className="card p-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold"><Tr s={"Ajustes ·"} />{" "}<Tr s={BLOCK_LABEL[editing.t]} /></p>
                  <button type="button" onClick={() => setSelected(null)} className="grid h-8 w-8 place-items-center rounded-full hover:bg-sand" aria-label="Cerrar los ajustes" title="Volver al estilo del email (Esc)">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {settingsFor(editing)}
              </div>
            ) : (
              <div className="space-y-2">
                {stylePanel(true)}
                <p className="px-1 text-[0.7rem] leading-snug text-muted"><Tr s={"Toca un bloque del email para cambiar sus ajustes."} /></p>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Móvil y tablet: los ajustes de un bloque en una ventana */}
      {!wide && sheet && editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6" onClick={() => setSheet(false)}>
          <div className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-4 text-ink shadow-lift sm:rounded-3xl sm:p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold"><Tr s={"Ajustes ·"} />{" "}<Tr s={BLOCK_LABEL[editing.t]} /></p>
              <button type="button" onClick={() => setSheet(false)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-sand" aria-label="Cerrar">
                <X className="h-4 w-4" />
              </button>
            </div>
            {settingsFor(editing)}
            <button type="button" onClick={() => setSheet(false)} className="btn btn-primary mt-4 w-full"><Tr s={"Listo"} /></button>
          </div>
        </div>
      )}
    </div>
  );
}

/** El texto con formato de un bloque, con su color, su letra, su tamaño y su alineación. */
function StyledBody({ value, onChange, label, placeholder, color, fontKey, fallbackFont, size = 15, align }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; color: string; fontKey?: EmailFontKey; fallbackFont: EmailFontKey; size?: number; align?: string }) {
  return (
    <div className={alignClass(align)} style={{ color, fontFamily: font(fontKey, fallbackFont), ["--c-text" as string]: color, ["--mail-size" as string]: `${size}px` }}>
      <Body value={value} onChange={onChange} label={label} placeholder={placeholder} />
    </div>
  );
}

/** Un botón como sale en el email (sus colores, su forma y su ancho), con su texto escrito encima. */
function MailButton({ label, onLabel, colors, pill, radius, full, align, fontKey }: { label: string; onLabel: (v: string) => void; colors: { bg: string; fg: string; outline: boolean }; pill: boolean; radius: number; full?: boolean; align?: string; fontKey: EmailFontKey }) {
  const t = useT();
  const r = pill ? 999 : Math.min(radius, 8);
  return (
    <div className={alignClass(align)}>
      <span className={`${full ? "flex" : "inline-flex"} justify-center`} style={{ backgroundColor: colors.outline ? "transparent" : colors.bg, border: `2px solid ${colors.bg}`, borderRadius: r }}>
        <input
          type="text"
          value={label}
          onChange={(e) => onLabel(e.target.value)}
          placeholder={t("Texto del botón")}
          aria-label={t("Texto del botón")}
          maxLength={40}
          size={Math.max(12, label.length + 2)}
          className="bg-transparent px-[24px] py-[11px] text-center text-[15px] font-semibold leading-[1.2] outline-none placeholder:opacity-50"
          style={{ color: colors.fg, fontFamily: font(fontKey, "system"), borderRadius: r, width: full ? "100%" : undefined }}
        />
      </span>
    </div>
  );
}

/** El enlace de un botón, debajo y pequeño (no sale en el email: es a dónde lleva). */
function LinkLine({ value, onChange, label, color }: { value: string; onChange: (v: string) => void; label: string; color: string }) {
  const t = useT();
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={t("Enlace del botón: https://…")}
      aria-label={t(label)}
      className={`mx-auto mt-2 block w-full max-w-sm px-2 py-1 text-center text-xs opacity-70 focus:opacity-100 ${inline}`}
      style={{ color }}
    />
  );
}

/** Un bloque tal y como sale en el email (con su estilo y sus ajustes), con lo que se escribe encima. */
function BlockOnMail({ block: b, look, patch, onSettings }: { block: EmailBlock; look: EmailStyle; patch: (c: Partial<EmailBlock>) => void; onSettings: () => void }) {
  const t = useT();
  const radius = RADIUS_PX[look.radius];
  const under = "band" in b && b.band ? hexOr(b.band, look.content) : look.content;
  switch (b.t) {
    case "title": {
      const h = (
        <Grow
          value={b.text}
          onChange={(text) => patch({ text })}
          placeholder={t("Un título")}
          label={t("Título")}
          maxLength={140}
          className={`leading-[1.25] ${alignClass(b.align)}`}
          style={{ fontFamily: font(b.font, look.headingFont), fontSize: TITLE_PX[b.size ?? "m"], color: hexOr(b.color, look.heading) }}
        />
      );
      return b.bg ? <div style={{ backgroundColor: hexOr(b.bg, look.content), padding: "14px 18px", borderRadius: Math.min(radius, 12) }}>{h}</div> : h;
    }
    case "text":
      return (
        <Band block={b} look={look}>
          <StyledBody value={b.body} onChange={(body) => patch({ body })} label={t("Texto")} color={hexOr(b.color, look.text)} fontKey={b.font} fallbackFont={look.bodyFont} size={TEXT_PX[b.size ?? "m"]} align={b.align} />
        </Band>
      );
    case "button":
      return (
        <Band block={b} look={look}>
          <MailButton label={b.label} onLabel={(label) => patch({ label })} colors={buttonColors(b, look)} pill={(b.style ?? "pill") === "pill"} radius={radius} full={b.full} align={b.align} fontKey={look.bodyFont} />
          <LinkLine value={b.href} onChange={(href) => patch({ href })} label="Enlace del botón" color={mixHex(look.text, under, 0.3)} />
        </Band>
      );
    case "image":
      return (
        <Band block={b} look={look}>
          <Photo url={b.url} onChange={(url) => patch({ url })} className={b.width === "narrow" ? "mx-auto max-w-[320px]" : ""} radius={IMG_RADIUS[b.radius ?? "l"]} />
        </Band>
      );
    case "divider":
      if (b.style === "stars") return <p className="my-5 text-center text-[14px] tracking-[10px]" style={{ color: hexOr(b.color, look.accent) }}>✦✦✦</p>;
      return <hr className="my-5 border-0" style={{ borderTop: `1px ${b.style === "dashed" ? "dashed" : "solid"} ${hexOr(b.color, "#6E5B3A")}` }} />;
    case "spacer":
      return <div style={{ height: SPACER_PX[b.size] }} aria-label={t("Espacio")} />;
    case "spotlight": {
      const bg = hexOr(b.bg, look.bubble);
      const accent = hexOr(b.accent, look.accent);
      return (
        <div
          className="px-[22px] py-5"
          style={{
            ...patternCss({ bg, pattern: look.bubblePattern, patternColor: look.patternColor, patternStrength: look.patternStrength }),
            borderRadius: radius ? Math.min(radius, 14) : 0,
            ...(b.border === "left" ? { borderLeft: `4px solid ${accent}` } : b.border === "box" ? { border: `1px solid ${accent}` } : {}),
          }}
        >
          <div className="flex items-start gap-2">
            <input type="text" value={b.icon} onChange={(e) => patch({ icon: e.target.value })} aria-label={t("Icono")} maxLength={4} className={`w-10 px-1 py-0.5 text-center text-[22px] ${inline}`} />
            <div className="min-w-0 flex-1">
              <Grow
                value={b.title}
                onChange={(title) => patch({ title })}
                placeholder={t("Título del destacado")}
                label={t("Título del destacado")}
                maxLength={120}
                className="text-[19px] leading-[1.3]"
                style={{ fontFamily: font(look.headingFont, "georgia"), color: hexOr(b.color, accent === bg ? look.heading : accent) }}
              />
              <StyledBody value={b.body} onChange={(body) => patch({ body })} label={t("Texto del destacado")} placeholder={t("Lo que no se tiene que perder…")} color={hexOr(b.color, look.text)} fallbackFont={look.bodyFont} />
            </div>
          </div>
        </div>
      );
    }
    case "hero": {
      const overlay = hexOr(b.overlay, "#0A0B1C");
      const fg = hexOr(b.color, "#FFFFFF");
      const pad = HERO_PAD[b.height] ?? HERO_PAD.m;
      return (
        <div className="relative overflow-hidden" style={{ backgroundColor: overlay, borderRadius: radius }}>
          {b.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          {b.image && <div className="pointer-events-none absolute inset-0" style={{ backgroundColor: rgba(overlay, b.opacity) }} />}
          <div className={`relative space-y-3 px-8 ${b.align === "center" ? "text-center" : "text-left"}`} style={{ paddingTop: pad, paddingBottom: pad }}>
            <Grow value={b.title} onChange={(title) => patch({ title })} placeholder={t("Título de la portada")} label={t("Título de la portada")} maxLength={120} className="leading-[1.15]" style={{ fontFamily: font(b.font, look.headingFont), fontSize: b.height === "s" ? 28 : 36, color: fg }} />
            <Grow value={b.subtitle} onChange={(subtitle) => patch({ subtitle })} placeholder={t("Subtítulo")} label={t("Subtítulo de la portada")} maxLength={240} className="text-[16px] leading-[1.5]" style={{ fontFamily: font(look.bodyFont, "system"), color: fg }} />
            {!!b.buttonLabel && (
              <MailButton label={b.buttonLabel} onLabel={(buttonLabel) => patch({ buttonLabel })} colors={buttonColors({ style: "pill", bg: b.buttonBg ?? fg, color: b.buttonColor ?? overlay }, look)} pill radius={radius} align={b.align} fontKey={look.bodyFont} />
            )}
          </div>
          <PhotoButtons url={b.image} onChange={(image) => patch({ image })} label="Foto de fondo" />
        </div>
      );
    }
    case "columns": {
      const photo = <Photo url={b.image} onChange={(image) => patch({ image })} radius={IMG_RADIUS.l} className="min-h-40" label={t("Foto de la columna")} />;
      const text = (
        <div className="min-w-0">
          <Grow value={b.title} onChange={(title) => patch({ title })} placeholder={t("Título de la columna")} label={t("Título de la columna")} maxLength={120} className="text-[20px] leading-[1.3]" style={{ fontFamily: font(look.headingFont, "georgia"), color: look.heading }} />
          <StyledBody value={b.body} onChange={(body) => patch({ body })} label={t("Texto de la columna")} color={look.text} fallbackFont={look.bodyFont} />
          {b.buttonLabel ? (
            <div className="mt-3">
              <MailButton label={b.buttonLabel} onLabel={(buttonLabel) => patch({ buttonLabel: buttonLabel || undefined })} colors={buttonColors({ style: "pill" }, look)} pill radius={radius} align="left" fontKey={look.bodyFont} />
              <LinkLine value={b.buttonHref ?? ""} onChange={(v) => patch({ buttonHref: v || undefined })} label="Enlace del botón de la columna" color={mixHex(look.text, under, 0.3)} />
            </div>
          ) : (
            <button type="button" onClick={() => patch({ buttonLabel: t("Saber más") })} className="mt-2 text-xs underline underline-offset-4 opacity-60 hover:opacity-100">
              <Tr s={"+ Añadir un botón"} />
            </button>
          )}
        </div>
      );
      return (
        <Band block={b} look={look}>
          <div className="grid gap-5 sm:grid-cols-2 sm:items-start">
            {b.side === "right" ? (
              <>
                {text}
                {photo}
              </>
            ) : (
              <>
                {photo}
                {text}
              </>
            )}
          </div>
        </Band>
      );
    }
    case "social": {
      const color = hexOr(b.color, look.accent);
      const links = SOCIAL_NETWORKS.filter((n) => b.links[n]?.trim());
      return (
        <Band block={b} look={look}>
          <button type="button" onClick={onSettings} className={`block w-full py-2 leading-[2.6] ${alignClass(b.align)}`} title={t("Cambiar tus redes")}>
            {links.length ? (
              links.map((n) => (
                <span key={n} className="mx-[3px] inline-block rounded-full px-[14px] py-[7px] text-[13px] font-semibold leading-[1.2]" style={{ border: `1px solid ${color}`, color }}>
                  {n === "web" ? "Mi web" : SOCIAL_NETWORK_LABEL[n]}
                </span>
              ))
            ) : (
              <span className="text-sm opacity-60"><Tr s={"Toca para poner tus redes"} /></span>
            )}
          </button>
        </Band>
      );
    }
    case "video":
      return (
        <Band block={b} look={look}>
          <button type="button" onClick={onSettings} className="block w-full text-center" title={t("Cambiar el vídeo")}>
            {b.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.cover} alt="" className="mx-auto block w-full rounded-[12px]" />
            ) : (
              <span className="grid h-[220px] place-items-center rounded-[12px] bg-[#0A0B1C] text-[46px] text-white">▶</span>
            )}
            <span className="mt-2.5 block text-[15px] font-semibold" style={{ color: look.accent }}>
              ▶︎ {b.title.trim() || (b.url || b.src ? t("Ver el vídeo") : t("Falta el vídeo: toca para ponerlo"))}
            </span>
          </button>
        </Band>
      );
  }
}
