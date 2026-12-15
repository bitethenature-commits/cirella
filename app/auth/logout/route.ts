import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";
import { appUrl } from "@/lib/env";

export async function POST() {
  await destroySession();
  // A la portada por su dirección pública (APP_URL): req.url, detrás del proxy de Render, es la de dentro
  // (https://localhost:10000), y el navegador no llegaba a ninguna parte.
  return NextResponse.redirect(new URL("/", appUrl()), 303);
}
