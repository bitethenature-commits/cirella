import type { Metadata } from "next";
import Link from "next/link";
import { Check, ExternalLink, Mail, MessageCircle, Paintbrush, Plus, Upload } from "lucide-react";
import { LunaIcon } from "@/app/area/icons";
import { Flash } from "@/components/ui/flash";
import { requireCreator } from "@/lib/auth";
import { eventLabel } from "@/lib/portal-rules";
import { productPath } from "@/lib/public-paths";
import { tenantDb } from "@/lib/tenant";
import { PageHeader } from "../ui";
import { createProduct } from "../productos/actions";
import { CARD_SELECT, ProductCard } from "../productos/product-cards";
import { moonCircleSky, moonSkyFor } from "@/lib/moon-circle-sky";
import { readMoonChoice } from "@/lib/product-texts";
import { circleNoticeKey } from "@/lib/circle-recordings";
import { prisma } from "@/lib/db";
import { countActiveMembers } from "@/lib/membership-access";
import { formatPrice } from "@/lib/money";
import { createCirclesMembership, publishCirclesMembership } from "./actions";
import { loadTiers } from "../comunidad/data";
import { Members } from "../comunidad/studio-parts";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Círculos de la Luna") };
}

/**
 * «Círculos de la Luna», todo en una pantalla: arriba, la suscripción (da todos los círculos y guarda lo de cada uno;
 * su nombre, precio, textos y diseño se cambian en el Canva, en «Hacerte miembro»); debajo, los círculos de luna nueva, luna llena y eclipse con su fecha grande como un
 * calendario (los próximos primero, los ya celebrados debajo y apagados); al final, quién tiene la suscripción.
 * Los comentarios de cada círculo se moderan en su ficha. (Los demás talleres en directo van en el Portal de Noticias.)
 */
export default async function CirclesPage({ searchParams }: { searchParams: Promise<{ limite?: string; ok?: string; error?: string }> }) {
  const t = await getT();
  const { creator } = await requireCreator();
  const sp = await searchParams;
  const db = tenantDb(creator.id);
  const owner = { id: creator.id, userId: creator.userId, timezone: creator.timezone };

  const circles = await db.product.findMany({
    where: { type: "SESSION", groupSession: true, moonCircle: true },
    orderBy: [{ eventStartAt: "asc" }, { createdAt: "asc" }],
    select: { ...CARD_SELECT, pageTexts: true },
  });
  // Cada círculo con su luna y su signo (la elegida en su estudio o, si no, la de su fecha).
  const skyOf = (c: (typeof circles)[number]) => {
    const m = readMoonChoice(c.pageTexts);
    return m ? moonSkyFor(m.phase, m.sign, m.phrase, c.eventStartAt) : c.eventStartAt ? moonCircleSky(c.eventStartAt) : null;
  };
  // La suscripción de los círculos (lib/circle-post.ts).
  const membership = await db.product.findFirst({
    where: { type: "MEMBERSHIP", moonCircle: true, status: { not: "ARCHIVED" } },
    orderBy: { createdAt: "asc" },
    select: { id: true, slug: true, type: true, title: true, status: true, priceCents: true, currency: true, billingInterval: true },
  });
  const { tiers } = membership ? await loadTiers(owner, new Date(), "circulos") : { tiers: [] };
  const tier = tiers.find((x) => x.id === membership?.id) ?? tiers[0];
  // Quién la tiene ahora (de pago, gratis o dada a mano), sin la dueña.
  const members = membership ? await countActiveMembers(creator.id, membership.id) : 0;

  // Lo de cada círculo: cuántas se han apuntado, lo que se ha subido (vídeo, audio, PDF), si ya se avisó y sus comentarios.
  const ids = circles.map((c) => c.id);
  const [seatRows, fileRows, noticeRows, postRows] = ids.length
    ? await Promise.all([
        prisma.booking.groupBy({ by: ["productId"], where: { productId: { in: ids }, status: { in: ["CONFIRMED", "COMPLETED", "PENDING_SCHEDULE"] } }, _count: true }),
        prisma.productFile.findMany({ where: { productId: { in: ids }, postId: null, storageKey: { not: null } }, select: { productId: true, kind: true } }),
        prisma.emailMessage.findMany({ where: { creatorId: creator.id, dedupeKey: { startsWith: "circlerec:" } }, select: { dedupeKey: true } }),
        prisma.membershipPost.findMany({ where: { creatorId: creator.id, circleProductId: { in: ids } }, select: { circleProductId: true, _count: { select: { comments: { where: { status: "VISIBLE" } } } } } }),
      ])
    : [[], [], [], []];
  const seats = new Map(seatRows.map((r) => [r.productId, r._count]));
  const commentsOf = new Map(postRows.map((p) => [p.circleProductId, p._count.comments]));
  const kindsOf = (id: string) => (["VIDEO", "AUDIO", "PDF"] as const).filter((k) => fileRows.some((f) => f.productId === id && f.kind === k));
  const noticed = (id: string) => noticeRows.some((n) => n.dedupeKey?.startsWith(circleNoticeKey(id)));
  const KIND_WORD = { VIDEO: "vídeo", AUDIO: "audio", PDF: "PDF" } as const;
  const seatLine = (c: (typeof circles)[number]) => {
    const n = seats.get(c.id) ?? 0;
    const who = n === 1 ? "1 apuntada" : `${n} apuntadas`;
    return c.capacity ? `${who} de ${c.capacity} plazas` : who;
  };
  // Un círculo ya celebrado: lo que falta subir, si ya se avisó, sus comentarios y los botones para hacerlo.
  const saved = (c: (typeof circles)[number]) => {
    const kinds = kindsOf(c.id);
    const done = noticed(c.id);
    const comments = commentsOf.get(c.id) ?? 0;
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
          {comments > 0 && (
            <Link href={`/panel/productos/${c.id}#comentarios`} className="btn btn-outline btn-sm">
              <MessageCircle className="h-3.5 w-3.5" /> {comments === 1 ? <Tr s={"1 comentario"} /> : <Tr s={"{n} comentarios"} vars={{ n: comments }} />}
            </Link>
          )}
        </div>
      </div>
    );
  };
  const now = Date.now();
  const upcoming = circles.filter((c) => !c.eventStartAt || c.eventStartAt.getTime() >= now);
  const past = circles.filter((c) => c.eventStartAt && c.eventStartAt.getTime() < now).reverse();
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
          deleteNote={t("También se borra lo guardado de este círculo (el vídeo, el audio, el PDF y su publicación con los comentarios) y las de la suscripción de los círculos lo pierden.")}
        />
      ))}
    </ul>
  );

  return (
    <div>
      <PageHeader title={t("Círculos de la Luna")} subtitle={t("Luna nueva, luna llena y eclipses, en directo por Zoom. En tu web salen los 2 más cercanos.")} actions={newCircleForm("Nuevo círculo", "btn btn-primary btn-sm")} />
      {sp.limite && <Flash error="Has llegado al límite de productos de tu plan." />}
      <Flash ok={sp.ok} error={sp.error} />

      {/* 1 · La suscripción: da todos los círculos y guarda lo de cada uno. Su nombre, precio, textos y diseño se cambian en el Canva. */}
      <section className="card mb-10 flex flex-wrap items-center gap-4 p-5 sm:p-6" aria-labelledby="suscripcion-t" data-circles-subscription>
        <LunaIcon className="h-9 w-9 shrink-0 text-gold" />
        <div className="min-w-[14rem] flex-1">
          <h2 id="suscripcion-t" className="font-serif text-[1.5rem] leading-tight">
            {membership ? membership.title : <Tr s={"La suscripción"} />}
            {membership && membership.status !== "PUBLISHED" && <span className="chip ml-2 align-middle"><Tr s={"Borrador"} /></span>}
          </h2>
          {membership && (
            <p className="mt-1 text-sm">
              {formatPrice(membership.priceCents, membership.currency, membership.billingInterval)}
              {" · "}
              <a href="#miembros" className="font-semibold underline-offset-2 hover:underline">
                {members === 1 ? <Tr s={"1 persona la tiene"} /> : <Tr s={"{n} personas la tienen"} vars={{ n: members }} />}
              </a>
            </p>
          )}
          <p className="mt-1 text-sm text-muted">
            <Tr s={"Se paga cada mes. Da todos los círculos en directo y lo guardado de cada uno (también de los de antes). Quien no la tiene puede pagar un círculo suelto."} />{" "}
            {membership?.status === "PUBLISHED" ? (
              <Tr s={"Su nombre, su precio, sus textos y su diseño se cambian en el Canva, en «Hacerte miembro»."} />
            ) : membership ? (
              <Tr s={"En borrador no sale en tu web ni en el Canva. Publícala y luego cambia sus textos en el Canva."} />
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {membership?.status === "PUBLISHED" ? (
            <>
              <Link href="/panel/canva?pagina=comunidad" className="btn btn-primary btn-sm">
                <Paintbrush className="h-4 w-4" /> <Tr s={"Editar en el Canva"} />
              </Link>
              <Link href={productPath(creator.username, membership)} target="_blank" className="btn btn-outline btn-sm">
                <ExternalLink className="h-4 w-4" /> <Tr s={"Ver en la web"} />
              </Link>
            </>
          ) : membership ? (
            <form action={publishCirclesMembership}>
              <button className="btn btn-primary btn-sm"><Tr s={"Publicarla"} /></button>
            </form>
          ) : (
            <form action={createCirclesMembership}>
              <button className="btn btn-primary btn-sm"><Plus className="h-4 w-4" /> <Tr s={"Crear la suscripción"} /></button>
            </form>
          )}
        </div>
      </section>

      {/* 2 · Los círculos: los próximos y los ya celebrados. */}
      {circles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-4 py-12 text-center">
          <LunaIcon className="mx-auto h-10 w-10 text-gold" />
          <p className="mt-3 font-serif text-[1.4rem]"><Tr s={"Todavía no hay círculos"} /></p>
          <p className="mt-1 text-sm text-muted"><Tr s={"Crea el de la próxima luna nueva, luna llena o eclipse."} /></p>
          <div className="mt-4 flex justify-center">{newCircleForm("Nuevo círculo", "btn btn-primary btn-sm")}</div>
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

      {/* 3 · Quién tiene la suscripción: renovar a quien ha pagado o bloquear. */}
      {membership && tier && (
        <section id="miembros" className="mt-12 max-w-3xl scroll-mt-24" aria-labelledby="miembros-t">
          <h2 id="miembros-t" className="mb-4 font-serif text-[1.5rem]"><Tr s={"Quién tiene la suscripción"} /></h2>
          <Members owner={owner} tiers={tiers} tierId={tier.id} base="/panel/circulos" />
        </section>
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
