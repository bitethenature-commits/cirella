// Trae los archivos de la web de Render (Cloudflare R2) a la carpeta storage-render de este ordenador, para la copia
// local (npm run dev:render). Solo baja lo nuevo o lo que ha cambiado de tamaño. Lo usa _x\traer-de-render.ps1, que
// pone las claves (S3_*) sin guardarlas en ningún archivo del proyecto.
import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
  console.error("Faltan las claves de R2.");
  process.exit(1);
}
const root = path.resolve("storage-render");
const s3 = new S3Client({ endpoint: S3_ENDPOINT, region: "auto", forcePathStyle: true, credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY } });

let token;
let seen = 0;
let got = 0;
do {
  const page = await s3.send(new ListObjectsV2Command({ Bucket: S3_BUCKET, ContinuationToken: token }));
  for (const o of page.Contents ?? []) {
    if (!o.Key || o.Key.endsWith("/")) continue;
    const full = path.resolve(root, o.Key);
    if (!full.startsWith(root + path.sep)) continue;
    seen++;
    const have = await stat(full).catch(() => null);
    if (have && have.size === o.Size) continue;
    const r = await s3.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: o.Key }));
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, Buffer.from(await r.Body.transformToByteArray()));
    got++;
  }
  token = page.IsTruncated ? page.NextContinuationToken : undefined;
} while (token);
console.log(`Archivos: ${seen} en Render, ${got} nuevos o cambiados traídos.`);
