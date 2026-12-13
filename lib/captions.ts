import "server-only";
import type { Prisma, VideoCaption } from "@prisma/client";
import { checkFileAccess } from "./buyer-access";
import { buildCues, CAPTION_LANGS, cueSourceText, isCaptionLang, parseCaptionTarget, readCues, type TimedWord } from "./captions-rules";
import { prisma } from "./db";
import { env } from "./env";
import { translateBatch, translationEnabled } from "./i18n/translate-ai";
import { captureError } from "./monitoring";
import { parsePageVideoPath } from "./page-blocks";
import { portalMediaFor } from "./portal";
import { readPortalMedia } from "./portal-rules";
import { isPersonalMode } from "./site-mode";
import { privateKey, storage } from "./storage";

/**
 * Subtítulos de los vídeos subidos (cursos, comunidad, Portal de Noticias, páginas y publicaciones),
 * solo en la web personal y con la clave de AssemblyAI (ASSEMBLYAI_API_KEY):
 *   1. PENDING: el cron manda a AssemblyAI (servidores en la UE) un enlace temporal al vídeo;
 *   2. SENT: espera a que lo transcriba; con las palabras y sus tiempos hace los subtítulos
 *      (lib/captions-rules.ts → buildCues) y borra la transcripción de AssemblyAI;
 *   3. TRANSLATING: DeepL (o Claude) traduce los subtítulos a los otros idiomas, por tandas;
 *   4. READY. Ella los corrige en Traducciones › Subtítulos.
 * Los vídeos nuevos entran solos al subirlos (queueCaption); los de antes, con «Crear subtítulos».
 * Un vídeo subido que nunca se llega a guardar no se manda: se espera a que esté en algún sitio.
 */

const API = "https://api.eu.assemblyai.com/v2/transcript";
/** El enlace al vídeo que recibe AssemblyAI: 12 h (puede tardar en empezar). */
const AUDIO_URL_TTL_SEC = 12 * 3600;
/** Un vídeo recién subido espera un poco: así da tiempo a guardarlo (y no se paga por uno que se descarta). */
const NEW_VIDEO_DELAY_MS = 10 * 60_000;
/** Un vídeo en cola que no está en ningún sitio pasado este tiempo se olvida. */
const ORPHAN_AFTER_MS = 2 * 86_400_000;
/** Si la transcripción tarda más que esto, algo ha ido mal. */
const TRANSCRIBE_MAX_MS = 6 * 3600_000;
const MAX_ATTEMPTS = 3;
const TRANSLATE_CHUNK = 120;
/** Lo que puede ocupar esta tarea en cada pasada del cron. */
const RUN_BUDGET_MS = 50_000;

const TRANSLATE_NOTE =
  "Estos textos son los subtítulos de un vídeo suyo, en orden: cada uno es un trozo de lo que dice hablando. Tradúcelos de forma que, leídos seguidos, suenen naturales y se entiendan, pero cada trozo con su parte (no muevas frases de un trozo a otro) y igual de corto. Es lenguaje hablado: sencillo y cercano.";

/** ¿Se pueden crear subtítulos? Web personal y clave de AssemblyAI. */
export function captionsEnabled(): boolean {
  return isPersonalMode() && !!env().ASSEMBLYAI_API_KEY?.trim();
}

/** Pone un vídeo en la cola (si ya tiene subtítulos o está en marcha, no hace nada). `soon`: sin la espera de los recién subidos. */
export async function queueCaption(creatorId: string, videoKey: string, o: { soon?: boolean } = {}): Promise<void> {
  if (!captionsEnabled()) return;
  const nextAt = new Date(Date.now() + (o.soon ? 0 : NEW_VIDEO_DELAY_MS));
  await prisma.videoCaption.upsert({
    where: { videoKey },
    create: { creatorId, videoKey, nextAt },
    update: {},
  });
}

/** Igual que queueCaption, sin que un fallo estropee la subida. */
export function queueCaptionQuietly(creatorId: string, videoKey: string): Promise<void> {
  return queueCaption(creatorId, videoKey).catch((e) => captureError(e, { area: "subtitulos", extra: { videoKey } }));
}

// ─── Los vídeos de la dueña ───

export type CreatorVideo = { key: string; name: string; place: string; href: string };

const PAGE_VIDEO_RE = /\/media\/video\/([a-z0-9]{10,40})\/([a-f0-9]{24}\.(?:mp4|mov|m4v))/g;

/** Todos sus vídeos subidos, con dónde salen (cada uno una vez, en el primer sitio donde aparece). */
export async function listCreatorVideos(creatorId: string): Promise<CreatorVideo[]> {
  const [files, portal, pages, creator, posts] = await Promise.all([
    prisma.productFile.findMany({
      where: { creatorId, kind: "VIDEO", storageKey: { not: null } },
      orderBy: [{ createdAt: "asc" }],
      select: { name: true, storageKey: true, postId: true, product: { select: { id: true, title: true, type: true } }, post: { select: { title: true } } },
    }),
    prisma.portalItem.findMany({ where: { creatorId }, orderBy: { sortOrder: "asc" }, select: { id: true, title: true, media: true } }),
    prisma.sitePage.findMany({ where: { creatorId }, orderBy: { sortOrder: "asc" }, select: { id: true, title: true, draft: true, published: true } }),
    prisma.creator.findUnique({ where: { id: creatorId }, select: { pageDraft: true, pagePublished: true } }),
    prisma.post.findMany({ where: { creatorId }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, media: true } }),
  ]);
  const out: CreatorVideo[] = [];
  const seen = new Set<string>();
  const add = (v: CreatorVideo) => {
    if (seen.has(v.key)) return;
    seen.add(v.key);
    out.push(v);
  };
  const scan = (json: unknown, name: string, place: string, href: string) => {
    for (const m of JSON.stringify(json ?? null).matchAll(PAGE_VIDEO_RE)) {
      if (m[1] !== creatorId) continue;
      add({ key: `public/video/${m[1]}/${m[2]}`, name, place, href });
    }
  };

  for (const f of files) {
    const p = f.product;
    const membership = p.type === "MEMBERSHIP";
    add({
      key: privateKey(f.storageKey!),
      name: f.post?.title ? `${f.post.title} · ${f.name}` : `${p.title} · ${f.name}`,
      place: membership ? "Membresía" : p.type === "COURSE" ? "Cursos" : "Productos",
      href: membership ? "/panel/comunidad" : p.type === "COURSE" ? `/panel/cursos/${p.id}` : `/panel/productos/${p.id}`,
    });
  }
  for (const i of portal) {
    for (const m of readPortalMedia(i.media)) if (m.kind === "VIDEO") add({ key: privateKey(m.key), name: i.title, place: "Portal de Noticias", href: `/panel/portal/${i.id}` });
  }
  if (creator) scan([creator.pagePublished, creator.pageDraft], "Página de inicio", "Páginas", "/panel/pagina");
  for (const p of pages) scan([p.published, p.draft], p.title, "Páginas", `/panel/paginas/${p.id}`);
  for (const p of posts) scan(p.media, p.title, "Actualidades", `/panel/publicaciones/${p.id}`);
  return out;
}

// ─── El reproductor: qué subtítulos tiene un vídeo y si quien lo mira puede verlos ───

/**
 * La clave del vídeo que pide el reproductor, comprobando que quien lo mira puede verlo (lo mismo que
 * para el propio vídeo): «login» o «forbidden» si no; null si no existe.
 */
export async function captionVideoKey(raw: string | null): Promise<{ key: string; isPublic: boolean } | "login" | "forbidden" | null> {
  const t = parseCaptionTarget(raw);
  if (!t) return null;
  if (t.kind === "v") {
    const v = parsePageVideoPath(t.segments);
    return v ? { key: v.key, isPublic: true } : null;
  }
  if (t.kind === "p") {
    const media = await portalMediaFor(t.id, t.index);
    if (media === "login" || media === "forbidden" || !media) return media;
    return media.kind === "VIDEO" ? { key: privateKey(media.key), isPublic: false } : null;
  }
  const file = await prisma.productFile.findUnique({ where: { id: t.id } });
  if (!file || file.kind !== "VIDEO" || !file.storageKey) return null;
  const access = await checkFileAccess(file);
  if (!access.ok) return access.reason;
  return { key: privateKey(file.storageKey), isPublic: false };
}

// ─── El cron ───

type AaiTranscript = { id: string; status: "queued" | "processing" | "completed" | "error"; error?: string; language_code?: string | null; words?: TimedWord[] | null };

async function aai<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: env().ASSEMBLYAI_API_KEY ?? "", "content-type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) {
    if (res.status === 401) throw new CaptionError("La clave de AssemblyAI no es válida.");
    throw new Error(`AssemblyAI ${res.status}: ${body?.error ?? "sin respuesta"}`.slice(0, 300));
  }
  return body as T;
}

/** Error que se enseña tal cual en el panel y que no tiene sentido reintentar. */
class CaptionError extends Error {}

const later = (ms: number) => new Date(Date.now() + ms);

async function save(id: string, data: Prisma.VideoCaptionUpdateInput) {
  await prisma.videoCaption.update({ where: { id }, data });
}

/** Paso 1: mandar el vídeo a transcribir (si de verdad está en algún sitio). */
async function send(row: VideoCaption) {
  const used = (await listCreatorVideos(row.creatorId)).some((v) => v.key === row.videoKey);
  if (!used) {
    if (Date.now() - row.createdAt.getTime() > ORPHAN_AFTER_MS) await prisma.videoCaption.delete({ where: { id: row.id } });
    else await save(row.id, { nextAt: later(30 * 60_000) });
    return;
  }
  const s = storage();
  if (!(await s.head(row.videoKey))) {
    await prisma.videoCaption.delete({ where: { id: row.id } });
    return;
  }
  const url = await s.presignGet(row.videoKey, { expiresInSec: AUDIO_URL_TTL_SEC, inline: true });
  if (!/^https:\/\//.test(url)) throw new CaptionError("Los subtítulos solo se pueden crear con la web publicada (el vídeo tiene que estar en R2).");
  const job = await aai<AaiTranscript>("", {
    method: "POST",
    body: JSON.stringify({ audio_url: url, language_detection: true, language_detection_options: { expected_languages: ["de", "en", "es"] } }),
  });
  await save(row.id, { status: "SENT", jobId: job.id, error: null, nextAt: later(60_000) });
}

/** Paso 2: recoger la transcripción y hacer los subtítulos. */
async function collect(row: VideoCaption) {
  if (!row.jobId) {
    await save(row.id, { status: "PENDING", nextAt: new Date() });
    return;
  }
  const t = await aai<AaiTranscript>(`/${row.jobId}`);
  if (t.status === "queued" || t.status === "processing") {
    // createdAt: cuándo entró en la cola (o se reintentó).
    if (Date.now() - row.createdAt.getTime() > TRANSCRIBE_MAX_MS + NEW_VIDEO_DELAY_MS) throw new CaptionError("La transcripción ha tardado demasiado.");
    await save(row.id, { nextAt: later(2 * 60_000) });
    return;
  }
  if (t.status === "error") throw new CaptionError(`No se ha podido transcribir: ${t.error ?? "error desconocido"}`.slice(0, 300));
  const lang = (t.language_code ?? "").slice(0, 2).toLowerCase();
  const cues = buildCues(t.words ?? [], lang);
  // La transcripción ya está aquí: en AssemblyAI no se guarda.
  await aai(`/${row.jobId}`, { method: "DELETE" }).catch(() => {});
  if (!isCaptionLang(lang)) throw new CaptionError("El vídeo está en un idioma que la web no usa (solo alemán, inglés o español).");
  if (!cues.length) {
    await save(row.id, { status: "FAILED", lang, jobId: null, cues: [], error: "No se oye a nadie hablar en el vídeo." });
    return;
  }
  await save(row.id, { status: "TRANSLATING", lang, jobId: null, cues: cues as unknown as Prisma.InputJsonValue, error: null, attempts: 0, nextAt: new Date() });
}

/** Paso 3: traducir lo que falta, por tandas, mientras quede tiempo en esta pasada. */
async function translate(row: VideoCaption, deadline: number) {
  if (!translationEnabled()) {
    await save(row.id, { error: "Falta la clave de DeepL (DEEPL_API_KEY) para traducirlos.", nextAt: later(30 * 60_000) });
    return;
  }
  const cues = readCues(row.cues);
  const source = row.lang;
  const targets = CAPTION_LANGS.filter((l) => l !== source);
  const missing = () => cues.map((c, i) => ({ c, i })).filter(({ c }) => targets.some((l) => !c[l].trim()));
  let todo = missing();
  while (todo.length && Date.now() < deadline) {
    const chunk = todo.slice(0, TRANSLATE_CHUNK);
    const items = await translateBatch(
      chunk.map(({ c, i }) => ({ id: String(i), text: cueSourceText(c, source) })),
      TRANSLATE_NOTE,
      // Para DeepL, lo que se dice alrededor (no se cobra).
      chunk.map(({ c }) => cueSourceText(c, source)).join(" ").slice(0, 4000),
    );
    for (const it of items) {
      const c = cues[Number(it.id)];
      if (!c) continue;
      for (const l of targets) if (!c[l].trim()) c[l] = it[l].trim() || " ";
    }
    // Lo que la IA no ha devuelto se marca para no quedarse en bucle (sale el original).
    for (const { c } of chunk) for (const l of targets) if (!c[l].trim()) c[l] = cueSourceText(c, source) || " ";
    await save(row.id, { cues: cues as unknown as Prisma.InputJsonValue });
    todo = missing();
  }
  if (!todo.length) await save(row.id, { status: "READY", error: null, attempts: 0 });
  else await save(row.id, { nextAt: new Date() });
}

/** Cron: avanza los subtítulos en marcha. Devuelve cuántos pasos ha dado. */
export async function processCaptions(now = new Date()): Promise<number> {
  if (!captionsEnabled()) return 0;
  const deadline = Date.now() + RUN_BUDGET_MS;
  const rows = await prisma.videoCaption.findMany({
    where: { status: { in: ["PENDING", "SENT", "TRANSLATING"] }, nextAt: { lte: now } },
    orderBy: { nextAt: "asc" },
    take: 20,
  });
  let steps = 0;
  for (const row of rows) {
    if (Date.now() > deadline) break;
    try {
      if (row.status === "PENDING") await send(row);
      else if (row.status === "SENT") await collect(row);
      else await translate(row, deadline);
      steps++;
    } catch (e) {
      const attempts = row.attempts + 1;
      const final = e instanceof CaptionError || attempts >= MAX_ATTEMPTS;
      const message = e instanceof Error ? e.message.slice(0, 300) : "Error desconocido";
      if (!(e instanceof CaptionError)) captureError(e, { area: "subtitulos", extra: { id: row.id, status: row.status } });
      await save(row.id, final ? { status: "FAILED", error: message, attempts } : { attempts, error: message, nextAt: later(attempts * 5 * 60_000) });
    }
  }
  return steps;
}
