"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALE_NAME, LOCALES, type Locale } from "@/lib/i18n/config";
import { useT } from "@/lib/i18n/client-panel";
import { CANVA_LANG_COOKIE } from "./canva-lang-cookie";


/**
 * ES · DE · EN en la barra de Mi página: la web en ese idioma. En DE y EN, lo que se escribe encima se guarda como su
 * traducción (el español no cambia); los botones del panel siguen en su idioma. Se recuerda en este navegador.
 */
export function CanvaLangSwitch({ lang }: { lang: Locale }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (l: Locale) => {
    if (l === lang) return;
    document.cookie = `${CANVA_LANG_COOKIE}=${l}; path=/panel; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    start(() => router.refresh());
  };
  return (
    <div role="group" aria-label={t("Idioma de la web")} aria-busy={pending} className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-full px-1 text-xs" title={t("Ver y escribir tu web en este idioma")}>
      <Languages className="mx-1 h-4 w-4 opacity-70" aria-hidden />
      {/* El orden de siempre de la web: alemán (el principal), inglés y español. Los códigos no se traducen. */}
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          disabled={pending}
          aria-pressed={l === lang}
          title={t(LOCALE_NAME[l])}
          onClick={() => pick(l)}
          className={`rounded-full px-2 py-1 font-semibold uppercase transition disabled:opacity-60 ${l === lang ? "bg-[#E8CF9C] text-[#0e0e10]" : "opacity-70 hover:opacity-100"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
