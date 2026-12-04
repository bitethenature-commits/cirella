import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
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
import { createCirclesMembership } from "./actions";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Círculos de la Luna") };
}

/**
 * «Círculos de la Luna»: arriba, la membresía de los círculos (la que da todos y guarda lo de cada uno); debajo, los
 * círculos de luna nueva, luna llena y eclipse, con su fecha grande como un calendario. Los próximos primero; los que
 * ya pasaron, debajo y apagados. (Los demás talleres en directo van en el Portal de Noticias.)
 */
export default async function CirclesPage({ searchParams }: { searchParams: Promise<{ limite?: string }> }) {
  const t = await getT();
  const { creator } = await requireCreator();
  const sp = await searchParams;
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
  const now = Date.now();
  const upcoming = circles.filter((c) => !c.eventStartAt || c.eventStartAt.getTime() >= now);
  const past = circles.filter((c) => c.eventStartAt && c.eventStartAt.getTime() < now).reverse();
  const newCircle = (label: string, cls: string) => (
    <form action={createProduct}>
      <input type="hidden" name="type" value="SESSION" />
      <input type="hidden" name="group" value="1" />
      <input type="hidden" name="moon" value="1" />
      <button className={cls}>
        <Plus className="h-4 w-4" /> <Tr s={label} />
      </button>
    </form>
  );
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
          meta={c.eventStartAt ? `${eventLabel(c.eventStartAt, creator.timezone)}${c.capacity ? ` · ${c.capacity} plazas` : ""}` : "Sin fecha todavía"}
        />
      ))}
    </ul>
  );

  return (
    <div>
      <PageHeader title={t("Círculos de la Luna")} subtitle={t("Luna nueva, luna llena y eclipses, en directo por Zoom. En tu web salen los 2 más cercanos.")} actions={newCircle("Nuevo círculo", "btn btn-primary btn-sm")} />
      {sp.limite && <Flash error="Has llegado al límite de productos de tu plan." />}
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
