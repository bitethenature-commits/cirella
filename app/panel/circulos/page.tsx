import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, Check, Gem, Mail, Moon, Newspaper, Plus, Upload, UsersRound } from "lucide-react";
import { LunaIcon } from "@/app/area/icons";
import { Flash } from "@/components/ui/flash";
import { requireCreator } from "@/lib/auth";
import { eventLabel } from "@/lib/portal-rules";
import { tenantDb } from "@/lib/tenant";
import { PageHeader } from "../ui";
import { createProduct } from "../productos/actions";
import { CARD_SELECT, ProductCard } from "../productos/product-cards";
import { moonCircleSky, moonSkyFor } from "@/lib/moon-circle-sky";
import { readMoonChoice } from "@/lib/product-texts";
import { formatPrice } from "@/lib/money";
import { activeAccessWhere } from "@/lib/membership-access";
import { circleNoticeKey } from "@/lib/circle-recordings";
import { prisma } from "@/lib/db";
import { createCirclesMembership } from "./actions";
import { loadTiers } from "../comunidad/data";
import { Cards, Data, Members, Wall } from "../comunidad/studio-parts";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Círculos de la Luna") };
}

/**
 * Las partes de «Círculos de la Luna»: los círculos y, de la membresía de los círculos, lo que en Membresía tienen
 * las demás (sus publicaciones con los comentarios, sus miembros, sus datos y su carta). En Membresía ya no sale.
 */
const TABS = [
  { key: "circulos", label: "Círculos", hint: "Próximos y ya celebrados", icon: Moon },
  { key: "publicaciones", label: "Publicaciones", hint: "Lo de cada círculo y sus comentarios", icon: Newspaper },
  { key: "miembros", label: "Miembros", hint: "Quién está dentro", icon: UsersRound },
  { key: "datos", label: "Datos", hint: "Vistas, me gusta y comentarios", icon: BarChart3 },
  { key: "carta", label: "Carta", hint: "Cómo se ve la membresía", icon: Gem },
] as const;
type Tab = (typeof TABS)[number]["key"];

/**
 * «Círculos de la Luna»: arriba, la membresía de los círculos (la que da todos y guarda lo de cada uno); debajo, los
 * círculos de luna nueva, luna llena y eclipse, con su fecha grande como un calendario. Los próximos primero; los que
 * ya pasaron, debajo y apagados. (Los demás talleres en directo van en el Portal de Noticias.)
 */
export default async function CirclesPage({ searchParams }: { searchParams: Promise<{ limite?: string; tab?: string; ok?: string; error?: string; antes?: string; buscar?: string }> }) {
  const t = await getT();
  const { creator } = await requireCreator();
  const sp = await searchParams;
  const tab: Tab = TABS.find((x) => x.key === sp.tab)?.key ?? "circulos";
  const header = (
    <>
      <PageHeader title={t("Círculos de la Luna")} subtitle={t("Luna nueva, luna llena y eclipses, en directo por Zoom. En tu web salen los 2 más cercanos.")} actions={tab === "circulos" ? newCircleForm("Nuevo círculo", "btn btn-primary btn-sm") : null} />
      <nav className="com-sections mb-6" aria-label={t("Secciones de Círculos de la Luna")}>
        {TABS.map((x) => (
          <Link key={x.key} href={x.key === "circulos" ? "/panel/circulos" : `/panel/circulos?tab=${x.key}`} aria-current={tab === x.key ? "page" : undefined} className="com-section">
            <x.icon className="h-5 w-5" strokeWidth={1.4} />
            <span className="com-section-name"><Tr s={x.label} /></span>
            <span className="com-section-hint"><Tr s={x.hint} /></span>
          </Link>
        ))}
      </nav>
      {sp.limite && <Flash error="Has llegado al límite de productos de tu plan." />}
      <Flash ok={sp.ok} error={sp.error} />
    </>
  );
  if (tab !== "circulos") {
    const owner = { id: creator.id, userId: creator.userId, timezone: creator.timezone };
    const { tiers } = await loadTiers(owner, new Date(), "circulos");
    const tier = tiers[0];
    const q = (o: Record<string, string | undefined>) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries({ tab, buscar: sp.buscar, ...o })) if (v) p.set(k, v);
      return `/panel/circulos?${p.toString()}`;
    };
    return (
      <div className={tab === "carta" ? "max-w-6xl" : "max-w-3xl"}>
        {header}
        {!tier ? (
          <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center">
            <LunaIcon className="mx-auto h-10 w-10 text-gold" />
            <p className="mt-3 text-sm text-muted"><Tr s={"Aquí salen las publicaciones, las miembros, los datos y la carta de la membresía de los círculos. Primero créala."} /></p>
            <form action={createCirclesMembership} className="mt-4 flex justify-center">
              <button className="btn btn-primary btn-sm"><Plus className="h-4 w-4" /> <Tr s={"Crear la membresía de los círculos"} /></button>
            </form>
          </div>
        ) : tab === "publicaciones" ? (
          <Wall
            owner={owner}
            tiers={tiers}
            tierId={tier.id}
            composer={null}
            before={sp.antes && !Number.isNaN(Date.parse(sp.antes)) ? new Date(sp.antes) : null}
            kind={null}
            search={sp.buscar?.trim() || null}
            q={q}
            base="/panel/circulos"
            tab="publicaciones"
            empty="Aún no hay nada: cada círculo que publicas sale aquí solo, con lo que subas de él."
          />
        ) : tab === "miembros" ? (
          <Members owner={owner} tiers={tiers} tierId={tier.id} base="/panel/circulos" />
        ) : tab === "datos" ? (
          <Data owner={owner} ids={[tier.id]} />
        ) : (
          <Cards creator={creator} scope="circulos" />
        )}
      </div>
    );
  }
  const circles = await tenantDb(creator.id).product.findMany({
    where: { type: "SESSION", groupSession: true, moonCircle: true },
    orderBy: [{ eventStartAt: "asc" }, { createdAt: "asc" }],
    select: { ...CARD_SELECT, pageTexts: true },
  });
  // Cada círculo con su luna y su signo (la elegida en su estudio o, si no, la de su fecha).
  const skyOf = (c: (typeof circles)[number]) => {
    const m = readMoonChoice(c.pageTexts);
    return m ? moonSkyFor(m.phase, m.sign, m.phrase, c.eventStartAt) : c.eventStartAt ? moonCircleSky(c.eventStartAt) : null;
  };
  // La membresía de los círculos (lib/circle-post.ts) y cuántas la tienen ahora.
  const membership = await tenantDb(creator.id).product.findFirst({
    where: { type: "MEMBERSHIP", moonCircle: true, status: { not: "ARCHIVED" } },
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true, status: true, priceCents: true, currency: true, billingInterval: true },
  });
  const members = membership
    ? (await tenantDb(creator.id).access.findMany({ where: { productId: membership.id, ...activeAccessWhere(new Date()), NOT: { userId: creator.userId } }, select: { userId: true }, distinct: ["userId"] })).length
    : 0;
  // Lo de cada círculo: cuántas se han apuntado, lo que se ha subido (vídeo, audio, PDF) y si ya se avisó.
  const ids = circles.map((c) => c.id);
  const [seatRows, fileRows, noticeRows] = ids.length
    ? await Promise.all([
        prisma.booking.groupBy({ by: ["productId"], where: { productId: { in: ids }, status: { in: ["CONFIRMED", "COMPLETED", "PENDING_SCHEDULE"] } }, _count: true }),
        prisma.productFile.findMany({ where: { productId: { in: ids }, postId: null, storageKey: { not: null } }, select: { productId: true, kind: true } }),
        prisma.emailMessage.findMany({ where: { creatorId: creator.id, dedupeKey: { startsWith: "circlerec:" } }, select: { dedupeKey: true } }),
      ])
    : [[], [], []];
  const seats = new Map(seatRows.map((r) => [r.productId, r._count]));
  const kindsOf = (id: string) => (["VIDEO", "AUDIO", "PDF"] as const).filter((k) => fileRows.some((f) => f.productId === id && f.kind === k));
  const noticed = (id: string) => noticeRows.some((n) => n.dedupeKey?.startsWith(circleNoticeKey(id)));
  const KIND_WORD = { VIDEO: "vídeo", AUDIO: "audio", PDF: "PDF" } as const;
  const seatLine = (c: (typeof circles)[number]) => {
    const n = seats.get(c.id) ?? 0;
    const who = n === 1 ? "1 apuntada" : `${n} apuntadas`;
    return c.capacity ? `${who} de ${c.capacity} plazas` : who;
  };
  // Un círculo ya celebrado: lo que falta subir, si ya se avisó y el botón para hacerlo.
  const saved = (c: (typeof circles)[number]) => {
    const kinds = kindsOf(c.id);
    const done = noticed(c.id);
    return (
      <div className="mt-3 space-y-1.5 rounded-xl border border-line p-3 text-xs" data-circle-saved>
        {kinds.length ? (
          <p className="flex items-center gap-1.5 text-[#3f7a52]">
            <Check className="h-3.5 w-3.5 shrink-0" /> <Tr s={"Subido:"} /> {kinds.map((k) => KIND_WORD[k]).join(" · ")}
          </p>
        ) : (
          <p className="font-semibold text-[#b4542f]"><Tr s={"Falta subir lo del círculo"} /></p>
        )}
        {kinds.length > 0 &&
          (done ? (
            <p className="flex items-center gap-1.5 text-[#3f7a52]">
              <Check className="h-3.5 w-3.5 shrink-0" /> <Tr s={"Aviso enviado"} />
            </p>
          ) : (
            <p className="text-muted"><Tr s={"Sin avisar todavía"} /></p>
          ))}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <Link href={`/panel/productos/${c.id}#grabacion`} className="btn btn-outline btn-sm">
            <Upload className="h-3.5 w-3.5" /> {kinds.length ? <Tr s={"Cambiar lo subido"} /> : <Tr s={"Subir lo del círculo"} />}
          </Link>
          {kinds.length > 0 && !done && (
            <Link href={`/panel/productos/${c.id}#avisar`} className="btn btn-outline btn-sm">
              <Mail className="h-3.5 w-3.5" /> <Tr s={"Avisar"} />
            </Link>
          )}
        </div>
      </div>
    );
  };
  const now = Date.now();
  const upcoming = circles.filter((c) => !c.eventStartAt || c.eventStartAt.getTime() >= now);
  const past = circles.filter((c) => c.eventStartAt && c.eventStartAt.getTime() < now).reverse();
  const newCircle = newCircleForm;
  const list = (items: typeof circles) => (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((c, i) => (
        <ProductCard
          key={c.id}
          p={c}
          username={creator.username}
          timeZone={creator.timezone}
          showDate
          sky={skyOf(c)}
          first={i === 0}
          last={i === items.length - 1}
          meta={c.eventStartAt ? `${eventLabel(c.eventStartAt, creator.timezone)} · ${seatLine(c)}` : "Sin fecha todavía"}
          extra={c.eventStartAt && c.eventStartAt.getTime() < now ? saved(c) : null}
          deleteNote={t("También se borra lo guardado de este círculo (el vídeo, el audio, el PDF y su publicación con los comentarios) y las de la membresía de los círculos lo pierden.")}
        />
      ))}
    </ul>
  );

  return (
    <div>
      {header}
      {/* La membresía de los círculos: da todos los círculos y guarda lo de cada uno (sale en «Mis membresías»). */}
      <section className="card mb-8 flex flex-wrap items-center gap-4 p-5" aria-labelledby="membresia-circulos-t">
        <LunaIcon className="h-9 w-9 shrink-0 text-gold" />
        <div className="min-w-[14rem] flex-1">
          <p id="membresia-circulos-t" className="font-semibold">
            {membership ? membership.title : <Tr s={"Membresía de los círculos"} />}
            {membership && membership.status !== "PUBLISHED" && <span className="chip ml-2 align-middle"><Tr s={"Borrador"} /></span>}
          </p>
          <p className="mt-1 text-sm text-muted">
            {membership ? (
              <>
                {formatPrice(membership.priceCents, membership.currency, membership.billingInterval)}
                {" · "}
                {members === 1 ? <Tr s={"1 miembro"} /> : <Tr s={"{n} miembros"} vars={{ n: members }} />}
                {" · "}
                <Tr s={"Da todos los círculos y guarda lo que subes de cada uno. También se puede ir a uno suelto."} />
              </>
            ) : (
              <Tr s={"Una membresía aparte que da todos los círculos y guarda lo que subes de cada uno (vídeo, audio, PDF o texto). Sale en «Mis membresías» junto a las otras."} />
            )}
          </p>
        </div>
        {membership ? (
          <Link href={`/panel/productos/${membership.id}`} className="btn btn-outline btn-sm">
            <Tr s={"Abrir la membresía"} /> <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <form action={createCirclesMembership}>
            <button className="btn btn-primary btn-sm"><Plus className="h-4 w-4" /> <Tr s={"Crear la membresía de los círculos"} /></button>
          </form>
        )}
      </section>
      {circles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-4 py-12 text-center">
          <LunaIcon className="mx-auto h-10 w-10 text-gold" />
          <p className="mt-3 font-serif text-[1.4rem]"><Tr s={"Todavía no hay círculos"} /></p>
          <p className="mt-1 text-sm text-muted"><Tr s={"Crea el de la próxima luna nueva, luna llena o eclipse."} /></p>
          <div className="mt-4 flex justify-center">{newCircle("Nuevo círculo", "btn btn-primary btn-sm")}</div>
        </div>
      ) : (
        <div className="space-y-10">
          {upcoming.length > 0 && (
            <section aria-labelledby="proximos-t">
              <h2 id="proximos-t" className="mb-4 font-serif text-[1.5rem]"><Tr s={"Próximos"} /></h2>
              {list(upcoming)}
            </section>
          )}
          {past.length > 0 && (
            <section aria-labelledby="pasados-t">
              <h2 id="pasados-t" className="mb-4 font-serif text-[1.5rem] text-muted"><Tr s={"Ya celebrados"} /></h2>
              {list(past)}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** «Nuevo círculo»: crea uno en borrador con lo común del último que se guardó (lib/circle-template.ts). */
function newCircleForm(label: string, cls: string) {
  return (
    <form action={createProduct}>
      <input type="hidden" name="type" value="SESSION" />
      <input type="hidden" name="group" value="1" />
      <input type="hidden" name="moon" value="1" />
      <button className={cls}>
        <Plus className="h-4 w-4" /> <Tr s={label} />
      </button>
    </form>
  );
}
