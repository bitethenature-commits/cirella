import type { Metadata } from "next";
import { moonCircleSky, moonSkyFor } from "@/lib/moon-circle-sky";
import { readMoonChoice } from "@/lib/product-texts";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { CreatorShell } from "@/components/creator-page/creator-shell";
import { ProductPageView } from "@/components/creator-page/product-page-view";
import { TrackOnMount } from "@/components/creator-page/tracking";
import { asAccessMode } from "@/lib/access-mode";
import { getCurrentUser } from "@/lib/auth";
import { appUrl, isDemoMode } from "@/lib/env";
import { legalIdentityComplete, sellerStatement } from "@/lib/legal";
import { getPublicProduct } from "@/lib/product-page";
import { readProductTestimonials } from "@/lib/product-testimonials";
import { isPersonalMode } from "@/lib/site-mode";
import { isGroupSession, seatsTaken } from "@/lib/booking";
import { prisma } from "@/lib/db";
import { SITE_PATH_HEADER } from "@/lib/personal-routing";
import { productPath, productSection } from "@/lib/public-paths";
import { renamedProductSlug } from "@/lib/renamed-slugs";
import { getT } from "@/lib/i18n/server";
import { contactEmailOf } from "@/lib/contact-only";
import { communityTiers } from "@/lib/community-tiers";

type Params = { username: string; slug: string };

/** La misma query (?utm_source=instagram…) para llevarla a otra dirección. */
function queryOf(sp: Record<string, string | string[] | undefined>): string {
  const q = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : v == null ? [] : [[k, v]]))).toString();
  return q ? `?${q}` : "";
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { username, slug } = await params;
  const data = await getPublicProduct(username, slug);
  if (!data) return { title: (await getT())("Producto no encontrado") };
  const title = `${data.product.title} · ${data.config.displayName}`;
  const description = data.product.summary ?? undefined;
  return {
    title,
    description,
    openGraph: { title, description, images: data.product.imageUrl ? [{ url: `${appUrl()}${data.product.imageUrl}` }] : undefined },
    alternates: { canonical: `${appUrl()}${productPath(username, data.product)}` },
  };
}

export default async function ProductPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { username, slug } = await params;
  const sp = await searchParams;
  const data = await getPublicProduct(username, slug);
  if (!data) {
    // Un nombre de antes (lib/renamed-slugs.ts: «curso-conocete-tu-energia»…): lleva al nuevo, con la misma query.
    const renamed = renamedProductSlug(slug);
    const moved = renamed ? await getPublicProduct(username, renamed) : null;
    if (moved) permanentRedirect(`${productPath(username, moved.product)}${queryOf(sp)}`);
    notFound();
  }
  const user = await getCurrentUser();
  const isOwner = user?.id === data.creator.userId;
  if (!data.creator.published && !isOwner) notFound();

  const { product: p, config, creator } = data;
  // Web personal: cada producto vive en su sección (/courses/<curso>, /sessions/<sesión>…). Si se llega por otra
  // dirección (la de antes, /<dueña>/<producto>, o la sección de otro tipo), lleva a la suya con la misma query.
  if (data.personal) {
    const seen = (await headers()).get(SITE_PATH_HEADER);
    if (seen?.split("/")[1] !== productSection(p.type)) permanentRedirect(`${productPath(username, p)}${queryOf(sp)}`);
  }
  // Cómo se consigue (lib/access-mode.ts): pago aquí, gratis con email o pago en otra web.
  const accessMode = asAccessMode(p.accessMode);
  // En la web personal sin cobros nada se cobra aquí: un producto de pago en la web no se ofrece.
  const paid = accessMode === "PAID";
  const clickEvent = isOwner ? null : { creatorId: creator.id, type: "PRODUCT_CLICK" as const, productId: p.id };
  // Quién vende (lo mismo que dirán el checkout y el recibo).
  const seller = sellerStatement({ ...creator, displayName: config.displayName });
  const sellerNamed = !!creator.legalName;
  // Taller en directo: plazas al momento (la página es dinámica).
  const seatsLeft = isGroupSession(p) && p.eventStartAt && p.capacity != null ? Math.max(0, p.capacity - (await seatsTaken(prisma, p.id))) : null;
  // Membresía: su nivel entre las publicadas (como en «Mis membresías» del área), para el icono de su portal.
  const tierLevel =
    p.type === "MEMBERSHIP"
      ? await (async () => {
          const tiers = (await communityTiers(creator.id)).filter((t) => t.status === "PUBLISHED");
          return { level: Math.max(0, tiers.findIndex((t) => t.id === p.id)), showLevel: !p.moonCircle && tiers.some((t) => t.includes.length > 0) };
        })()
      : null;

  return (
    <CreatorShell page="productos" username={username} config={config} allowCustom={data.allowCustom} personal={data.personal} signupsOnly={data.signupsOnly} pages={data.pages} sellerName={paid && sellerNamed ? seller.name : null}>
      <ProductPageView
        username={username}
        product={{
          ...p,
          includes: p.includes
            .map((i) => i.includedProduct)
            .filter((ip) => ip.status !== "ARCHIVED" && ip.creatorId === p.creatorId)
            .map((ip) => ({ id: ip.id, title: ip.title, slug: ip.slug, type: ip.type, status: ip.status, lessons: ip._count.lessons })),
        }}
        timeZone={creator.timezone}
        contactEmail={contactEmailOf(config, creator)}
        tierLevel={tierLevel}
        signupsOnly={data.signupsOnly}
        seller={{ line: seller.line, named: sellerNamed }}
        seatsLeft={seatsLeft}
        testimonials={(() => {
          const own = readProductTestimonials(p.testimonials);
          return own.length ? own : config.testimonials;
        })()}
        moonSky={(() => {
          if (!p.moonCircle || !p.groupSession) return null;
          // La luna elegida en el estudio; si no, la de su fecha.
          const m = readMoonChoice(p.pageTexts);
          return m ? moonSkyFor(m.phase, m.sign, m.phrase, p.eventStartAt) : p.eventStartAt ? moonCircleSky(p.eventStartAt) : null;
        })()}
        claim={{
          legalComplete: legalIdentityComplete(creator),
          isOwner,
          responsible: creator.legalName || config.displayName,
          processorName: isPersonalMode() ? null : data.platformName,
          creatorDisplayName: config.displayName,
          demo: isDemoMode(),
          // Mi página › Tras apuntarse: lo que se ve al apuntarse (solo la dueña).
          previewSent: isOwner && sp.vista === "apuntada" ? { email: "laura@email.com" } : null,
        }}
        clickEvent={clickEvent}
      />
      <TrackOnMount creatorId={creator.id} type="PRODUCT_VIEW" productId={p.id} disabled={isOwner || sp.embed === "1"} />
    </CreatorShell>
  );
}
