import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { appUrl } from "@/lib/env";

/**
 * El logo de la web personal (public/assets/brand/; «assets» es una dirección reservada, no la de una usuaria): favicon-64.png, apple-icon.png, icon-192.png, icon-512.png y og.png
 * (la imagen al compartir en redes, 1200×630). Lo sirven app/[username]/icon.tsx y opengraph-image.tsx en vez de la
 * imagen generada. Se lee del disco y, si allí no está (p. ej. en Vercel, donde public/ va aparte), de la propia web.
 * null = no hay logo: se genera como siempre.
 */
export async function brandImage(file: string): Promise<Response | null> {
  const headers = { "content-type": "image/png", "cache-control": "public, max-age=86400" };
  try {
    return new Response(new Uint8Array(await readFile(join(process.cwd(), "public", "assets", "brand", file))), { headers });
  } catch {
    try {
      const r = await fetch(new URL(`/assets/brand/${file}`, appUrl()));
      return r.ok ? new Response(await r.arrayBuffer(), { headers }) : null;
    } catch {
      return null;
    }
  }
}
