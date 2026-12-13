import { productPath } from "@/lib/public-paths";
import { localePath, type Locale } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreatorPageView } from "@/components/creator-page/creator-page-view";
import { TrackOnMount } from "@/components/creator-page/tracking";
import { Reveal } from "@/components/reveal";
import { appUrl } from "@/lib/env";
import { localTx } from "@/lib/i18n/content";
import { oracleDecksForBlocks } from "@/lib/oracle-decks";
import { getPublicCreator } from "@/lib/public";
import { isPublicUsernameAllowed } from "@/lib/personal-routing";
import { isPersonalMode, ownerUsername } from "@/lib/site-mode";
import { getT } from "@/lib/i18n/server";

/**
 * La página pública de una creadora, en un único sitio para sus dos direcciones:
 *   · /<usuaria> (app/[username]/page.tsx), en la plataforma;
 *   · «/» (app/page.tsx), en modo personal: la página de la dueña es la portada de la web.
 * En modo personal la dirección canónica de la dueña es la raíz, y no hay «Powered by»; las demás
 * usuarias no existen. Se comprueba aquí además de en el layout: Next pinta la página a la vez que
 * el layout, y sin esto los datos de otra creadora viajarían dentro de la respuesta del 404.
 */

/** Datos públicos de la página, o null si no existe o (modo personal) no es la dueña. */
async function publicPageData(username: string) {
  if (!isPublicUsernameAllowed(username, ownerUsername())) return null;
  const data = await getPublicCreator(username);
  return data?.creator.published ? data : null;
}

/** Dirección canónica de la página de una creadora (la raíz si es la dueña en modo personal). */
export function creatorPageUrl(username: string) {
  return isPersonalMode() && ownerUsername() === username ? `${appUrl()}/` : `${appUrl()}/${username}`;
}

export async function creatorPageMetadata(username: string, opts: { root?: boolean } = {}): Promise<Metadata> {
  const data = await publicPageData(username);
  if (!data) return { title: (await getT())("Página no encontrada") };
  const { creator, config } = data;
  const personal = isPersonalMode();
  const siteName = personal ? config.displayName : data.platformName;
  const tx = await localTx(creator.id);
  const title = (creator.seoTitle && tx(creator.seoTitle)) || `${config.displayName}${config.tagline ? ` · ${config.tagline}` : ""}`;
  const description = (creator.seoDescription && tx(creator.seoDescription)) || config.bio || config.headline || (personal ? config.displayName : `${config.displayName} en ${data.platformName}`);
  // Cada idioma con su dirección (lib/i18n): la canónica es la del idioma que se ve; Google conoce las tres.
  const base = creatorPageUrl(creator.username);
  const at = (l: Locale) => `${appUrl()}${localePath(new URL(base).pathname, l)}`;
  const url = at(await getLocale());
  const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: url, languages: { de: at("de"), en: at("en"), es: at("es"), "x-default": at("de") } },
    openGraph: { title, description, url, type: "profile", siteName },
    twitter: { card: "summary_large_image", title, description },
  };
  if (opts.root) {
    // En la raíz no aplican el favicon ni la imagen para redes de /[username]: se apuntan a mano
    // (son las mismas rutas generadas de la dueña).
    const image = { url: `/${creator.username}/opengraph-image`, width: 1200, height: 630, alt: config.displayName };
    metadata.icons = { icon: [{ url: `/${creator.username}/icon`, type: "image/png", sizes: "64x64" }], apple: [{ url: `/${creator.username}/apple-icon`, sizes: "180x180" }] };
    metadata.openGraph = { ...metadata.openGraph, images: [image] };
    metadata.twitter = { ...metadata.twitter, images: [image.url] };
  }
  return metadata;
}

export async function CreatorPublicPage({ username }: { username: string }) {
  const data = await publicPageData(username);
  if (!data) notFound();

  const { creator, config, products } = data;
  const personal = isPersonalMode();
  // Las barajas propias de sus bloques «Oráculo» (la de serie no necesita nada).
  const oracleDecks = await oracleDecksForBlocks(creator.id, config.blocks ?? [], await localTx(creator.id));
  const url = creatorPageUrl(creator.username);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: config.displayName,
    description: config.tagline || config.bio,
    url,
    image: config.avatarUrl ? `${appUrl()}${config.avatarUrl}` : undefined,
    sameAs: Object.values(config.socials).filter((v) => v?.startsWith("http")),
    // Lo mismo que enseñan las tarjetas: en la web personal sin cobros no se ofrece nada de pago aquí.
    makesOffer: products.map((p) => ({
      "@type": "Offer",
      name: p.title,
      // Con oferta, el precio de ahora (lo que se ve en la tarjeta).
      price: ((p.sale ? p.sale.priceCents : p.priceCents) / 100).toFixed(2),
      priceCurrency: p.currency,
      url: `${appUrl()}${productPath(creator.username, p)}`,
    })),
  };

  return (
    <>
      <CreatorPageView
        creatorId={creator.id}
        username={creator.username}
        config={config}
        products={products}
        allowCustom={data.allowCustom}
        showPoweredBy={data.showPoweredBy && !personal}
        platformName={data.platformName}
        referralCode={creator.referralCode}
        sellerName={creator.legalName}
        posts={data.posts}
        postCount={data.postCount}
        news={data.news}
        portal={data.portal}
        gifts={data.gifts}
        discountCodes={data.discountCodes}
        personal={personal}
        signupsOnly={data.signupsOnly}
        siteOrigin={appUrl()}
        pages={data.pages}
        oracleDecks={oracleDecks}
      />
      {/* Las visitas de la propia creadora se descartan en /api/track; las de ?embed=1, en el navegador. */}
      <TrackOnMount creatorId={creator.id} type="PAGE_VIEW" />
      <Reveal />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
