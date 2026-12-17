import type { Metadata, Viewport } from "next";
import { fontVariables } from "./fonts";
import { appUrl } from "@/lib/env";
import { SiteBrandProvider } from "@/components/site-brand-context";
import { getSiteBrand } from "@/lib/site-brand";
import { toClientSiteBrand } from "@/lib/site-brand-client";
import { isPersonalMode, ownerUsername } from "@/lib/site-mode";
import { OG_LOCALE } from "@/lib/i18n/config";
import { LocaleProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";
import { ImageFocusStyle } from "@/components/image-focus-style";
import { getFocusMap } from "@/lib/image-focus.server";
import { makeT } from "@/lib/i18n/dict";
import { BotCheckProvider } from "@/components/bot-check";
import { turnstileSiteKey } from "@/lib/turnstile";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  if (!isPersonalMode()) {
    const locale = await getLocale();
    const t = makeT(locale);
    return {
      metadataBase: new URL(appUrl()),
      title: {
        default: t("Cirella — Convierte tu perfil social en tu negocio completo"),
        template: "%s",
      },
      description: t("Link-in-bio, tienda, reservas, cursos y membresías en un solo enlace. Para astrólogas, terapeutas, coaches y creadoras del bienestar."),
      openGraph: { siteName: "Cirella", type: "website", locale: OG_LOCALE[locale] },
    };
  }
  // Web personal: el nombre de la página de la dueña en vez de la plataforma (p. ej. en la pestaña de un 404).
  const name = (await getSiteBrand().catch(() => null))?.name ?? "";
  // Favicon de la dueña en todas las rutas (entrar, panel, cuenta, admin…): con `icons` definido,
  // Next deja de usar app/icon.svg, el símbolo de la plataforma.
  const owner = personalOwner();
  return {
    metadataBase: new URL(appUrl()),
    title: { default: name, template: "%s" },
    openGraph: { siteName: name || undefined, type: "website", locale: OG_LOCALE[await getLocale()] },
    ...(owner ? { icons: { icon: [{ url: `/${owner}/icon`, type: "image/png", sizes: "64x64" }], apple: [{ url: `/${owner}/apple-icon`, sizes: "180x180" }] } } : {}),
  };
}

/** Usuario de la dueña sin romper la página si faltara (assertEnv ya no deja arrancar sin él). */
function personalOwner() {
  try {
    return ownerUsername();
  } catch {
    return null;
  }
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0A0B1C",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Web personal: las pantallas de error (componentes cliente) muestran la marca de la dueña.
  const personal = isPersonalMode();
  const brand = personal ? toClientSiteBrand(true, await getSiteBrand().catch(() => null)) : null;
  // El idioma de la página (lib/i18n): el de la dirección (/en, /es) o el alemán.
  const locale = await getLocale();
  // El encuadre de cada foto (lib/image-focus.ts): qué parte se ve cuando no cabe entera en su hueco.
  const focus = await getFocusMap();
  return (
    <html lang={locale} className={fontVariables}>
      <body>
        <ImageFocusStyle initial={focus} />
        <LocaleProvider locale={locale}>
          {/* El captcha invisible de los formularios públicos (components/bot-check.tsx): su clave pública. */}
          <BotCheckProvider siteKey={turnstileSiteKey()}>{personal ? <SiteBrandProvider value={brand}>{children}</SiteBrandProvider> : children}</BotCheckProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
