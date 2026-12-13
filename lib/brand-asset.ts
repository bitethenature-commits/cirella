import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { appUrl } from "@/lib/env";
import { publicKey, storage } from "@/lib/storage";

/**
 * El favicon, el icono del iPhone y la imagen al compartir en redes de una web, por orden:
 *   1. los que subió en Ajustes › Google y redes (Creator.faviconUrl / ogImageUrl, en /media/…), preparados aquí al
 *      tamaño de cada uno;
 *   2. en la web personal, su logo (public/assets/brand/; «assets» es una dirección reservada, no la de una usuaria);
 *   3. null: se genera con su diseño (app/[username]/icon.tsx, apple-icon.tsx y opengraph-image.tsx).
 */
export type SiteImageKind = "favicon" | "apple" | "og";

const BRAND_FILE: Record<SiteImageKind, string> = { favicon: "favicon-64.png", apple: "apple-icon.png", og: "og.png" };
const HEADERS = { "content-type": "image/png", "cache-control": "public, max-age=3600" };
const MAX_BYTES = 20 * 1024 * 1024;

/** Lo ya preparado (cambia la URL al subir otra imagen, así que no hace falta borrarlo). */
const ready = new Map<string, Uint8Array<ArrayBuffer>>();

export async function siteImage(c: { faviconUrl: string | null; ogImageUrl: string | null }, kind: SiteImageKind, personal: boolean): Promise<Response | null> {
  const url = kind === "og" ? c.ogImageUrl : c.faviconUrl;
  if (url) {
    const made = await fromUpload(url, kind).catch(() => null);
    if (made) return new Response(made, { headers: HEADERS });
  }
  return personal ? brandImage(BRAND_FILE[kind]) : null;
}

async function fromUpload(url: string, kind: SiteImageKind): Promise<Uint8Array<ArrayBuffer> | null> {
  const id = `${kind}:${url}`;
  const hit = ready.get(id);
  if (hit) return hit;
  const m = url.match(/^\/media\/(.+)$/);
  if (!m) return null;
  const input = await storage().getBuffer(publicKey(m[1]), MAX_BYTES);
  const out = new Uint8Array(await prepare(input, kind));
  if (ready.size > 50) ready.clear();
  ready.set(id, out);
  return out;
}

/**
 * Al tamaño de cada uno: el favicon y el icono, cuadrados (el centro); la imagen para redes, 1200×630: si ya tiene
 * esa forma, entera; si no, entera en el centro sobre ella misma ampliada, borrosa y más oscura (no se corta nada).
 */
async function prepare(input: Buffer, kind: SiteImageKind): Promise<Buffer> {
  const base = sharp(input, { limitInputPixels: 80_000_000 }).rotate();
  if (kind !== "og") {
    const s = kind === "apple" ? 180 : 64;
    // El icono del iPhone no admite transparencia: fondo oscuro.
    const img = base.resize(s, s, { fit: "cover" });
    return (kind === "apple" ? img.flatten({ background: "#0d0d0f" }) : img).png({ compressionLevel: 9 }).toBuffer();
  }
  const { width = 1200, height = 630 } = await base.clone().metadata();
  const ratio = width / height;
  if (ratio > 1.8 && ratio < 2.0) return base.resize(1200, 630, { fit: "cover" }).flatten({ background: "#0d0d0f" }).png({ palette: true, quality: 90, compressionLevel: 9 }).toBuffer();
  const bg = await base.clone().resize(1200, 630, { fit: "cover" }).flatten({ background: "#0d0d0f" }).blur(28).modulate({ brightness: 0.55 }).toBuffer();
  const fg = await base.clone().resize(1200, 630, { fit: "inside" }).toBuffer({ resolveWithObject: true });
  return sharp(bg)
    .composite([{ input: fg.data, left: Math.round((1200 - fg.info.width) / 2), top: Math.round((630 - fg.info.height) / 2) }])
    .png({ palette: true, quality: 90, compressionLevel: 9 })
    .toBuffer();
}

/** Un archivo de su logo (public/assets/brand/): del disco o, si allí no está (en Vercel public/ va aparte), de la web. */
export async function brandImage(file: string): Promise<Response | null> {
  try {
    return new Response(new Uint8Array(await readFile(join(process.cwd(), "public", "assets", "brand", file))), { headers: HEADERS });
  } catch {
    try {
      const r = await fetch(new URL(`/assets/brand/${file}`, appUrl()));
      return r.ok ? new Response(await r.arrayBuffer(), { headers: HEADERS }) : null;
    } catch {
      return null;
    }
  }
}
