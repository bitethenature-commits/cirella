import { areaProductPath, productPath } from "@/lib/public-paths";
import Link from "next/link";
import { ArrowRight, Moon, UsersRound } from "lucide-react";
import { EmptyState } from "@/components/ui/empty";
import { requireBuyerFull } from "@/lib/buyer-access";
import { communityTiers } from "@/lib/community-tiers";
import { getCustomerLibrary } from "@/lib/customer";
import { prisma } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { lastDayText } from "@/lib/access-end";
import { includedMembershipsForUser } from "@/lib/membership-access";
import { ownerUsername } from "@/lib/site-mode";
import { capitalize, formatDate, sessionWhen } from "@/lib/tz";
import { BOOKING_STATUS_LABEL } from "@/lib/types";
import { freeMemberships } from "../free-memberships";
import { Thumb } from "../ui";
import { TierPortal } from "@/components/creator-page/tier-portal";
import { readTierCard, readTierEmblem } from "@/lib/tier-card";
import { readTierLook } from "@/lib/tier-look";
import { Tr } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

/**
 * «Mis membresías»: las membresías como portales (en la web personal, «Luna completa» y la de los círculos de la
 * luna). Las que tiene se abren hacia su membresía; las que no, salen tenues, con un candado antiguo, y llevan a
 * su ficha para unirse. Sin el nombre de la autora: el protagonismo es del espacio. Debajo, los círculos a los
 * que se apuntó sueltos (sin la membresía), con lo guardado de cada uno.
 */
export default async function MyMemberships() {
  const user = await requireBuyerFull("/area/membership");
  const [{ memberships, upcoming, past }, free, included] = await Promise.all([getCustomerLibrary(user.id), freeMemberships(user.id), includedMembershipsForUser(user.id)]);

  // De quién son los portales: la dueña de la web (modo personal) o la creadora de sus membresías.
  const owner = ownerUsername();
  const creator = owner
    ? await prisma.creator.findUnique({ where: { username: owner }, select: { id: true, username: true, timezone: true } })
    : await prisma.creator.findFirst({
        where: { id: { in: [...memberships.map((m) => m.creatorId), ...free.map((f) => f.product.creatorId), ...included.map((i) => i.product.creatorId)] } },
        select: { id: true, username: true, timezone: true },
      });
  const tiers = creator ? (await communityTiers(creator.id)).filter((t) => t.status === "PUBLISHED") : [];
  const details = tiers.length
    ? await prisma.product.findMany({ where: { id: { in: tiers.map((t) => t.id) } }, select: { id: true, slug: true, type: true, summary: true, imageUrl: true, priceCents: true, currency: true, billingInterval: true, pageTexts: true } })
    : [];
  const isOwner = !!creator && user.creator?.id === creator.id;
  const tt = await getT();

  const portals = tiers.map((t) => {
    const d = details.find((x) => x.id === t.id)!;
    const sub = memberships.find((m) => m.productId === t.id && (m.status === "ACTIVE" || m.status === "PAST_DUE"));
    const gift = free.find((f) => f.productId === t.id);
    const via = included.find((i) => i.productId === t.id);
    const open = isOwner || !!sub || !!gift || !!via;
    const note = isOwner
      ? "Tu espacio"
      : sub
        ? sub.status === "PAST_DUE"
          ? "Pago pendiente · actualiza tu tarjeta"
          : sub.cancelAtPeriodEnd
            ? tt("Activa hasta el {date}", { date: formatDate(sub.currentPeriodEnd, { day: "numeric", month: "long" }) })
            : tt("Se renueva el {date}", { date: formatDate(sub.currentPeriodEnd, { day: "numeric", month: "long" }) })
        : gift
          ? gift.expiresAt
            ? tt("Acceso hasta el {date}", { date: lastDayText(gift.expiresAt, creator!.timezone) })
            : "Acceso incluido"
          : via
            ? tt("Por estar en «{name}»", { name: via.via.title })
            : formatPrice(d.priceCents, d.currency, d.billingInterval);
    // La frase del portal: la que dejó en su panel (Comunidad → Cartas) o, si no, el resumen.
    const own = readTierCard(d.pageTexts);
    const phrase = own ? own.area : d.summary;
    return { t, d, open, note, phrase, href: open ? areaProductPath(d) : productPath(creator!.username, d) };
  });

  // Membresías de otras creadoras (modo plataforma): en una lista sencilla debajo.
  const inPortals = new Set(tiers.map((t) => t.id));
  const others = [
    ...memberships.filter((m) => !inPortals.has(m.productId) && (m.status === "ACTIVE" || m.status === "PAST_DUE")).map((m) => ({ id: m.productId, product: m.product })),
    ...free.filter((f) => !inPortals.has(f.productId)).map((f) => ({ id: f.productId, product: f.product })),
    ...included.filter((i) => !inPortals.has(i.productId)).map((i) => ({ id: i.productId, product: i.product })),
  ];

  // Los círculos de la luna a los que se apuntó sueltos: aquí solo los que vienen (del más cercano al más lejano;
  // el que está en curso sigue aquí hasta dos horas después, con su enlace). Los ya celebrados, solo en «Lo guardado».
  const seats = upcoming
    .filter((b) => b.product.moonCircle && b.status !== "CANCELLED")
    .sort((a, b) => (a.startAt?.getTime() ?? Infinity) - (b.startAt?.getTime() ?? Infinity));
  const hasPastCircles = past.some((b) => b.product.moonCircle && b.status !== "CANCELLED");
  // Los portales, a lo ancho según cuántos son (uno solo, centrado).
  const grid = portals.length >= 3 ? "md:grid-cols-3 lg:-mx-10" : portals.length === 2 ? "mx-auto max-w-4xl md:grid-cols-2" : "mx-auto max-w-md";

  return (
    <div>
      <h1 className="sr-only"><Tr s={"Mis membresías"} /></h1>

      {portals.length > 0 && (
        <div className={`grid gap-6 md:gap-5 lg:gap-7 ${grid}`} data-portals>
          {portals.map(({ t, d, open, note, phrase, href }, i) => (
            <TierPortal
              key={t.id}
              href={href}
              open={open}
              level={i}
              showLevel={!t.moonCircle && tiers.some((x) => x.includes.length > 0)}
              emblem={readTierEmblem(d.pageTexts)}
              look={readTierLook(d.pageTexts)}
              image={d.imageUrl}
              title={t.title}
              intro={phrase}
              style={{ animationDelay: `${i * 0.15}s` }}
              ariaLabel={open ? tt("Entrar en {name}", { name: t.title }) : tt("{name}: descubre cómo unirte", { name: t.title })}
              bottom={
                <>
                {open ? (
                  <span className="portal-cta inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold"><Tr s={"✦ Entrar al portal"} /></span>
                ) : (
                  <>
                    <AntiqueLock className="portal-lock h-24 w-20" />
                    <span className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full border border-gold/40 px-4 text-[0.8rem] font-semibold text-gold"><Tr s={"Descubrir este portal"} /></span>
                  </>
                )}
                <p className="mt-3 text-xs text-[#aba6bc]"><Tr s={note} /></p>
                </>
              }
            />
          ))}
        </div>
      )}

      {(seats.length > 0 || hasPastCircles) && (
        <section className="mx-auto mt-12 max-w-4xl" aria-labelledby="circulos-sueltos" data-block="circulos-sueltos">
          <h2 id="circulos-sueltos" className="eyebrow !text-ink"><Tr s={"Tus círculos de la luna"} /></h2>
          <div className="mt-3 space-y-2.5">
            {seats.length === 0 && <p className="text-sm text-muted"><Tr s={"Ahora no tienes ningún círculo próximo."} /></p>}
            {seats.map((b) => (
              <Link key={b.id} href={`/area/sessions/${b.id}`} className="card group flex items-center gap-4 border-l-4 border-l-gold p-4 transition hover:shadow-lift">
                <Moon aria-hidden className="h-5 w-5 shrink-0 text-gold" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{b.product.title}</span>
                  <span className="block text-sm text-muted">{b.startAt ? capitalize(sessionWhen(b.startAt, b.customerTimezone, b.creatorBrief.timezone)) : <Tr s={"Pendiente de elegir fecha"} />}</span>
                </span>
                <span className="chip shrink-0"><Tr s={BOOKING_STATUS_LABEL[b.status]} /></span>
              </Link>
            ))}
            {hasPastCircles && (
              <Link href="/area/sessions/past" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gold hover:underline">
                <Tr s={"Lo guardado de tus círculos"} /> <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="mt-12" aria-labelledby="otras">
          <h2 id="otras" className="eyebrow !text-ink"><Tr s={"Otras membresías"} /></h2>
          <div className="mt-3 space-y-2.5">
            {others.map((m) => (
              <div key={m.id} className="card flex items-center gap-4 p-4">
                <Thumb src={m.product.imageUrl} emoji={m.product.emoji} className="h-14 w-14" />
                <p className="min-w-0 flex-1 truncate font-semibold">{m.product.title}</p>
                <Link href={areaProductPath(m.product)} className="btn btn-primary btn-sm shrink-0"><Tr s={"Entrar"} /></Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {portals.length === 0 && others.length === 0 && seats.length === 0 && !hasPastCircles && (
        <EmptyState icon={<UsersRound className="h-5 w-5" />} title={(await getT())("Sin membresías")}><Tr s={"Cuando te unas a una comunidad aparecerá aquí."} /></EmptyState>
      )}
    </div>
  );
}

/** Un candado antiguo, de latón con filigrana y su ojo de cerradura. */
function AntiqueLock({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 100" className={className} aria-hidden>
      <defs>
        <linearGradient id="lock-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F7E5B8" />
          <stop offset="45%" stopColor="#C9A45F" />
          <stop offset="100%" stopColor="#7A5A26" />
        </linearGradient>
        <linearGradient id="lock-shackle" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#9C7A3C" />
          <stop offset="50%" stopColor="#F0D9A4" />
          <stop offset="100%" stopColor="#9C7A3C" />
        </linearGradient>
      </defs>
      {/* El arco. */}
      <path d="M24 48V32a16 16 0 0 1 32 0v16" fill="none" stroke="url(#lock-shackle)" strokeWidth="6" strokeLinecap="round" />
      {/* El cuerpo, con el borde festoneado arriba. */}
      <path d="M12 50q4-6 10-2q6-6 12-1q6-5 12 0q6-5 12 1q6-4 10 2v30a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12Z" fill="url(#lock-brass)" stroke="#5E4520" strokeWidth="1" />
      <path d="M18 56h44v22a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8Z" fill="none" stroke="#5E4520" strokeOpacity="0.55" strokeWidth="0.9" />
      {/* Filigrana. */}
      <g fill="none" stroke="#5E4520" strokeWidth="1.1" strokeLinecap="round" strokeOpacity="0.75">
        <path d="M22 62q-2 6 3 9q4 2 5-2" />
        <path d="M58 62q2 6-3 9q-4 2-5-2" />
        <path d="M30 82q10 5 20 0" />
      </g>
      {/* Remaches. */}
      <g fill="#F7E5B8" stroke="#5E4520" strokeWidth="0.6">
        <circle cx="21" cy="59" r="1.6" />
        <circle cx="59" cy="59" r="1.6" />
        <circle cx="21" cy="81" r="1.6" />
        <circle cx="59" cy="81" r="1.6" />
      </g>
      {/* El ojo de la cerradura. */}
      <circle cx="40" cy="65" r="5" fill="#2A1E0C" />
      <path d="M37.6 67h4.8l1.6 10h-8Z" fill="#2A1E0C" />
    </svg>
  );
}
