/**
 * Lo guardado del último círculo de la luna que ya pasó: un vídeo, un audio y un PDF, como si la dueña los
 * hubiera subido desde su estudio después del círculo. Para ver cómo quedan en «Círculos anteriores».
 * El vídeo y el audio son copias de los de la demo (sin ffmpeg no se pueden crear nuevos); el PDF se crea aquí.
 * Idempotente: si ese círculo ya tiene archivos no hace nada.
 *
 *   npx tsx prisma/demo-circle-files.ts
 */
import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { mimeFromExt, privateKey, storage } from "../lib/storage";
import { makePdf } from "./demo-files";

const prisma = new PrismaClient();

async function main() {
  const now = new Date();
  const circle = await prisma.product.findFirst({
    where: { type: "SESSION", groupSession: true, moonCircle: true, eventStartAt: { lte: now } },
    orderBy: { eventStartAt: "desc" },
  });
  if (!circle) throw new Error("No hay ningún círculo de la luna que ya haya pasado.");
  if (await prisma.productFile.count({ where: { productId: circle.id, postId: null, storageKey: { not: null } } })) {
    console.log(`«${circle.title}» ya tiene archivos: no se toca nada.`);
    return;
  }
  const s = storage();
  let order = 0;

  /** Copia un archivo de la demo (otro objeto, para que borrar uno no borre el otro). */
  async function copy(kind: "VIDEO" | "AUDIO", name: string) {
    const src = await prisma.productFile.findFirst({ where: { creatorId: circle!.creatorId, kind, storageKey: { not: null } }, orderBy: { createdAt: "asc" } });
    if (!src?.storageKey) return console.log(`No hay ningún ${kind} en la demo para copiar.`);
    const ext = src.storageKey.split(".").pop();
    const data = await s.getBuffer(privateKey(src.storageKey), 500 * 1024 * 1024);
    const rel = `${circle!.creatorId}/${randomBytes(8).toString("hex")}.${ext}`;
    await s.put(privateKey(rel), data, { contentType: src.mimeType ?? mimeFromExt(rel) });
    await prisma.productFile.create({
      data: {
        creatorId: circle!.creatorId, productId: circle!.id, name: `${name}.${ext}`, kind, mimeType: src.mimeType, sizeBytes: data.length, storageKey: rel,
        durationSec: src.durationSec, videoCodec: src.videoCodec, width: src.width, height: src.height, sortOrder: order++,
      },
    });
    console.log(`${kind}: ${name}.${ext} (${Math.round(data.length / 1024)} KB)`);
  }

  await copy("VIDEO", "Grabación del círculo");
  await copy("AUDIO", "Meditación del círculo");

  const pdf = makePdf({
    title: circle.title,
    subtitle: "Lo que vimos en el círculo",
    author: "Cirella",
    sections: [
      { heading: "La energía de esta luna", body: "Una luna para soltar lo que ya no nos sirve y abrir espacio a lo nuevo. Vuelve a estas notas cuando lo necesites." },
      { heading: "Preguntas para tu diario", body: "¿Qué quiero dejar atrás en este ciclo?\n¿Qué semilla quiero plantar?\n¿Qué necesito para cuidarme estas semanas?" },
      { heading: "Ritual", body: "Enciende una vela, escribe en un papel lo que quieres soltar y léelo en voz alta. Después, guárdalo o quémalo con cuidado." },
    ],
  });
  const rel = `${circle.creatorId}/${randomBytes(8).toString("hex")}.pdf`;
  await s.put(privateKey(rel), pdf, { contentType: "application/pdf" });
  await prisma.productFile.create({
    data: { creatorId: circle.creatorId, productId: circle.id, name: "Notas del círculo.pdf", kind: "PDF", mimeType: "application/pdf", sizeBytes: pdf.length, storageKey: rel, sortOrder: order++ },
  });
  console.log(`PDF: Notas del círculo.pdf (${Math.round(pdf.length / 1024)} KB)`);
  console.log(`Listo: «${circle.title}».`);
}

main().finally(() => prisma.$disconnect());
