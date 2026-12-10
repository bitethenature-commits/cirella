import Link from "next/link";
import { ExternalLink, LayoutGrid, Moon, Pencil, Pin, PinOff, Search, Trash2, Undo2, UserPlus } from "lucide-react";
import { toPublicProduct } from "@/lib/product-view";
import { tenantDb } from "@/lib/tenant";
import { orderTiers } from "@/lib/tiers";
import { tierFeatureItems } from "@/lib/tier-features";
import { readTierCard, readTierEmblem, TIER_CTA_DEFAULT } from "@/lib/tier-card";
import { readTierLook } from "@/lib/tier-look";
import { kindStyle } from "@/app/area/membership/kind-style";
import { PostCardBody, PostCover } from "@/app/area/membership/post-card";
import { ConfirmForm } from "@/components/ui/confirm-form";
import type { requireCreator } from "@/lib/auth";
import { Badge, Stat } from "../ui";
import { deleteStudioPost, togglePin, undoMember } from "./actions";
import { MemberAction } from "./member-buttons";
import { CommentModeration } from "./comment-moderation";
import { TierCards, type EditableTier } from "./tier-cards";
import { CartasWeb } from "./cartas-web";
import { DesignFonts } from "@/components/design-backdrop";
import { getPublicCreator } from "@/lib/public";
import { isPersonalMode } from "@/lib/site-mode";
import { COMMUNITY_SLUG, readSitePageContent, sitePagePath } from "@/lib/site-pages";
import { newBlock, type TiersBlock } from "@/lib/page-blocks";
import { designFor } from "@/lib/page-config";
import { resolveTheme, themeAttrs, themeStyle } from "@/lib/templates";
import { webTiers } from "@/lib/web-tiers.server";
import { loadMembers, loadWall, wallKinds, type MemberRow, type loadTiers } from "./data";
import { isUpcomingCircle } from "@/lib/community-rules";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

/**
 * Las partes del estudio de una membresía que comparten «Membresía» (las demás membresías) y «Círculos de la Luna»
 * (la membresía de los círculos): el Muro, los Miembros y las Cartas. `base` es la página en la que
 * están (a la que vuelven los enlaces y los formularios).
 */
export type StudioBase = "/panel/comunidad" | "/panel/circulos";
export type Owner = { id: string; userId: string; timezone: string };
export type Tiers = Awaited<ReturnType<typeof loadTiers>>["tiers"];
type Q = (o: Record<string, string | undefined>) => string;

/** Cuenta atrás de una membresía que se paga por email: verde, ámbar los últimos 5 días, roja vencida. */
function Countdown({ r }: { r: MemberRow }) {
  if (r.blocked) return <span className="rounded-full bg-[#f3dcd8] px-2.5 py-1 text-xs font-semibold text-[#8a3b31]"><Tr s={"Bloqueada"} /></span>;
  if (r.daysLeft === null) return null;
  const d = r.daysLeft;
  const text = d < 0 ? `Vencida hace ${-d} ${-d === 1 ? "día" : "días"}` : d === 0 ? "Vence hoy" : `Quedan ${d} ${d === 1 ? "día" : "días"}`;
  const tone = d < 0 ? "bg-[#f3dcd8] text-[#8a3b31]" : d <= 5 ? "bg-[#f7e7c4] text-[#6b4a0c]" : "bg-[#dcefe2] text-[#2f5f43]";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${tone}`} data-countdown={d}><Tr s={text} /></span>;
}

// ── Cartas: los niveles tal como se ven en /membership ──

type CreatorRow = Awaited<ReturnType<typeof requireCreator>>["creator"];

/** `scope`: «web», las membresías de Membresía; «circulos», la de los círculos (en Círculos de la Luna). */
export async function Cards({ creator, scope }: { creator: CreatorRow; scope: "web" | "circulos" }) {
  const db = tenantDb(creator.id);
  const circles = scope === "circulos";
  const personal = isPersonalMode();
  const [products, edges, pub, page] = await Promise.all([
    db.product.findMany({ where: { status: { not: "ARCHIVED" }, type: "MEMBERSHIP" }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { _count: { select: { orders: { where: { status: "PAID" } }, subscriptions: true } } } }),
    db.productInclusion.findMany({ select: { productId: true, includedProductId: true } }),
    getPublicCreator(creator.username, true),
    db.sitePage.findFirst({ where: { slug: COMMUNITY_SLUG }, select: { title: true, draft: true } }),
  ]);
  const ctx = { lessons: 0, timeZone: creator.timezone, now: new Date() };
  const memberships = products.filter((p) => (circles ? p.moonCircle : !p.moonCircle));
  const ordered = orderTiers(memberships.map((p) => toPublicProduct(p, ctx)), edges);
  const ladder = ordered.some((o) => o.includesPrevious);
  const money = (cents: number) => (cents % 100 ? (cents / 100).toFixed(2).replace(".", ",") : String(cents / 100));
  // «En el área de alumno»: su portal con la frase de allí (lo demás de la carta se guarda tal cual).
  const tiers: EditableTier[] = ordered.map(({ tier: t }) => {
    const raw = memberships.find((m) => m.id === t.id)!;
    const own = readTierCard(raw.pageTexts);
    const intro = own ? own.intro : ((raw.description ?? "").split("\n").map((l) => l.trim()).find((l) => l && !/^[•\-*✦]\s/.test(l) && !/^incluye:?$/i.test(l)) ?? t.summary ?? "");
    return {
      id: t.id,
      title: t.title,
      emoji: t.emoji ?? "",
      imageUrl: t.imageUrl,
      price: money(raw.priceCents),
      intro,
      area: own ? own.area : (raw.summary ?? ""),
      features: own ? own.features : tierFeatureItems(raw.description ?? null, raw.summary),
      cta: own?.cta || TIER_CTA_DEFAULT,
      showLevel: !raw.moonCircle && ladder,
      sales: Math.max(raw._count.orders, raw._count.subscriptions),
      emblem: readTierEmblem(raw.pageTexts),
      look: readTierLook(raw.pageTexts),
    };
  });
  // «En la web»: las tarjetas de la página Hacerte miembro (las publicadas), con el diseño de esa página y su sección de
  // niveles (el fondo de ensueño y la etiqueta del más completo), con el mismo editor que Mi página.
  let web: React.ReactNode = <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted"><Tr s={"Tu web aún no está lista para enseñar las tarjetas."} /></p>;
  if (pub) {
    const all = await webTiers(creator.id, creator.username, pub.products, { href: personal ? "/" : `/${creator.username}`, texts: pub.config.texts });
    const data = { ...all, tiers: all.tiers.filter((t) => (circles ? t.moonCircle : !t.moonCircle)) };
    const section = page ? readSitePageContent(page.draft, page.title).blocks.find((x): x is TiersBlock => x.kind === "tiers") : undefined;
    const block = section ?? (newBlock("tiers", "cartas") as TiersBlock);
    const theme = resolveTheme(null, designFor(pub.config, COMMUNITY_SLUG), pub.allowCustom);
    web = data.tiers.length ? (
      <div className="cp !min-h-0 overflow-hidden rounded-[2rem] px-3 py-8 sm:px-6" style={themeStyle(theme)} {...themeAttrs(theme)}>
        <DesignFonts theme={theme} />
        <CartasWeb b={block} initial={data} canAdd={!circles} />
      </div>
    ) : (
      <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted"><Tr s={circles ? "La membresía de los círculos aún no está publicada: cuando lo esté, aquí verás su tarjeta como en la web." : "Aún no tienes membresías publicadas: cuando lo estén, aquí verás sus tarjetas como en la web."} /></p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted"><Tr s={circles ? "La carta de la membresía de los círculos en" : "Las cartas de tus membresías en"} />{" "}<Link href={sitePagePath(creator.username, COMMUNITY_SLUG, personal)} className="font-semibold underline underline-offset-4"><Tr s={"tu página de Membresía"} /></Link><Tr s={". Y los mismos portales que ven tus alumnas en su área. Lo que cambies aquí es lo que se ve."} /></p>
      <TierCards tiers={tiers} web={web} />
    </div>
  );
}

// ── Muro ──

export async function Wall({ owner, tiers, tierId, composer, before, kind, search, q, base, tab, empty }: { owner: Owner; tiers: Tiers; tierId: string | null; composer: React.ReactNode; before: Date | null; kind: string | null; search: string | null; q: Q; base: StudioBase; tab: string; empty?: string }) {
  const t = await getT();
  const tier = tierId ? tiers.find((t) => t.id === tierId) : null;
  const ids = tier ? [tier.id, ...tier.includes] : tiers.map((t) => t.id);
  const [wall, kinds] = await Promise.all([loadWall(owner, tiers, tierId, before, { kind, search }), wallKinds(owner, ids)]);
  return (
    <div className="space-y-4">
      {/* El tipo de publicación de esta membresía y, debajo, el buscador. */}
      {kinds.length > 1 && (
        <nav className="com-kinds" aria-label="Tipo de publicación">
          <Link href={q({ tipo: undefined, antes: undefined, ok: undefined, t: undefined })} aria-current={!kind ? "true" : undefined} className="com-kind">
            <LayoutGrid className="h-4 w-4" />{" "}<Tr s={"Todo"} /></Link>
          {kinds.map((k) => {
            const st = kindStyle(k);
            return (
              <Link key={k} href={q({ tipo: k, antes: undefined, ok: undefined, t: undefined })} aria-current={kind === k ? "true" : undefined} className="com-kind" style={{ "--k-light": st.light } as React.CSSProperties}>
                <st.Icon className="h-4 w-4" /> <Tr s={st.plural} />
              </Link>
            );
          })}
        </nav>
      )}
      <form action={base} className="com-search" role="search">
        <input type="hidden" name="tab" value={tab} />
        {tierId && <input type="hidden" name="nivel" value={tierId} />}
        {kind && <input type="hidden" name="tipo" value={kind} />}
        <Search className="h-4 w-4 shrink-0 text-gold" aria-hidden />
        <input name="buscar" defaultValue={search ?? ""} placeholder={t("Buscar en las publicaciones…")} aria-label={t("Buscar en las publicaciones")} className="min-w-0 flex-1 bg-transparent text-[0.95rem] outline-none placeholder:text-faint" />
        {search && (
          <Link href={q({ buscar: undefined, antes: undefined })} className="text-xs text-muted hover:text-ink"><Tr s={"Quitar"} /></Link>
        )}
      </form>
      {composer}
      {tier && (
        <p className="text-sm text-muted"><Tr s={"Así lo ve alguien de «"} />{tier.title}»{tier.includes.length ? `: lo suyo y lo de ${tier.includes.map((id) => `«${tiers.find((t) => t.id === id)?.title}»`).join(" y ")}` : ""}.
        </p>
      )}
      {wall.posts.length === 0 && <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{search ? `Nada con «${search}».` : before ? <Tr s={"No hay publicaciones anteriores."} /> : <Tr s={empty ?? "Todavía no hay nada publicado aquí. Empieza con una bienvenida."} />}</p>}
      {wall.posts.map((post) => (
        <article key={post.id} className="com-post vip-glass vip-post relative overflow-hidden rounded-[1.6rem] p-4 sm:p-6" data-studio-post={post.id} data-upcoming-circle={isUpcomingCircle(post) || undefined}>
          <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
            <PostCover post={post} />
            <div className="min-w-0 flex-1">
              <PostCardBody post={post} timeZone={owner.timezone} tier={post.product.title} views={wall.views.get(post.id) ?? 0} />
            </div>
          </div>
          <div className="com-post-tools mt-4 flex flex-wrap gap-1 pt-3">
            <Link href={`/area/membership/${post.productId}/${post.id}`} className="btn btn-ghost btn-sm min-h-10"><ExternalLink className="h-4 w-4" />{" "}<Tr s={"Abrir"} /></Link>
            {post.kind === "CIRCULO_LUNAR" ? (
              <Link href={post.circleProductId ? `/panel/productos/${post.circleProductId}` : "/panel/circulos"} className="btn btn-ghost btn-sm min-h-10"><Moon className="h-4 w-4" />{" "}<Tr s={"Editar en Círculos de la luna"} /></Link>
            ) : (
              <Link href={`/panel/comunidad?tab=muro&editar=${post.id}#publicar`} className="btn btn-ghost btn-sm min-h-10"><Pencil className="h-4 w-4" />{" "}<Tr s={"Editar"} /></Link>
            )}
            <form action={togglePin}>
              <input type="hidden" name="postId" value={post.id} />
              <button className="btn btn-ghost btn-sm min-h-10">{post.pinned ? <><PinOff className="h-4 w-4" />{" "}<Tr s={"Quitar de arriba"} /></> : <><Pin className="h-4 w-4" />{" "}<Tr s={"Fijar arriba"} /></>}</button>
            </form>
            {!post.circleProductId && (
              <ConfirmForm action={deleteStudioPost} message="¿Eliminar esta publicación? Se borrarán también sus archivos y comentarios.">
                <input type="hidden" name="postId" value={post.id} />
                <input type="hidden" name="tab" value="muro" />
                <input type="hidden" name="back" value={base} />
                <button className="btn btn-ghost btn-sm min-h-10 hover:text-rose"><Trash2 className="h-4 w-4" />{" "}<Tr s={"Eliminar"} /></button>
              </ConfirmForm>
            )}
          </div>
          <div className="mt-2">
            <CommentModeration postId={post.id} comments={wall.comments.get(post.id) ?? []} fresh={wall.fresh.has(post.id)} />
          </div>
        </article>
      ))}
      {wall.nextBefore && <Link href={q({ antes: wall.nextBefore, ok: undefined, t: undefined })} className="btn btn-outline min-h-11 w-full"><Tr s={"Ver publicaciones anteriores"} /></Link>}
      {before && <Link href={q({ antes: undefined })} className="block text-center text-sm font-semibold text-muted hover:text-ink"><Tr s={"Volver a lo último"} /></Link>}
    </div>
  );
}


// ── Miembros ──

const STATUS: Record<"active" | "canceled" | "expired", { label: string; tone: "success" | "warning" | "neutral" }> = {
  active: { label: "Activa", tone: "success" },
  canceled: { label: "Cancelada", tone: "warning" },
  expired: { label: "Terminada", tone: "neutral" },
};

export async function Members({ owner, tiers, tierId, base }: { owner: Owner; tiers: Tiers; tierId: string | null; base: StudioBase }) {
  const t = await getT();
  const tier = tiers.find((t) => t.id === tierId) ?? tiers[tiers.length - 1];
  const rows = await loadMembers(owner, tier.id);
  const counts = { active: rows.filter((r) => r.status === "active").length, canceled: rows.filter((r) => r.status === "canceled").length, expired: rows.filter((r) => r.status === "expired").length };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Activas" value={counts.active} />
        <Stat label="Canceladas" value={counts.canceled} hint={t("Hasta fin de periodo")} />
        <Stat label="Terminadas" value={counts.expired} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted"><Tr s={"Cuenta atrás de cada una: 5 días antes le llega un email para renovar y el día que vence se bloquea sola. Tick verde = ha pagado (otro periodo); X = bloquear ya. Al tocarlos eliges si le llega un email, y lo último se puede deshacer."} /></p>
        <p className="text-sm text-muted"><Tr s={"En «"} />{tier.title}<Tr s={"» directamente"} />{tier.includedBy.length ? `. Quienes están en ${tier.includedBy.map((id) => `«${tiers.find((t) => t.id === id)?.title}»`).join(" y ")} también leen lo de esta membresía` : ""}.
        </p>
        <Link href={base === "/panel/circulos" ? "/panel/solicitudes/dar?para=circulos" : `/panel/solicitudes/dar?para=membresia&producto=${tier.id}`} className="btn btn-outline btn-sm min-h-10"><UserPlus className="h-4 w-4" />{" "}<Tr s={"Dar acceso a mano"} /></Link>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted"><Tr s={"Nadie en «"} />{tier.title}<Tr s={"» todavía."} /></p>
      ) : (
        <ul className="card divide-y divide-line" aria-label={`Miembros de ${tier.title}`}>
          {rows.map((r) => (
            <li key={r.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-member={r.status}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{r.name}</p>
                <p className="truncate text-xs text-muted">{r.email}</p>
              </div>
              <div className="text-xs text-muted sm:w-40">
                <p><Tr s={"Desde el"} />{" "}<Tr s={r.since} /></p>
                <p><Tr s={r.until} /></p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Countdown r={r} />
                {!r.subscription && (
                  <>
                    <MemberAction kind="renew" accessId={r.accessId} nivel={tier.id} back={base} name={r.name} />
                    {!r.blocked && <MemberAction kind="block" accessId={r.accessId} nivel={tier.id} back={base} name={r.name} />}
                    {r.undo && (
                      <form action={undoMember}>
                        <input type="hidden" name="accessId" value={r.accessId} />
                        <input type="hidden" name="nivel" value={tier.id} />
                        <input type="hidden" name="back" value={base} />
                        <button className="btn btn-ghost btn-sm min-h-10" title={r.undo === "renew" ? "Volver a como estaba antes de renovarla" : "Volver a como estaba antes de bloquearla"}>
                          <Undo2 className="h-4 w-4" />{" "}<Tr s={r.undo === "renew" ? "Deshacer la renovación" : "Deshacer el bloqueo"} />
                        </button>
                      </form>
                    )}
                  </>
                )}
                <Badge tone={STATUS[r.status].tone}><Tr s={STATUS[r.status].label} /></Badge>
                <span className={`text-xs ${r.manual ? "font-semibold text-ink" : "text-muted"}`}><Tr s={r.origin} /></span>
                {r.customerId && <Link href={`/panel/clientes/${r.customerId}`} className="btn btn-ghost btn-sm min-h-10" aria-label={`Ver ficha de ${r.name} en Clientes`}><Tr s={"Ficha"} /></Link>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
