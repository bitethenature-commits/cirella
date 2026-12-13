import { productPath } from "@/lib/public-paths";
import Link from "next/link";
import { Fragment } from "react";
import { BookOpen, CalendarDays, Heart, Clock, Download, ExternalLink, FileText, Headphones, Infinity as InfinityIcon, Lock, Mail, PlayCircle, ShieldCheck, Sparkles, Users, Video, Zap } from "lucide-react";
import { RichContent } from "@/components/rich-text/rich-content";
import { PART_ICON } from "@/components/media/part-icons";
import { LocalDateTime } from "@/components/booking/local-date-time";
import { ClaimForm } from "@/app/[username]/[slug]/access/claim-form";
import { ExternalButton } from "@/app/[username]/[slug]/access/external-button";
import { asAccessMode, externalButtonLabel, externalHost } from "@/lib/access-mode";
import { digitalContentText, isInstantDelivery } from "@/lib/delivery";
import { creatorLegalHref, externalPolicyLine } from "@/lib/legal";
import { lessonPartViews } from "@/lib/lesson-parts";
import { meetingProvider } from "@/lib/meeting-url";
import { formatPrice } from "@/lib/money";
import { saleEndsLabel, saleState } from "@/lib/offers";
import type { ProductViewSource } from "@/lib/product-view";
import { formatDate } from "@/lib/tz";
import { requestCta, lessonsLabel, PRODUCT_TYPE_LABEL, type ProductType } from "@/lib/types";
import { COURSE_CATEGORY_LABEL, productTopics, readingLabel } from "@/lib/course-categories";
import { CategoryIcons } from "./category-icons";
import { ProductImage } from "./product-art";
import { TrackedLink } from "./tracking";
import { FlowerOfLife, SacredButton } from "./sacred-button";
import { TestimonialsRotator } from "./testimonials-rotator";
import { MoonCircleArt } from "./moon-circle-art";
import { TierPortal } from "./tier-portal";
import { readTierCard, readTierEmblem } from "@/lib/tier-card";
import { readTierLook } from "@/lib/tier-look";
import type { MoonCircleSky } from "@/lib/moon-circle-sky";
import { readPageTexts, studioKindOf } from "@/lib/product-texts";
import { perkIcon } from "./perk-icons";
import { Tr } from "@/lib/i18n/client";
import { isContactOnly } from "@/lib/contact-only";
import { ContactForm } from "./contact-form";

/** La raya dorada con la estrellita en medio. */
function GoldStar({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`mx-auto flex max-w-[13rem] items-center gap-3 ${className}`} style={{ color: "var(--c-gold)" }}>
      <span className="h-px flex-1" style={{ background: "linear-gradient(90deg, transparent, var(--c-gold))" }} />
      <span className="text-xs">✦</span>
      <span className="h-px flex-1" style={{ background: "linear-gradient(270deg, transparent, var(--c-gold))" }} />
    </div>
  );
}

/** Lo que pinta la ficha de un producto, en datos planos (de la BD o del formulario del panel). */
export type ProductPageProduct = ProductViewSource & {
  description: string | null;
  /** null = texto de antes | "MD" = con formato (lib/rich-text.ts). */
  descriptionFormat: string | null;
  instructions: string | null;
  meetingUrl: string | null;
  capacity: number | null;
  files: { id: string; name: string; kind: string }[];
  modules: { id: string; title: string; lessons: { id: string; title: string; durationMin: number | null; parts: { kind: string; file?: { kind: string } | null }[] }[] }[];
  /** Membresía: lo que incluye (ya sin lo archivado ni lo de otras creadoras). */
  includes: { id: string; title: string; slug: string; type: string; status: string; lessons: number }[];
  /** Membresía: las últimas publicaciones ya visibles. */
  posts: { id: string; title: string; publishedAt: Date }[];
  /** Lecturas, sesiones y círculos: sus frases y pasos propios (lib/product-texts.ts). */
  pageTexts?: unknown;
  /** Círculo de la luna: la foto de su página, encima de «Qué incluye» (vacía, no sale). */
  pageImageUrl?: string | null;
};

export type ProductPageViewProps = {
  username: string;
  product: ProductPageProduct;
  /** Zona horaria de la creadora (fechas de la oferta, del taller y de las publicaciones). */
  timeZone: string;
  /** Web personal sin cobros: lo de pago en la web solo lo ve la dueña, con un aviso. */
  signupsOnly: boolean;
  /** Quién vende (lib/legal.ts → sellerStatement) y si se dice (con su nombre legal). */
  seller: { line: string; named: boolean };
  /** Plazas que quedan de un taller (null = sin límite). */
  seatsLeft: number | null;
  /** Las opiniones de la portada: se ven igual que allí (una cada vez, sin título). */
  testimonials: { id: string; quote: string; author: string; role?: string | null }[];
  /** Producto gratis con email: datos del formulario (responsable del tratamiento, etc.). */
  claim: { legalComplete: boolean; isOwner: boolean; responsible: string; processorName: string | null; creatorDisplayName: string; demo: boolean; previewSent?: { email: string } | null };
  /** Clic en el botón para las métricas (null para la dueña y en la vista previa). */
  clickEvent: { creatorId: string; type: "PRODUCT_CLICK"; productId: string } | null;
  /** Círculo de la luna: su luna (nueva, llena o eclipse), el signo y la frase, en lugar de la foto. */
  moonSky?: MoonCircleSky | null;
  /** Lectura o sesión 1:1 (lib/contact-only.ts): el email de la dueña. Su botón abre un email en vez del formulario. */
  contactEmail?: string | null;
  /** Membresía: su nivel entre las de la web (el icono de su portal, sin uno propio) y si se dice «Nivel I…». */
  tierLevel?: { level: number; showLevel: boolean } | null;
  now?: Date;
};

const KIND_ICON: Record<string, typeof Video> = { VIDEO: Video, AUDIO: Headphones, PDF: FileText, TEXT: FileText, EXERCISE: Sparkles, IMAGE: FileText, LINK: Download, OTHER: Download };

/**
 * Ficha pública de un producto (dentro de CreatorShell), sin datos de la BD: la ruta pública
 * (app/[username]/[slug]/page.tsx) y la vista previa en vivo del panel pintan este mismo marcado.
 */
/** Bajo el botón de lo que se pide escribiendo: cómo funciona, en tres pasos. */
function RequestSteps() {
  const steps = ["Me escribes", "Te respondo por email", "Pagas y recibes tu acceso"];
  return (
    <div className="mt-6" data-request-steps>
      <p className="cp-eyebrow text-center !text-[0.6rem]"><Tr s={"Sin pagar nada aquí"} /></p>
      <ol className="cp-steps mx-auto mt-3 w-fit">
        {steps.map((s, i) => (
          <li key={s}>
            <span className="cp-steps-dot">{i + 1}</span>
            <span><Tr s={s} /></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ProductPageView({ username, product: p, timeZone, seller, seatsLeft, testimonials, claim: claimInfo, clickEvent, moonSky, contactEmail, tierLevel, now = new Date() }: ProductPageViewProps) {
  const type = p.type as ProductType;
  // Cómo se consigue (lib/access-mode.ts): pago aquí, gratis con email o pago en otra web.
  const accessMode = asAccessMode(p.accessMode);
  const paid = accessMode === "PAID";
  const free = accessMode === "FREE_EMAIL";
  const external = accessMode === "EXTERNAL" && !!p.externalUrl;
  const externalSite = external ? externalHost(p.externalUrl) : null;
  // Web personal: junto al precio, cuándo hay reembolso de lo que se paga fuera (las condiciones, en la página legal).
  const externalPolicy = external && process.env.NEXT_PUBLIC_SITE_MODE?.trim() === "personal" ? externalPolicyLine(type, isInstantDelivery(type, p.deliveryMode)) : null;
  const cta = free ? p.ctaLabel || "Quiero el acceso gratis" : external ? externalButtonLabel(p) : requestCta(type, p.ctaLabel);
  // Oferta activa (lib/offers.ts): solo en lo que se paga aquí. El checkout cobra lo mismo (calculado en el servidor).
  const sale = paid ? saleState(p, now) : null;
  const onSale = !!sale?.active;
  const price = free ? "Gratis" : formatPrice(onSale ? sale!.priceCents : p.priceCents, p.currency, p.billingInterval);
  const regularPrice = onSale ? formatPrice(sale!.regularCents, p.currency, p.billingInterval) : null;
  const saleLine = onSale ? [sale!.label, sale!.percentOff && !sale!.label?.includes("%") ? `−${sale!.percentOff} %` : null, saleEndsLabel(sale!.endsAt, timeZone)].filter(Boolean).join(" · ") : null;
  // El precio de lo que se paga fuera es informativo y opcional: sin precio, no se muestra.
  const showPrice = !external || p.priceCents > 0;
  // Lecturas y sesiones 1:1: se piden con la carta de contacto (le llega a ella por email; no hace falta programa de correo).
  const contactOnly = isContactOnly(p);
  const checkoutHref = contactOnly ? "#escribeme" : `${productPath(username, p, "request")}`;
  const lessons = p.modules.reduce((a, m) => a + m.lessons.length, 0);
  // Lo que se promete tiene que ser verdad: archivos y enlaces por separado, y «preparado para ti» si lo hace la creadora.
  const personal = type === "DIGITAL" && !isInstantDelivery(type, p.deliveryMode);
  const content = digitalContentText(p.files);
  const contentPerk = content ? [{ icon: Download, text: content }] : [];

  // Lo que pasa al pulsar el botón, según cómo se consigue.
  const afterCta = free ? "con tu email" : "cuando lo confirmemos";
  // Taller en directo: fecha fija y plazas.
  const workshop = p.type === "SESSION" && p.groupSession && p.eventStartAt ? { at: p.eventStartAt, past: p.eventStartAt <= now } : null;
  const full = seatsLeft === 0;
  const videoText = meetingProvider(p.meetingUrl) === "zoom" ? "Por Zoom" : "Por videollamada";
  const externalPerk = externalSite ? [{ icon: ExternalLink, text: `${type === "SESSION" ? "Reserva y pago" : "Pago"} en ${externalSite}` }] : [];
  const basePerks: { icon: typeof Zap; text: string }[] =
    type === "DIGITAL"
      ? personal
        ? [{ icon: Mail, text: "Te la envío por email" }, { icon: Sparkles, text: "Preparada personalmente para ti" }, { icon: Heart, text: "Antes lo hablamos con calma" }, ...externalPerk]
        : external
          ? [...contentPerk, ...externalPerk]
          : paid
            ? [{ icon: Mail, text: "Te la envío por email" }, { icon: Sparkles, text: "Preparada personalmente para ti" }, { icon: Heart, text: "Antes lo hablamos con calma" }]
            : [{ icon: Zap, text: `Acceso inmediato ${afterCta}` }, ...contentPerk, { icon: InfinityIcon, text: "Disponible siempre en tu cuenta" }]
      : type === "SESSION"
        ? external
          ? [{ icon: Clock, text: `${p.durationMin ?? 60} minutos` }, { icon: Video, text: "Por videollamada" }, ...externalPerk]
          : workshop
            ? [
                { icon: Clock, text: `${p.durationMin ?? 60} minutos` },
                { icon: Video, text: `${videoText}, en directo` },
                ...(seatsLeft !== null && !workshop.past ? [{ icon: Users, text: full ? "Completo" : `Quedan ${seatsLeft} ${seatsLeft === 1 ? "plaza" : "plazas"}` }] : []),
              ]
            : [{ icon: Clock, text: `${p.durationMin ?? 60} minutos` }, { icon: Video, text: videoText }, { icon: CalendarDays, text: "Elegimos juntas el día y la hora" }, { icon: Mail, text: "Lo cerramos por email" }]
        : type === "COURSE"
          ? [
              // Un curso que se paga fuera puede no tener lecciones aquí: entonces no se prometen.
              ...(lessons > 0
                ? [
                    { icon: PlayCircle, text: lessonsLabel(lessons) },
                    { icon: Sparkles, text: "A tu ritmo, con progreso guardado" },
                  ]
                : []),
              ...(external ? externalPerk : [{ icon: InfinityIcon, text: free ? "Gratis y para siempre" : "Acceso de por vida" }]),
            ]
          : free
            ? [{ icon: Sparkles, text: "Contenido exclusivo para la comunidad" }, { icon: Mail, text: "Entras con tu email" }, { icon: Lock, text: "Acceso privado" }]
            : external
              ? [{ icon: Sparkles, text: "Contenido exclusivo cada mes" }, ...externalPerk]
              : [{ icon: Sparkles, text: "Contenido exclusivo cada mes" }, { icon: Mail, text: "Lo hablamos por email" }, { icon: Lock, text: "Acceso privado" }];
  // Lo que la dueña ha escrito en su estudio (si no, lo de siempre).
  const studioKind = studioKindOf(p);
  const own = studioKind ? readPageTexts(p.pageTexts, studioKind) : { perks: null, icons: null, steps: null, cardCta: null };
  const ownIcon = (i: number, fallback: typeof Zap) => perkIcon(own.icons?.[i], fallback);
  const perks: { icon: typeof Zap; text: string }[] =
    own.perks && studioKind === "reading"
      ? own.perks.map((text, i) => ({ icon: ownIcon(i, [Mail, Sparkles, Heart][i]), text }))
      : own.perks && studioKind === "session"
        ? [{ icon: Clock, text: `${p.durationMin ?? 60} minutos` }, ...own.perks.map((text, i) => ({ icon: ownIcon(i, [Video, CalendarDays, Mail][i]), text }))]
        : own.perks && studioKind === "circle"
          ? [basePerks[0], { icon: ownIcon(0, Video), text: own.perks[0] }, ...basePerks.slice(2).filter((k) => k.icon === Users)]
          : basePerks;
  const buttonClass = "cp-btn mt-6 !hidden w-full md:!flex"; // «!»: .cp-btn (fuera de capa) pisaba «hidden» y en el móvil salía el botón doble
  // Un solo formulario: en móvil queda justo bajo el precio y la barra fija lleva a él. Sin los
  // datos legales completos no se ofrece: la privacidad que se acepta no diría quién trata los datos
  // (el servidor tampoco lo admite, lib/free-access.ts).
  const claim = !free ? null : !claimInfo.legalComplete ? (
    <div className="cp-card px-4 py-3 text-sm">
      <p><Tr s={"Todavía no puedes apuntarte: falta completar los datos legales de esta página."} /></p>
      {claimInfo.isOwner && (
        <Link href="/panel/ajustes/legal" className="mt-2 inline-block font-semibold underline underline-offset-4"><Tr s={"Completar mis datos legales"} /></Link>
      )}
    </div>
  ) : (
    <ClaimForm
      productId={p.id}
      productTitle={p.title}
      cta={cta}
      responsible={claimInfo.responsible}
      privacyHref={creatorLegalHref(username, "privacidad")}
      processorName={claimInfo.processorName}
      creatorDisplayName={claimInfo.creatorDisplayName}
      demo={claimInfo.demo}
      previewSent={claimInfo.previewSent}
    />
  );

  // Lecturas y sesiones 1:1 que se piden escribiendo: foto en formato reel y un solo panel.
  // También los talleres, los círculos de la luna, los cursos y las membresías (estas, con su portal en vez de la foto).
  const showcase = paid && (type === "DIGITAL" || type === "SESSION" || type === "COURSE" || type === "MEMBERSHIP");
  const membership = type === "MEMBERSHIP";
  // Su portal: el mismo que en «Mis membresías» del área (su paisaje, su icono y la frase de su carta en la web).
  const tierCard = membership ? readTierCard(p.pageTexts) : null;
  const topics = productTopics(p).filter((c) => c !== "ESPECIAL");
  // «Curso · Astrología + Mi energía»: cada palabra traducida por separado (los temas van detrás del primer «·»).
  const kindHead = type === "DIGITAL" ? readingLabel(p) : type === "COURSE" ? "Curso" : membership ? "Comunidad" : p.groupSession ? (p.moonCircle ? "Círculo de la luna" : "Taller en directo") : "Sesión";
  const kindParts = [kindHead, ...((type === "COURSE" || (type === "SESSION" && !p.groupSession)) ? topics.map((c) => COURSE_CATEGORY_LABEL[c]) : [])];
  // El icono junto a «Comunidad»: la luna en la de los círculos; en las demás, el de su tema o unas chispas.
  const showTopics: typeof topics = membership && p.moonCircle ? ["LUNA"] : topics;
  const circlePhoto = p.moonCircle && type === "SESSION" ? (p.pageImageUrl ?? null) : null;

  return (
    <>
      <main className={`cp-luxe mx-auto max-w-5xl px-4 pb-36 pt-4 md:grid md:gap-10 md:pb-20 md:pt-10 ${showcase ? "md:grid-cols-[minmax(0,330px)_1fr] md:items-start" : "md:grid-cols-[1.1fr_0.9fr]"}`}>
        {showcase ? (
          <>
            <div className="mx-auto w-full max-w-[330px] md:mx-0 md:max-w-none">
              {membership ? (
                <TierPortal
                  level={tierLevel?.level ?? 0}
                  showLevel={tierLevel?.showLevel ?? false}
                  image={p.imageUrl}
                  look={readTierLook(p.pageTexts)}
                  emblem={readTierEmblem(p.pageTexts)}
                  title={p.title}
                  intro={tierCard?.intro || null}
                  ariaLabel={p.title}
                />
              ) : (
                <div className="cp-show-photo">
                  {p.moonCircle && moonSky ? <MoonCircleArt sky={moonSky} /> : <ProductImage src={p.imageUrl} emoji={p.emoji} title={p.title} editId={p.id} sizes="(min-width: 768px) 330px, 90vw" />}
                </div>
              )}
            </div>
            <section className="cp-show-panel mt-7 md:mt-0" aria-label={p.title}>
              <FlowerOfLife className="cp-show-geo" strokeWidth={0.25} />
              <div className="flex items-center gap-3">
                <span className="cp-show-icon">{showTopics.length ? <CategoryIcons categories={showTopics} size={2.6} gap={0.2} /> : <Sparkles className="h-9 w-9" strokeWidth={1.1} />}</span>
                <span className="cp-eyebrow !tracking-[0.32em]" style={{ color: "var(--c-gold)" }}>{kindParts.map((w, i) => (
                  <Fragment key={i}>
                    {i === 1 ? " · " : i > 1 ? " + " : ""}
                    <Tr s={w} />
                  </Fragment>
                ))}</span>
              </div>
              <h1 className="cp-display cp-thin mt-5 text-[2.5rem] leading-[1.05] sm:text-[3rem]">{p.title}</h1>
              <div aria-hidden className="mt-4 flex max-w-[12rem] items-center gap-3" style={{ color: "var(--c-gold)" }}>
                <span className="h-px flex-1" style={{ background: "linear-gradient(90deg, transparent, var(--c-gold))" }} />
                <span className="text-xs">✦</span>
                <span className="h-px flex-1" style={{ background: "linear-gradient(270deg, transparent, var(--c-gold))" }} />
              </div>
              {workshop && (
                <p className="mt-4 flex items-center gap-2.5 text-[1.05rem]">
                  <CalendarDays className="cp-gold h-5 w-5" strokeWidth={1.4} /> <LocalDateTime iso={workshop.at.toISOString()} ownerTz={timeZone} />
                </p>
              )}
              {p.summary && <p className="cp-muted cp-thin-text mt-4 text-[1.05rem] leading-relaxed"><Tr s={p.summary} /></p>}
              <ul className="cp-show-perks mt-6">
                {perks.map((k, ki) => (
                  <li key={ki}>
                    <k.icon className="h-[1.1rem] w-[1.1rem]" strokeWidth={1.4} />
                    <Tr s={k.text} />
                  </li>
                ))}
              </ul>
              {workshop && (workshop.past || full) ? (
                <p className="cp-show-closed mt-7">{workshop.past ? (p.moonCircle ? <Tr s={"Este círculo ya se celebró."} /> : <Tr s={"Este taller ya se celebró."} />) : <Tr s={"Completo: no quedan plazas."} />}</p>
              ) : contactOnly ? (
                <ContactForm username={username} label={cta} look="sacred" page={p.title} anchor="escribeme" wrapClassName="mt-7 scroll-mt-24" buttonClassName="w-full" />
              ) : (
                <SacredButton href={checkoutHref} label={cta} event={clickEvent} ariaLabel={`${cta}: ${p.title}`} className="!mt-7 w-full" />
              )}
              <div className="mt-5 flex items-end justify-between gap-4">
              <ol className="grid gap-1.5">
                {(own.steps ?? ["Me escribes", "Te respondo por email", type === "SESSION" ? "Lo cerramos y te envío el enlace" : type === "COURSE" ? "Lo cerramos y te abro el curso" : membership ? "Pagas y recibes tu acceso" : "Lo cerramos y te lo envío"]).map((s, i) => (
                  <li key={i} className="flex items-baseline gap-3 text-[0.9rem]">
                    <span className="cp-roman !w-6 !text-[1.05rem]"><Tr s={["I", "II", "III"][i]} /></span>
                    <span className="cp-thin-text cp-muted"><Tr s={s} /></span>
                  </li>
                ))}
              </ol>
                <div className="text-right">
                  {saleLine && <span className="cp-tag mb-2"><Tr s={"Oferta ·"} />{" "}<Tr s={saleLine} /></span>}
                  <p className="cp-show-price" data-price>
                    {regularPrice && <s className="cp-faint mr-2 text-[1.3rem]"><Tr s={regularPrice} /></s>}
                    {price}
                  </p>
                </div>
              </div>
              {onSale && membership && <p className="cp-muted mt-3 text-xs"><Tr s={"El precio de oferta es el del primer pago. Las renovaciones van al precio normal ("} /><Tr s={regularPrice} />).</p>}
              {p.moonCircle && <CircleHowTo />}
            </section>
          </>
        ) : (
        <>
        <div>
          <div className="cp-luxe-frame relative aspect-[4/3]">
            <ProductImage src={p.imageUrl} emoji={p.emoji} title={p.title} editId={p.id} />
          </div>
        </div>

        <div className="mt-7 md:mt-0">
          {/* Un curso con tema lleva el icono de su tema (o sus temas) en dorado; si no, su emoji. */}
          <p className="cp-eyebrow flex items-center gap-1.5">
            {(type === "COURSE" || type === "DIGITAL") && productTopics(p).length ? (
              <CategoryIcons categories={productTopics(p)} size={1.3} className="cp-gold" gap={0.1} />
            ) : (
              p.emoji
            )}{" "}
            {type === "MEMBERSHIP" ? <Tr s={"Comunidad"} /> : type === "DIGITAL" ? readingLabel(p) : PRODUCT_TYPE_LABEL[type]}
          </p>
          <h1 className="cp-display mt-3 text-[2.5rem] sm:text-[3rem]">{p.title}</h1>
          {p.summary && <p className="cp-muted mt-3 text-[1.02rem] leading-relaxed"><Tr s={p.summary} /></p>}
          {showPrice && !paid && (
            <p className="mt-6 text-3xl font-semibold tracking-tight" data-price>
              {regularPrice && (
                <s className="cp-muted mr-2 text-xl font-normal" data-regular-price>
                  <Tr s={regularPrice} />
                </s>
              )}
              {price}
            </p>
          )}
          {saleLine && !paid && (
            <p className="mt-2" data-sale>
              <span className="cp-tag"><Tr s={"Oferta ·"} />{" "}<Tr s={saleLine} /></span>
            </p>
          )}
          {onSale && type === "MEMBERSHIP" && <p className="cp-muted mt-2 text-xs"><Tr s={"El precio de oferta es el del primer pago. Las renovaciones van al precio normal ("} /><Tr s={regularPrice} />).</p>}
          {external && externalSite ? (
            <p className={`cp-muted text-xs ${showPrice ? "" : "mt-6"}`}><Tr s={"Pago en"} />{" "}<Tr s={externalSite} /></p>
          ) : null}
          {externalPolicy && (
            <p className="cp-muted mt-1.5 max-w-md text-xs leading-snug" data-refund-policy>
              <Tr s={externalPolicy} />{" "}
              <Link href={creatorLegalHref(username, "condiciones")} className="underline underline-offset-4"><Tr s={"Ver condiciones"} /></Link>
            </p>
          )}

          {workshop && (
            <p className="mt-4 flex items-center gap-2 text-[1.02rem] font-semibold">
              <CalendarDays className="cp-gold h-5 w-5" /> <LocalDateTime iso={workshop.at.toISOString()} ownerTz={timeZone} />
            </p>
          )}
          {workshop && (workshop.past || full) ? (
            <p className="mt-6 rounded-xl px-4 py-3 text-sm font-semibold" style={{ background: "var(--c-line)" }}>
              {workshop.past ? <Tr s={"Este taller ya se celebró."} /> : <Tr s={"Completo: no quedan plazas."} />}
            </p>
          ) : paid ? (
            <div className="cp-invite mt-7" data-invite>
              <div className="cp-invite-ornament" aria-hidden>
                <span>✦</span>
              </div>
              <p className="cp-eyebrow mt-4 text-center !text-[0.62rem]"><Tr s={"Tu inversión"} /></p>
              <p className="cp-display mt-1 text-center text-[2.6rem] leading-none" data-price>
                {regularPrice && (
                  <s className="cp-muted mr-2 text-[1.4rem]" data-regular-price>
                    <Tr s={regularPrice} />
                  </s>
                )}
                {price}
              </p>
              {saleLine && (
                <p className="mt-3 text-center" data-sale>
                  <span className="cp-tag"><Tr s={"Oferta ·"} />{" "}<Tr s={saleLine} /></span>
                </p>
              )}
              <TrackedLink href={checkoutHref} event={clickEvent} className="cp-btn-invite mt-6 !hidden w-full md:!flex">
                <Mail className="h-4 w-4" /> <span><Tr s={cta} /></span> <Sparkles className="h-3.5 w-3.5 opacity-80" />
              </TrackedLink>
              <RequestSteps />
            </div>
          ) : external ? (
            <ExternalButton href={p.externalUrl!} label={cta} className={buttonClass} event={clickEvent} />
          ) : null}
          {claim && (
            <div id="acceso" className="mt-6 scroll-mt-20">
              {claim}
            </div>
          )}

          <ul className="mt-7 grid gap-2.5">
            {perks.map((k, ki) => (
              <li key={ki} className="flex items-center gap-3 text-sm">
                <span className="grid h-8 w-8 place-items-center rounded-full border" style={{ borderColor: "var(--c-line)" }}>
                  <k.icon className="cp-gold h-4 w-4" />
                </span>
                <Tr s={k.text} />
              </li>
            ))}
          </ul>
          {p.moonCircle && <CircleHowTo />}
        </div>
        </>
        )}

        <div className="md:col-span-2">
          {/* Círculo de la luna: su foto (si la tiene), encima de «Qué incluye». */}
          {circlePhoto && (
            <div className="cp-luxe-frame relative mx-auto mt-16 aspect-[16/9] max-w-3xl" data-circle-photo>
              <ProductImage src={circlePhoto} title={p.title} sizes="(min-width: 768px) 768px, 92vw" />
            </div>
          )}
          {p.description && (
            <section className={`mx-auto max-w-3xl ${circlePhoto ? "mt-12" : "mt-16"}`} aria-labelledby="incluye">
              <div className="text-center">
                <p className="cp-eyebrow !tracking-[0.4em]" style={{ color: "var(--c-gold)" }}><Tr s={"Para ti"} /></p>
                <h2 id="incluye" className="cp-display cp-thin mt-2 text-[2.4rem] italic"><Tr s={"Qué incluye"} /></h2>
                <GoldStar className="mt-3" />
              </div>
              <div className="cp-include-panel mt-8">
                <FlowerOfLife className="cp-include-geo" strokeWidth={0.22} />
                <RichContent text={p.description} format={p.descriptionFormat} legacy="description" tone="page" headingLevel={3} listMarker="star" className="cp-include-text space-y-4" />
              </div>
            </section>
          )}

          {personal && p.instructions && (
            <section className="mx-auto mt-14 max-w-3xl text-center" aria-labelledby="recibes">
              <h2 id="recibes" className="cp-display cp-thin text-[2rem] italic"><Tr s={"Cómo lo recibes"} /></h2>
              <GoldStar className="mt-3" />
              <p className="cp-muted cp-thin-text mx-auto mt-5 max-w-xl whitespace-pre-line text-[1.05rem] leading-relaxed"><Tr s={p.instructions} /></p>
            </section>
          )}

          {type === "COURSE" && p.modules.length > 0 && (
            <section className="mx-auto mt-16 max-w-3xl" aria-labelledby="programa">
              <div className="text-center">
                <p className="cp-eyebrow !tracking-[0.4em]" style={{ color: "var(--c-gold)" }}><Tr s={"Paso a paso"} /></p>
                <h2 id="programa" className="cp-display cp-thin mt-2 text-[2.4rem] italic"><Tr s={"Programa"} /></h2>
                <GoldStar className="mt-3" />
              </div>
              <div className="mt-8 space-y-4">
                {p.modules.map((m, i) => (
                  <div key={m.id} className="cp-card p-6 sm:p-7">
                    <div className="flex items-baseline gap-4">
                      <span className="cp-roman !w-auto !text-[1.6rem]"><Tr s={["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][i] ?? i + 1} /></span>
                      <p className="cp-display cp-thin text-[1.5rem] leading-tight">{m.title}</p>
                    </div>
                    <ul className="cp-lessons mt-4">
                      {m.lessons.map((l) => {
                        const views = lessonPartViews(l.parts);
                        const Icon = views[0] ? PART_ICON[views[0]] : FileText;
                        return (
                          <li key={l.id} className="flex items-center gap-3 text-[0.95rem]">
                            <Icon className="cp-gold h-4 w-4 shrink-0" strokeWidth={1.5} />
                            <span className="flex-1">{l.title}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {type === "DIGITAL" && p.files.length > 0 && (
            <section className="mt-12 max-w-2xl">
              <h2 className="cp-display text-[1.9rem]">{p.files.some((f) => f.kind === "LINK") ? <Tr s={"Qué recibes"} /> : <Tr s={"Archivos"} />}</h2>
              <ul className="mt-4 space-y-2">
                {p.files.map((f) => {
                  const Icon = KIND_ICON[f.kind] ?? FileText;
                  return (
                    <li key={f.id} className="cp-card flex items-center gap-3 px-4 py-3 text-sm">
                      <Icon className="cp-gold h-4 w-4" />
                      <span className="flex-1">{f.name}</span>
                      <Lock className="cp-faint h-3.5 w-3.5" />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {type === "MEMBERSHIP" && p.includes.length > 0 && (
            <section className="mt-12 max-w-2xl">
              <h2 className="cp-display text-[1.9rem]"><Tr s={"Con esta membresía también tienes"} /></h2>
              <ul className="mt-4 space-y-2">
                {p.includes.map((ip) => {
                  const label = (
                    <>
                      <BookOpen className="cp-gold h-4 w-4" />
                      <span className="flex-1"><Tr s={"Curso «"} />{ip.title}» · {ip.lessons} {ip.lessons === 1 ? <Tr s={"lección"} /> : "lecciones"}</span>
                      {ip.status !== "PUBLISHED" && <span className="cp-faint text-xs"><Tr s={"Exclusivo para miembros"} /></span>}
                    </>
                  );
                  return (
                    <li key={ip.id}>
                      {ip.status === "PUBLISHED" ? (
                        <Link href={`${productPath(username, ip)}`} className="cp-card flex items-center gap-3 px-4 py-3.5 text-sm">{label}</Link>
                      ) : (
                        <div className="cp-card flex items-center gap-3 px-4 py-3.5 text-sm">{label}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {type === "MEMBERSHIP" && p.posts.length > 0 && (
            <section className="mt-12 max-w-2xl">
              <h2 className="cp-display text-[1.9rem]"><Tr s={"Lo último en la comunidad"} /></h2>
              <ul className="mt-4 space-y-2">
                {p.posts.map((post) => (
                  <li key={post.id} className="cp-card flex items-center gap-3 px-4 py-3.5 text-sm">
                    <Lock className="cp-gold h-4 w-4" />
                    <span className="flex-1">{post.title}</span>
                    <span className="cp-faint text-xs">{formatDate(post.publishedAt, { day: "numeric", month: "short" }, timeZone)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {testimonials.length > 0 && (
            <section className="mx-auto mt-16 max-w-3xl">
              <h2 className="sr-only"><Tr s={"Lo que dicen"} /></h2>
              <GoldStar />
              <TestimonialsRotator items={testimonials} />
            </section>
          )}

          <p className="cp-muted mt-10 flex items-center gap-2 text-xs">
            <ShieldCheck className="h-4 w-4" />
            {paid ? (
              <span><Tr s={"Sin pagar nada aquí · Me escribes y lo hablamos por email ·"} />{" "}
                <Link href={creatorLegalHref(username, "privacidad")} className="underline underline-offset-4"><Tr s={"Privacidad"} /></Link>
              </span>
            ) : free ? (
              <span><Tr s={"Gratis · Solo necesitas tu email ·"} />{" "}
                <Link href={creatorLegalHref(username, "privacidad")} className="underline underline-offset-4"><Tr s={"Privacidad"} /></Link>
              </span>
            ) : (
              <span>{externalSite ? <Tr s={"El pago se hace en {site}, fuera de esta web."} vars={{ site: externalSite }} /> : <Tr s={"El pago se hace fuera de esta web."} />}</span>
            )}
          </p>
        </div>
      </main>

      {/* CTA fijo en móvil */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t px-4 pb-[max(env(safe-area-inset-bottom),0.9rem)] pt-3 backdrop-blur-xl md:hidden"
        style={{ borderColor: "var(--c-line)", background: "color-mix(in oklab, var(--c-bg) 85%, transparent)" }}
      >
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs" style={{ color: "var(--c-muted)" }}>{p.title}</p>
            {showPrice ? (
              <p className="text-lg font-semibold">
                {regularPrice && <s className="cp-muted mr-1.5 text-sm font-normal"><Tr s={regularPrice} /></s>}
                {price}
              </p>
            ) : (
              externalSite && <p className="text-sm font-semibold"><Tr s={"Pago en"} />{" "}<Tr s={externalSite} /></p>
            )}
          </div>
          {paid && contactOnly ? (
            // Un enlace normal: así el cambio de #escribeme abre la carta de la ficha (contact-form.tsx).
            <a href="#escribeme" aria-label={`${cta}: ${p.title}`} className="cp-sacred-btn !mt-0 !min-h-[3rem] shrink-0 !px-5 !text-[1.15rem]">
              <span className="cp-sacred-label"><Mail className="h-5 w-5" strokeWidth={1.3} /><Tr s={"Escríbeme"} /></span>
            </a>
          ) : paid ? (
            <SacredButton href={checkoutHref} label="Escríbeme" event={clickEvent} ariaLabel={`${cta}: ${p.title}`} className="!mt-0 !min-h-[3rem] shrink-0 !px-5 !text-[1.15rem]" />
          ) : external ? (
            <ExternalButton href={p.externalUrl!} label={cta} className="cp-btn" event={clickEvent} />
          ) : free ? (
            <a href="#acceso" className="cp-btn">
              <Tr s={cta} />
            </a>
          ) : null}
        </div>
      </div>
    </>
  );
}

/** Cómo funciona un círculo de la luna: en directo por Zoom, el enlace en su área y luego lo que se guarda de él. */
function CircleHowTo() {
  const steps = [
    { icon: Video, title: "En directo por Zoom", text: "El círculo se celebra en directo, por Zoom." },
    { icon: Mail, title: "El enlace, en tu área", text: "Te llega a tu área, en «Mis membresías»." },
    { icon: PlayCircle, title: "Lo que queda guardado", text: "Cuando termine, subo allí lo del círculo (el vídeo, un audio o un PDF) para que lo veas, lo escuches o lo descargues cuando quieras." },
  ];
  return (
    <div className="mt-7 border-t pt-6" style={{ borderColor: "color-mix(in srgb, var(--c-gold) 30%, transparent)" }} data-circle-howto>
      <p className="cp-eyebrow !tracking-[0.28em]" style={{ color: "var(--c-gold)" }}><Tr s={"Cómo funciona"} /></p>
      <ol className="mt-4 grid gap-4">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3.5">
            <span className="cp-gold mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full border" style={{ borderColor: "color-mix(in srgb, var(--c-gold) 45%, transparent)" }}>
              <s.icon className="h-[1.05rem] w-[1.05rem]" strokeWidth={1.4} />
            </span>
            <span>
              <span className="block text-[0.98rem] font-medium"><Tr s={s.title} /></span>
              <span className="cp-thin-text cp-muted block text-[0.9rem] leading-relaxed"><Tr s={s.text} /></span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
