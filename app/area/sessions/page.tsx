import Link from "next/link";
import { CalendarDays, ScrollText } from "lucide-react";
import type { ReactNode } from "react";
import { OracleCard } from "@/components/creator-page/oracle-card";
import type { PublicProduct } from "@/components/creator-page/creator-page-view";
import { isReadingProduct, isSessionProduct } from "@/app/[username]/booking-steps-page";
import { requireBuyerFull } from "@/lib/buyer-access";
import { liveMemberPostsFor } from "@/lib/community";
import { JoinButton, kindStyle } from "../membership/kind-style";
import { getPublicCreator } from "@/lib/public";
import { isPersonalMode, ownerUsername } from "@/lib/site-mode";
import { resolveTheme, themeStyle, themeAttrs } from "@/lib/templates";
import { capitalize, formatDate } from "@/lib/tz";
import { AreaText } from "../design-scope";
import { Tr } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

type LivePost = Awaited<ReturnType<typeof liveMemberPostsFor>>[number];

const SOON = 4 * 3_600_000;

/**
 * «Lecturas y sesiones»: un escaparate. Las lecturas y las sesiones se piden escribiendo a la dueña (el botón
 * «Escríbeme» de cada carta abre un email: lib/contact-only.ts) y todo lo demás (día, pago y enlace de Zoom) se
 * habla por email, fuera de la web. Encima de las sesiones, los directos, ceremonias y masterclass de sus
 * membresías, con su botón para entrar. Los círculos de la luna no están aquí: tienen su membresía.
 */
export default async function MySessions() {
  const t = await getT();
  const user = await requireBuyerFull("/area/sessions");
  // Las sesiones en directo, ceremonias y masterclass de sus membresías (también las que incluye su nivel). Los
  // círculos de la luna no: están en su membresía («Mis membresías»).
  const live = (await liveMemberPostsFor(user.id)).filter((p) => p.kind !== "CIRCULO_LUNAR");
  const liveSoon = (p: LivePost) => !!p.eventAt && p.eventAt.getTime() >= Date.now() - SOON;
  const personal = isPersonalMode();

  // Las cartas de la web de la dueña, con su diseño.
  const owner = ownerUsername();
  const pub = personal && owner ? await getPublicCreator(owner) : null;
  const sessionOffers = pub ? pub.products.filter(isSessionProduct) : [];
  const readingOffers = pub ? pub.products.filter(isReadingProduct) : [];
  const theme = pub ? resolveTheme(pub.config.template, pub.config.theme, pub.allowCustom) : null;
  const cards = (items: PublicProduct[]) =>
    pub && theme && items.length > 0 ? (
      <div className="cp !min-h-0 overflow-hidden rounded-[2rem] border border-gold/25 p-4 sm:p-6" style={themeStyle(theme)} {...themeAttrs(theme)}>
        <div className="mx-auto grid max-w-[16rem] gap-5 sm:max-w-none sm:grid-cols-2 md:grid-cols-3">
          {items.map((p) => (
            <OracleCard key={p.id} p={p} username={pub.creator.username} trackCreatorId={null} />
          ))}
        </div>
      </div>
    ) : null;

  return (
    // data-course-night: la página se ve de noche, como los cursos (app/globals.css, «Los cursos, de noche»).
    // flex-col: las partes (data-area-section) van en el orden que elija la creadora (Mi página › Área de alumna).
    <div className="flex flex-col gap-14" data-course-night>
      <h1 className="sr-only">{t("Lecturas y sesiones")}</h1>

      <div data-area-section="sessions:sessions">
        <Block id="sesiones" icon={<CalendarDays className="h-5 w-5" />} title={<AreaText k="sessions.title" />} hint={<AreaText k="sessions.hint" />} tone="session">
          {live.length > 0 && (
            <div className="mb-5 space-y-2.5">
              {live.filter(liveSoon).map((p) => (
                <MemberLiveRow key={p.id} p={p} />
              ))}
              {live.some((p) => !liveSoon(p)) && (
                <Past>
                  {live.filter((p) => !liveSoon(p)).reverse().map((p) => <MemberLiveRow key={p.id} p={p} />)}
                </Past>
              )}
            </div>
          )}
          {cards(sessionOffers) ?? (live.length === 0 && <p className="px-1 text-sm italic text-muted"><Tr s={"Ahora no hay sesiones."} /></p>)}
        </Block>
      </div>

      <div data-area-section="sessions:readings">
        <Block id="lecturas" icon={<ScrollText className="h-5 w-5" />} title={<AreaText k="readings.title" />} hint={<AreaText k="readings.hint" />} tone="reading">
          {cards(readingOffers) ?? <p className="px-1 text-sm italic text-muted"><Tr s={"Ahora no hay lecturas."} /></p>}
        </Block>
      </div>
    </div>
  );
}

const TONE = {
  reading: { badge: "bg-gold/15 text-gold ring-1 ring-gold/35", border: "border-l-gold" },
  session: { badge: "bg-[#8f7cc8]/20 text-[#e6cf9e] ring-1 ring-[#8f7cc8]/45", border: "border-l-[#a08fe0]" },
} as const;

function Block({ id, icon, title, hint, tone, children }: { id: string; icon: ReactNode; title: ReactNode; hint: ReactNode; tone: keyof typeof TONE; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} data-block={id}>
      <div className="mb-5 flex items-center gap-3.5">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${TONE[tone].badge}`} data-area-piece="block-head">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-t`} className="display text-[1.9rem] leading-tight">{title}</h2>
          <p className="text-sm text-muted">{hint}</p>
        </div>
      </div>
      {children}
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
