"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { requireCreator } from "@/lib/auth";
import { captionsEnabled, listCreatorVideos, queueCaption } from "@/lib/captions";
import { CAPTION_LANGS, isCaptionLang, readCues } from "@/lib/captions-rules";
import { prisma } from "@/lib/db";

const LIST = "/panel/traducciones/subtitulos";
const id = z.string().min(1).max(40);

async function own(captionId: string) {
  const { creator } = await requireCreator();
  const row = await prisma.videoCaption.findFirst({ where: { id: captionId, creatorId: creator.id } });
  if (!row) redirect(`${LIST}?error=no-existe`);
  return row!;
}

/** «Crear subtítulos» de un vídeo que ya estaba subido. */
export async function createCaptionAction(form: FormData) {
  const { creator } = await requireCreator();
  const key = z.string().min(1).max(300).parse(form.get("key"));
  if (!captionsEnabled()) redirect(LIST);
  // Solo uno de sus vídeos (la clave nunca se acepta tal cual del navegador).
  const video = (await listCreatorVideos(creator.id)).find((v) => v.key === key);
  if (!video) redirect(`${LIST}?error=no-existe`);
  await queueCaption(creator.id, key, { soon: true });
  redirect(`${LIST}?ok=en-cola`);
}

/** «Reintentar» uno que falló: empieza de cero. */
export async function retryCaptionAction(form: FormData) {
  const row = await own(id.parse(form.get("id")));
  await prisma.videoCaption.update({
    where: { id: row.id },
    data: { status: "PENDING", jobId: null, cues: [], lang: null, error: null, attempts: 0, createdAt: new Date(), nextAt: new Date() },
  });
  redirect(`${LIST}?ok=en-cola`);
}

/** «Quitar subtítulos»: se borran (se pueden volver a crear). */
export async function deleteCaptionAction(form: FormData) {
  const row = await own(id.parse(form.get("id")));
  await prisma.videoCaption.delete({ where: { id: row.id } });
  redirect(`${LIST}?ok=borrados`);
}

/** Guardar lo corregido de un idioma. */
export async function saveCuesAction(form: FormData) {
  const row = await own(id.parse(form.get("id")));
  const lang = form.get("l");
  if (!isCaptionLang(lang)) redirect(LIST);
  const cues = readCues(row.cues);
  let changed = 0;
  cues.forEach((c, i) => {
    const v = form.get(`c${i}`);
    if (typeof v !== "string") return;
    const next = v.replace(/\s+/g, " ").trim().slice(0, 300);
    if (!next || next === c[lang as (typeof CAPTION_LANGS)[number]]) return;
    c[lang as (typeof CAPTION_LANGS)[number]] = next;
    changed++;
  });
  const back = `${LIST}/${row.id}?l=${lang}`;
  if (!changed) redirect(`${back}&ok=sin-cambios`);
  await prisma.videoCaption.update({ where: { id: row.id }, data: { cues: cues as unknown as Prisma.InputJsonValue } });
  redirect(`${back}&ok=guardado`);
}

/** «Traducir otra vez desde el original» (tras corregir el original): los otros idiomas se rehacen. */
export async function retranslateCaptionAction(form: FormData) {
  const row = await own(id.parse(form.get("id")));
  const source = row.lang;
  if (!isCaptionLang(source)) redirect(`${LIST}/${row.id}`);
  const cues = readCues(row.cues).map((c) => ({ ...c, ...Object.fromEntries(CAPTION_LANGS.filter((l) => l !== source).map((l) => [l, ""])) }));
  await prisma.videoCaption.update({
    where: { id: row.id },
    data: { status: "TRANSLATING", cues: cues as unknown as Prisma.InputJsonValue, error: null, attempts: 0, nextAt: new Date() },
  });
  redirect(`${LIST}?ok=traduciendo`);
}
