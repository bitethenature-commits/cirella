import { NextResponse } from "next/server";
import { fontFile } from "@/lib/font-proxy";

/** Un archivo de letra de Google Fonts, servido desde esta web (lib/font-proxy.ts). No cambia nunca: caché de un año. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const file = await fontFile(path.join("/"));
  if (!file) return new NextResponse("No encontrado", { status: 404 });
  return new NextResponse(file.body, {
    headers: {
      "Content-Type": file.type,
      "Cache-Control": "public, max-age=31536000, immutable",
      // Un email abierto en el navegador (webmail) pide la letra desde otro sitio.
      "Access-Control-Allow-Origin": "*",
    },
  });
}
