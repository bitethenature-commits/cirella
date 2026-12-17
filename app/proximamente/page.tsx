/* eslint-disable @next/next/no-img-element -- su logo, pequeño */
import type { Metadata } from "next";
import Link from "next/link";
import { localePath } from "@/lib/i18n/config";
import { getLocale, getT } from "@/lib/i18n/server";
import { readComingSoon } from "@/lib/coming-soon";
import { getSettings } from "@/lib/settings";
import { getSiteBrand } from "@/lib/site-brand";

// Cada visita (lee la marca y la frase de la BD): nunca se genera al compilar.
export const dynamic = "force-dynamic";

/** Sin indexar: es un cartel de paso, no la web. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * El cartel «Próximamente» (lib/coming-soon.ts): lo enseña middleware.ts en lugar de la web a quien no es la dueña
 * mientras está encendido en Panel › Ajustes. Su nombre (y su logo), «Próximamente», su frase y el aviso legal, que
 * tiene que verse siempre.
 */
export default async function ComingSoonPage() {
  const [brand, settings, t, locale] = await Promise.all([getSiteBrand(), getSettings(), getT(), getLocale()]);
  const text = readComingSoon(settings.comingSoon).text.trim();
  return (
    <main className="site-night relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#07081a] px-6 py-16 text-center text-[#f2ecdf]">
      <div className="starfield pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative flex max-w-xl flex-col items-center animate-fade-up">
        {brand.avatarUrl && <img src={brand.avatarUrl} alt="" className="mb-6 h-20 w-20 rounded-full object-cover ring-1 ring-[#E8CF9C]/40" />}
        <h1 className="display text-5xl leading-[1.05] sm:text-6xl">{brand.name}</h1>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-[#E8CF9C]">{t("Próximamente")}</p>
        {text && <p className="mt-6 whitespace-pre-line text-base leading-relaxed text-[#f2ecdf]/80 sm:text-lg">{t(text)}</p>}
      </div>
      <nav className="absolute inset-x-0 bottom-6 flex justify-center gap-4 text-xs text-[#f2ecdf]/50">
        <Link href={localePath("/legal", locale)} className="hover:text-[#f2ecdf]">{t("Aviso legal y privacidad")}</Link>
      </nav>
    </main>
  );
}
