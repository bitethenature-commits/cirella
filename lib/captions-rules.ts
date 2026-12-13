/**
 * Subtítulos de los vídeos: lo puro (sin BD ni red). Lo usan lib/captions.ts, la ruta /api/subtitulos,
 * el reproductor (components/media/caption-tracks.tsx) y el panel.
 */

export const CAPTION_LANGS = ["de", "en", "es"] as const;
export type CaptionLang = (typeof CAPTION_LANGS)[number];

/** Nombre de cada idioma en su propio idioma (lo que sale en el menú del reproductor). */
export const CAPTION_LABEL: Record<CaptionLang, string> = { de: "Deutsch", en: "English", es: "Español" };

/** Un subtítulo: desde `s` hasta `e` (milisegundos) y su texto en cada idioma ("" = falta). */
export type Cue = { s: number; e: number; de: string; en: string; es: string };

export const isCaptionLang = (v: unknown): v is CaptionLang => typeof v === "string" && (CAPTION_LANGS as readonly string[]).includes(v);

/** Lo guardado en la BD, tolerante: lo que no tiene forma de subtítulo se descarta. */
export function readCues(raw: unknown): Cue[] {
  if (!Array.isArray(raw)) return [];
  const out: Cue[] = [];
  for (const c of raw) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    if (typeof o.s !== "number" || typeof o.e !== "number") continue;
    const txt = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
    out.push({ s: o.s, e: o.e, de: txt("de"), en: txt("en"), es: txt("es") });
  }
  return out;
}

/** Idiomas que ya tienen todos sus subtítulos escritos. */
export function readyLangs(cues: Cue[]): CaptionLang[] {
  if (!cues.length) return [];
  return CAPTION_LANGS.filter((l) => cues.every((c) => c[l].trim() !== ""));
}

/** Una palabra con su momento, tal como la devuelve la transcripción (milisegundos). */
export type TimedWord = { text: string; start: number; end: number };

const MAX_CHARS = 84; // dos líneas de unos 42 caracteres
const MAX_MS = 6000;
const PAUSE_MS = 800;
const MIN_MS = 1000;

/**
 * Junta las palabras en subtítulos cortos: como mucho unas dos líneas y 6 segundos, y se corta al
 * acabar una frase o en una pausa. Cada uno dura al menos un segundo (sin pisar al siguiente).
 */
export function buildCues(words: TimedWord[], lang: string): Cue[] {
  const groups: TimedWord[][] = [];
  let cur: TimedWord[] = [];
  const len = (g: TimedWord[]) => g.reduce((n, w) => n + w.text.length + 1, 0);
  for (const w of words) {
    if (!w.text.trim()) continue;
    if (cur.length) {
      const prev = cur[cur.length - 1];
      const tooLong = len(cur) + w.text.length > MAX_CHARS || w.end - cur[0].start > MAX_MS;
      const pause = w.start - prev.end > PAUSE_MS;
      if (tooLong || pause) {
        groups.push(cur);
        cur = [];
      }
    }
    cur.push(w);
    if (/[.!?…]["»”)]?$/.test(w.text) && len(cur) > 20) {
      groups.push(cur);
      cur = [];
    }
  }
  if (cur.length) groups.push(cur);

  const src = isCaptionLang(lang) ? lang : null;
  const cues: Cue[] = groups.map((g) => {
    const text = g.map((w) => w.text).join(" ");
    return { s: g[0].start, e: g[g.length - 1].end, de: src === "de" ? text : "", en: src === "en" ? text : "", es: src === "es" ? text : "" };
  });
  for (let i = 0; i < cues.length; i++) {
    const next = cues[i + 1]?.s ?? Number.POSITIVE_INFINITY;
    if (cues[i].e - cues[i].s < MIN_MS) cues[i].e = Math.min(cues[i].s + MIN_MS, next);
  }
  return cues;
}

/** El texto original de un subtítulo (en el idioma en que se habla en el vídeo). */
export function cueSourceText(c: Cue, lang: string | null): string {
  return isCaptionLang(lang) ? c[lang] : c.de || c.en || c.es;
}

function stamp(ms: number): string {
  const t = Math.max(0, Math.round(ms));
  const h = Math.floor(t / 3600000);
  const m = Math.floor((t % 3600000) / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const r = t % 1000;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(h)}:${two(m)}:${two(s)}.${String(r).padStart(3, "0")}`;
}

/** Tiempo corto para el panel: «1:05» o «1:02:05». */
export function shortStamp(ms: number): string {
  const t = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** El archivo WebVTT de un idioma. El texto no puede llevar «-->» ni etiquetas: se limpian. */
export function toVtt(cues: Cue[], lang: CaptionLang): string {
  const clean = (s: string) => s.replace(/-->/g, "→").replace(/[<>]/g, "").replace(/\r/g, "").replace(/\n{2,}/g, "\n").trim();
  const parts = ["WEBVTT", ""];
  cues.forEach((c, i) => {
    const text = clean(c[lang]);
    if (!text) return;
    parts.push(String(i + 1), `${stamp(c.s)} --> ${stamp(c.e)}`, text, "");
  });
  return parts.join("\n");
}

/**
 * Qué vídeo es, tal como lo pide el reproductor:
 *   f:<id de ProductFile>               → cursos, materiales y publicaciones de la membresía
 *   p:<id del elemento>:<n.º de archivo> → Portal de Noticias
 *   v:<creadora>/<archivo>               → vídeo subido a una página o a una publicación (/media/video/…)
 */
export type CaptionTarget = { kind: "f"; id: string } | { kind: "p"; id: string; index: number } | { kind: "v"; segments: [string, string] };

export function parseCaptionTarget(raw: string | null | undefined): CaptionTarget | null {
  if (!raw || raw.length > 200) return null;
  let m = /^f:([a-z0-9]{10,40})$/.exec(raw);
  if (m) return { kind: "f", id: m[1] };
  m = /^p:([a-z0-9]{10,40}):(\d{1,2})$/.exec(raw);
  if (m) return { kind: "p", id: m[1], index: Number(m[2]) };
  m = /^v:([a-z0-9]{10,40})\/([a-f0-9]{24}\.(?:mp4|mov|m4v))$/.exec(raw);
  if (m) return { kind: "v", segments: [m[1], m[2]] };
  return null;
}

/** El destino «v:…» de una dirección /media/video/<creadora>/<archivo>, o null. */
export function pageVideoTarget(src: string): string | null {
  const m = /^\/media\/video\/([a-z0-9]{10,40})\/([a-f0-9]{24}\.(?:mp4|mov|m4v))$/.exec(src);
  return m ? `v:${m[1]}/${m[2]}` : null;
}
