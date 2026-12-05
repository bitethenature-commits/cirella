import { productPath } from "@/lib/public-paths";
import { Tr } from "@/lib/i18n/client";
import { formatPrice } from "@/lib/money";
import type { PublicProduct } from "./creator-page-view";
import { PercentIcon, type HomeRowData } from "./home-rows";
import { Gift } from "lucide-react";
import type { GiftsPreview } from "@/lib/site-pages";

/**
 * Una oferta como fila (portada y página «Ofertas»): su foto con el «−30 %», la etiqueta y hasta cuándo, el
 * título y, a la derecha, el precio de antes tachado y el de ahora en oro. Solo salen las ofertas activas
 * (PublicProduct.sale ya es null cuando termina), así que al acabar una oferta desaparece sola.
 */
export function offerRow(p: PublicProduct, username: string): HomeRowData {
  const sale = p.sale!;
  return {
    key: p.id,
    // Directo a la página de lo que está en oferta (una sesión, un curso…). Una membresía pasa antes por
    // /api/ofertas/abrir: a quien ya es miembro, a su membresía en el área; al resto, a hacerse miembro.
    href: p.type === "MEMBERSHIP" ? `/api/ofertas/abrir?p=${encodeURIComponent(p.id)}` : productPath(username, p),
    image: p.imageUrl,
    icon: <PercentIcon className="h-8 w-8 opacity-80" />,
    badge: sale.percentOff ? <span className="cp-offer-badge absolute bottom-1.5 left-1.5 rounded-full px-1.5 py-0.5 text-[0.66rem] font-bold">−{sale.percentOff} %</span> : null,
    eyebrow: <span>{[sale.label, sale.endsLabel].filter(Boolean).join(" · ") || <Tr s="Oferta" />}</span>,
    title: p.title,
    text: p.billingInterval ? <Tr s="El precio de oferta es el del primer pago; después, el normal." /> : p.summary,
    aside: (
      <span className="flex shrink-0 flex-col items-end text-right leading-tight">
        <s className="cp-faint text-[0.8rem]">{formatPrice(sale.regularCents, p.currency, p.billingInterval)}</s>
        <strong className="cp-gold cp-display text-[1.45rem]">{formatPrice(sale.priceCents, p.currency, p.billingInterval)}</strong>
      </span>
    ),
  };
}

/**
 * Un regalo de Gifts en oferta como fila (con su precio de antes escrito en su tarjeta): lleva a su página, con
 * la etiqueta («Navidad» u «Oferta») arriba y, a la derecha, el precio de antes tachado y el de ahora en oro.
 */
export function giftOfferRow(g: GiftsPreview["items"][number], href: string): HomeRowData {
  const sale = g.sale!;
  return {
    key: `gift-${g.slug}`,
    href,
    image: g.image,
    icon: <Gift className="h-8 w-8 opacity-80" strokeWidth={1.3} />,
    badge: sale.percentOff ? <span className="cp-offer-badge absolute bottom-1.5 left-1.5 rounded-full px-1.5 py-0.5 text-[0.66rem] font-bold">−{sale.percentOff} %</span> : null,
    eyebrow: <span><Tr s={sale.label ?? "Oferta"} /></span>,
    title: g.title,
    text: g.text || undefined,
    aside: (
      <span className="flex shrink-0 flex-col items-end text-right leading-tight">
        <s className="cp-faint text-[0.8rem]">{sale.oldPrice}</s>
        <strong className="cp-gold cp-display text-[1.45rem]">{g.price}</strong>
      </span>
    ),
  };
}
