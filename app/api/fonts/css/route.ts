import { NextResponse } from "next/server";
import { fontCss, validFamilies } from "@/lib/font-proxy";

/** La hoja de estilos de unas letras de Google Fonts, servida desde esta web (lib/font-proxy.ts). */
export async function GET(req: Request) {
  const families = validFamilies(new URL(req.url).searchParams.getAll("family"));
  if (!families) return new NextResponse("Letra no válida", { status: 400 });
  // Las direcciones de los archivos, relativas: valen igual en la web y en un email (que pide la hoja con la dirección entera).
  const css = await fontCss(families, "");
  if (!css) return new NextResponse("No disponible", { status: 502 });
  return new NextResponse(css, {
    headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
  });
}
