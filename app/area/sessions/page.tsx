import { productPath } from "@/lib/public-paths";
import Link from "next/link";
import { ArrowRight, CalendarDays, Plus, ScrollText, Users } from "lucide-react";
import type { ReactNode } from "react";
import { OracleCard } from "@/components/creator-page/oracle-card";
import type { PublicProduct } from "@/components/creator-page/creator-page-view";
import { requireBuyerFull } from "@/lib/buyer-access";
import { channelKindLabel } from "@/lib/channel-kind";
import { getCustomerLibrary } from "@/lib/customer";
import { liveMemberPostsFor } from "@/lib/community";
import { JoinButton, kindStyle } from "../membership/kind-style";
import { prisma } from "@/lib/db";
import { getPublicCreator } from "@/lib/public";
import { isPersonalMode, ownerUsername } from "@/lib/site-mode";
import { resolveTheme, themeStyle, themeAttrs } from "@/lib/templates";
import { BOOKING_STATUS_LABEL } from "@/lib/types";
import { capitalize, formatDate, sessionWhen } from "@/lib/tz";
import { MethodTag } from "../ui";
import { AreaText } from "../design-scope";
import { Tr } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

type Booking = Awaited<ReturnType<typeof getCustomerLibrary>>["upcoming"][number];
type LivePost = Awaited<ReturnType<typeof liveMemberPostsFor>>[number];
type Kind = "session" | "circle";

/**
 * De qué tipo es cada reserva, con la misma regla que la web (app/[username]/booking-steps-page.tsx): los
 * círculos de la luna aparte y todo lo demás que se reserva es una sesión (también una lectura en directo,
 * como «Lectura de Human Design»). Las lecturas son las que se preparan y se entregan (sin reserva).
 */
function kindOf(b: Booking): Kind {
  return b.product.moonCircle ? "circle" : "session";
}

const when = (b: Booking) =>
  b.startAt ? capitalize(sessionWhen(b.startAt, b.customerTimezone, b.creatorBrief.timezone)) : b.rescheduleRequestedAt ? `${b.creatorBrief.displayName} te propone otra fecha: elígela` : "Pendiente de elegir fecha";

const SOON = 4 * 3_600_000;

/**
 * «Lecturas y sesiones»: lo que se vive con fecha o se prepara para ella, en dos bloques que no se confunden: las
 * sesiones y las lecturas. Lo que puede coger además se abre en cartas como las de la web. Los círculos de la luna
 * no están aquí: tienen su membresía (en «Mis membresías»), y los sueltos salen debajo de los portales.
 */
export default async function MySessions() {
  const t = await getT();
  const user = await requireBuyerFull("/area/sessions");
  const { upcoming, past } = await getCustomerLibrary(user.id);
  // Las sesiones en directo, ceremonias y masterclass de sus membresías (también las que incluye su nivel). Los
  // círculos de la luna no: están en su membresía («Mis membresías»).
  const live = await liveMemberPostsFor(user.id);
  const liveSoon = (p: LivePost) => !!p.eventAt && p.eventAt.getTime() >= Date.now() - SOON;
  const liveSessions = live.filter((p) => p.kind !== "CIRCULO_LUNAR");
  const personal = isPersonalMode();

  // Las lecturas que se preparan y se entregan (sin reserva): sus pedidos, con si ya está entregada.
  const prepared = (
    await prisma.order.findMany({
      where: { buyerEmail: user.email, status: "PAID", productType: "DIGITAL" },
      orderBy: { paidAt: "desc" },
      include: { product: true },
    })
  ).filter((o) => channelKindLabel({ ...o.product, title: o.productTitle }) === "Lectura");

  const split = (k: Kind) => ({ next: upcoming.filter((b) => kindOf(b) === k), done: past.filter((b) => kindOf(b) === k) });
  const sessions = split("session");
  const readingCount = prepared.length;
  const sessionCount = sessions.next.length + sessions.done.length + liveSessions.length;

  // Lo que puede coger además (de la dueña, o de las creadoras de sus reservas).
  const owner = ownerUsername();
  const usernames = personal && owner ? [owner] : [...new Set([...upcoming, ...past].map((b) => b.creatorBrief.username))];
  const publics = (await Promise.all(usernames.map((u) => getPublicCreator(u)))).filter((d): d is NonNullable<typeof d> => !!d);
  const all = publics.flatMap((d) => d.products.map((p) => ({ p, d, href: `${productPath(d.creator.username, p)}` })));
  const open = new Set([...upcoming.map((b) => b.product.id), ...prepared.map((o) => o.productId)]);

  // Sesiones y lecturas para coger: las cartas de la web, con el diseño de cada web.
  const sessionOffers = all.filter(({ p }) => p.type === "SESSION" && !p.groupSession);
  const readingOffers = all.filter(({ p }) => p.type === "DIGITAL" && p.kindLabel === "Lectura" && !open.has(p.id));
  const oracleCards = (items: typeof all) => {
    const byCreator = new Map<string, typeof all>();
    for (const x of items) byCreator.set(x.d.creator.id, [...(byCreator.get(x.d.creator.id) ?? []), x]);
    return [...byCreator.values()].map((group) => {
      const d = group[0].d;
      const theme = resolveTheme(d.config.template, d.config.theme, d.allowCustom);
      return (
        <div key={d.creator.id} className="cp !min-h-0 overflow-hidden rounded-[2rem] border border-gold/25 p-4 sm:p-6" style={themeStyle(theme)} {...themeAttrs(theme)}>
          <div className="mx-auto grid max-w-[16rem] gap-5 sm:max-w-none sm:grid-cols-2 md:grid-cols-3">
            {group.map(({ p }) => (
              <OracleCard key={p.id} p={p as PublicProduct} username={d.creator.username} trackCreatorId={null} />
            ))}
          </div>
        </div>
      );
    });
  };

  return (
    // data-course-night: la página se ve de noche, como los cursos (app/globals.css, «Los cursos, de noche»).
    // flex-col: las partes (data-area-section) van en el orden que elija la creadora (Mi página › Área de alumna).
    <div className="flex flex-col gap-14" data-course-night>
      <h1 className="sr-only">{personal ? t("Lecturas y sesiones") : t("Mis sesiones")}</h1>

      <div data-area-section="sessions:sessions">
      <Block
        id="sesiones"
        icon={<CalendarDays className="h-5 w-5" />}
        title={<AreaText k="sessions.title" />}
        hint={<AreaText k="sessions.hint" />}
        tone="session"
        count={sessionCount}
        empty={t("Aún no tienes sesiones.")}
        extraCount={sessionOffers.length}
        extraLabel={sessionCount > 0 ? "Reservar otra" : "Elegir una"}
        extra={oracleCards(sessionOffers)}
      >
        {liveSessions.filter(liveSoon).map((p) => (
          <MemberLiveRow key={p.id} p={p} />
        ))}
        {sessions.next.map((b) => (
          <BookingRow key={b.id} b={b} tone="session" />
        ))}
        {(sessions.done.length > 0 || liveSessions.some((p) => !liveSoon(p))) && (
          <Past>
            {liveSessions.filter((p) => !liveSoon(p)).reverse().map((p) => <MemberLiveRow key={p.id} p={p} />)}
            {sessions.done.map((b) => <BookingRow key={b.id} b={b} tone="session" />)}
          </Past>
        )}
      </Block>
      </div>

      <div data-area-section="sessions:readings">
      <Block
        id="lecturas"
        icon={<ScrollText className="h-5 w-5" />}
        title={<AreaText k="readings.title" />}
        hint={<AreaText k="readings.hint" />}
        tone="reading"
        count={readingCount}
        empty={t("Aún no tienes lecturas.")}
        extraCount={readingOffers.length}
        extraLabel={readingCount > 0 ? "Pedir otra" : "Elegir una"}
        extra={oracleCards(readingOffers)}
      >
        {prepared.map((o) => {
          // Las que se descargan al momento ya están; las que se preparan, llegan por email.
          const delivered = o.product.deliveryMode !== "PERSONAL";
          return (
            <Link key={o.id} href={`/area/orders/${o.id}`} className="card group flex items-center gap-4 border-l-4 border-l-gold p-4 transition hover:shadow-lift" data-kind="reading" data-area-piece="session-row">
              <Badge tone="reading">
                <ScrollText className="h-5 w-5" />
              </Badge>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold"><Tr s={o.productTitle} /></p>
                <p className="text-sm text-muted">{delivered ? t("Lista: ya puedes verla") : t("Te llega por email")}</p>
                <MethodTag product={o.product} />
              </div>
              <span className={`chip shrink-0 ${delivered ? "!bg-gold/20" : ""}`}>{delivered ? t("Lista") : t("Por email")}</span>
            </Link>
          );
        })}
      </Block>
      </div>
    </div>
  );
}

const TONE = {
  reading: { badge: "bg-gold/15 text-gold ring-1 ring-gold/35", border: "border-l-gold" },
  session: { badge: "bg-[#8f7cc8]/20 text-[#cdbff5] ring-1 ring-[#8f7cc8]/45", border: "border-l-[#a08fe0]" },
} as const;

function Block({
  id,
  icon,
  title,
  hint,
  tone,
  count,
  empty,
  extra,
  extraCount = 0,
  extraLabel,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: ReactNode;
  hint: ReactNode;
  tone: keyof typeof TONE;
  count: number;
  empty: string;
  /** Lo que puede coger además, plegado bajo un «+»: en cartas como las de la web. */
  extra?: ReactNode;
  extraCount?: number;
  extraLabel: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} data-block={id}>
      <div className="mb-5 flex items-center gap-3.5">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${TONE[tone].badge}`} data-area-piece="block-head">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-t`} className="display flex items-baseline gap-2.5 text-[1.9rem] leading-tight">
            {title}
            {count > 0 && <span className="rounded-full border border-gold/40 px-2 py-0.5 font-sans text-[0.68rem] font-semibold tabular-nums text-gold">{count}</span>}
          </h2>
          <p className="text-sm text-muted">{hint}</p>
        </div>
      </div>
      {count > 0 ? <div className="space-y-2.5">{children}</div> : <p className="px-1 text-sm italic text-muted"><Tr s={empty} /></p>}
      {extraCount > 0 && (
        <details className="group mt-4" data-offers={id}>
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full border border-gold/30 px-3.5 py-1.5 text-[0.8rem] text-muted transition hover:border-gold/60 hover:text-gold [&::-webkit-details-marker]:hidden">
            <Plus aria-hidden className="h-3.5 w-3.5 transition-transform group-open:rotate-45" />
            <Tr s={extraLabel} />
            <span className="tabular-nums opacity-70">· {extraCount}</span>
          </summary>
          <div className="mt-4 space-y-4">{extra}</div>
        </details>
      )}
    </section>
  );
}

function Past({ children }: { children: ReactNode }) {
  return (
    <div className="pt-2">
      <p className="eyebrow mb-2"><Tr s={"Anteriores"} /></p>
      <div className="space-y-2.5 opacity-75">{children}</div>
    </div>
  );
}

function Badge({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) {
  return <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${TONE[tone].badge}`}>{children}</div>;
}

/**
 * Una sesión en directo, ceremonia o masterclass de una membresía: se abre su publicación (toda la tarjeta) y,
 * si ya está el enlace, se entra al Zoom con su botón, sin abrirla.
 */
function MemberLiveRow({ p }: { p: LivePost }) {
  const st = kindStyle(p.kind);
  return (
    <div className="card relative flex flex-wrap items-center gap-4 border-l-4 p-4 transition hover:shadow-lift" style={{ borderLeftColor: st.color }} data-kind="member-live" data-area-piece="session-row">
      <Link href={`/area/membership/${p.productId}/${p.id}`} className="absolute inset-0 rounded-[inherit]" aria-label={p.title} />
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white" style={{ background: st.color }}>
        <st.Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{p.title}</p>
        {p.eventAt && <p className="text-sm text-muted">{capitalize(formatDate(p.eventAt, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }, p.product.creator.timezone))}</p>}
        <p className="mt-1 flex flex-wrap gap-1.5">
          <span className="chip"><Tr s={st.label} /></span>
          <span className="chip"><Tr s={"De «"} />{p.product.title}»</span>
        </p>
      </div>
      <JoinButton post={p} className="relative z-10 shrink-0" />
    </div>
  );
}

async function BookingRow({ b, tone }: { b: Booking; tone: "reading" | "session" }) {
  const t = await getT();
  return (
    <Link href={`/area/sessions/${b.id}`} className={`card group flex items-center gap-4 border-l-4 p-4 transition hover:shadow-lift ${TONE[tone].border}`} data-kind={tone} data-area-piece="session-row">
      <Badge tone={tone}>{tone === "reading" ? <ScrollText className="h-5 w-5" /> : b.groupSeat ? <Users className="h-5 w-5" /> : <CalendarDays className="h-5 w-5" />}</Badge>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{b.product.title}</p>
        <p className="text-sm text-muted">{when(b)}</p>
        <MethodTag product={b.product} />
      </div>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="chip"><Tr s={BOOKING_STATUS_LABEL[b.status]} /></span>
        {tone === "session" && <span className="chip">{b.groupSeat ? t("Taller") : channelKindLabel(b.product) === "Lectura" ? t("Lectura en directo") : t("Individual")}</span>}
      </span>
      <ArrowRight className="hidden h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 sm:block" />
    </Link>
  );
}
