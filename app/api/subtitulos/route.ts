import { NextResponse } from "next/server";
import { captionVideoKey } from "@/lib/captions";
import { isCaptionLang, readCues, readyLangs, toVtt } from "@/lib/captions-rules";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Subtítulos de un vídeo para el reproductor (components/media/caption-tracks.tsx):
 *   GET /api/subtitulos?t=<vídeo>        → { lang, langs } (idioma en que se habla y los que están listos)
 *   GET /api/subtitulos?t=<vídeo>&l=de   → el archivo WebVTT de ese idioma
 * Comprueba en cada petición que quien lo pide puede ver el vídeo (lo mismo que para el vídeo): los
 * subtítulos de un curso son contenido de pago. Los de un vídeo de una página son públicos, como él.
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const found = await captionVideoKey(sp.get("t"));
  const privateNoStore = { "Cache-Control": "private, no-store" };
  if (found === "login" || found === "forbidden") return NextResponse.json({ error: found }, { status: found === "login" ? 401 : 403, headers: privateNoStore });
  if (!found) return NextResponse.json({ error: "not_found" }, { status: 404, headers: privateNoStore });
  const cache = found.isPublic ? { "Cache-Control": "public, max-age=300" } : privateNoStore;

  const row = await prisma.videoCaption.findUnique({ where: { videoKey: found.key }, select: { lang: true, cues: true } });
  const cues = readCues(row?.cues);
  const langs = readyLangs(cues);
  const l = sp.get("l");
  if (l === null) return NextResponse.json({ lang: row?.lang ?? null, langs }, { headers: cache });
  if (!isCaptionLang(l) || !langs.includes(l)) return new NextResponse("No encontrado", { status: 404, headers: privateNoStore });
  return new NextResponse(toVtt(cues, l), {
    headers: { ...cache, "Content-Type": "text/vtt; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}
