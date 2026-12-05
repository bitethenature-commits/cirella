import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BarChart3, CalendarClock, Eye, Gem, LayoutGrid, Newspaper, Pencil, Send, Trash2, UsersRound } from "lucide-react";
import { TierEmblemIcon } from "@/components/creator-page/tier-portal";
import { PostCardBody, PostCover } from "@/app/area/membership/post-card";
import { EmptyState } from "@/components/ui/empty";
import { Flash } from "@/components/ui/flash";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { requireCreator } from "@/lib/auth";
import { datetimeLocalValue } from "@/lib/community-rules";
import { nextMoonDates } from "@/lib/moon-dates";
import { isPersonalMode } from "@/lib/site-mode";
import { tzCity } from "@/lib/timezones";
import { PageHeader } from "../ui";
import { deleteStudioPost, publishNow } from "./actions";
import { createProduct } from "../productos/actions";
import { Composer } from "./composer";
import { Reschedule } from "./reschedule";
import { QueueFolders } from "./queue-folders";
import { emptyComposerPost, loadComposerPost, loadQueue, loadTiers } from "./data";
import { Cards, Data, Members, Wall, type Owner, type Tiers } from "./studio-parts";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Membresía") };
}

const TABS = [
  { key: "publicar", label: "Publicar y programar", hint: "Crear, programar y borradores", icon: CalendarClock },
  { key: "muro", label: "Muro", hint: "Lo publicado, para editarlo", icon: Newspaper },
  { key: "miembros", label: "Miembros", hint: "Quién está dentro", icon: UsersRound },
  { key: "datos", label: "Datos", hint: "Vistas, me gusta y comentarios", icon: BarChart3 },
  { key: "cartas", label: "Cartas", hint: "Cómo ven tus membresías", icon: Gem },
] as const;
type Tab = (typeof TABS)[number]["key"];

type SP = { tab?: string; carpeta?: string; nivel?: string; editar?: string; nueva?: string; ok?: string; error?: string; t?: string; antes?: string; tipo?: string; buscar?: string };

/**
 * Estudio «Membresía» (antes «Comunidad»): el feed tal y como lo ven las miembros con el compositor encima (Muro),
 * programar y borradores, miembros de cada membresía y datos de cada publicación. Cada publicación es de una
 * membresía (si una incluyera a otra, sus miembros también la leerían: lib/tiers.ts).
 */
export default async function CommunityStudio({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { creator } = await requireCreator();
  const owner = { id: creator.id, userId: creator.userId, timezone: creator.timezone };
  const tz = creator.timezone;
  const now = new Date();
  const { tiers, composerTiers, total: totalMembers } = await loadTiers(owner, now);
  // «programadas» era el nombre de antes de «Publicar y programar».
  const tab: Tab = TABS.find((t) => t.key === (sp.tab === "programadas" ? "publicar" : sp.tab))?.key ?? "publicar";
  const tierId = sp.nivel && tiers.some((t) => t.id === sp.nivel) ? sp.nivel : null;
  const q = (o: Partial<SP>) => {
    const p = new URLSearchParams();
    const merged: Partial<SP> = { tab, nivel: tierId ?? undefined, ...o };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/panel/comunidad?${p.toString()}`;
  };

  if (!tiers.length)
    return (
      <div>
        <PageHeader title="Membresía" />
        <EmptyState icon={<UsersRound className="h-5 w-5" />} title="Todavía no tienes comunidad" action={
            <form action={createProduct}>
              <input type="hidden" name="type" value="MEMBERSHIP" />
              <button className="btn btn-primary"><Tr s={"Crear una membresía"} /></button>
            </form>
          }><Tr s={"Crea una membresía y aquí podrás publicar para tus miembros, programar, moderar los comentarios y ver quién está dentro."} /></EmptyState>
      </div>
    );

  const editing = sp.editar ? await loadComposerPost(owner, sp.editar) : null;
  if (sp.editar && !editing) notFound();
  // Los círculos de la luna se hacen y se editan en «Círculos de la luna» (se publican solos en la membresía).
  if (editing?.circleHref) redirect(editing.circleHref);
  const minAt = datetimeLocalValue(now, tz);
  const moonDates = nextMoonDates(now, tz).map((m) => ({ label: m.label, title: m.title, date: m.date, time: m.time }));
  // El compositor: en «Publicar y programar» siempre; en el Muro, solo para editar una publicación.
  const composer = (where: "muro" | "publicar") => (
    <Composer
      key={editing?.post.id ?? `nueva-${where}-${sp.t ?? ""}`}
      post={editing?.post ?? emptyComposerPost(tierId ?? tiers[0].id)}
      notifiedNote={editing?.notifiedNote ?? null}
      tiers={composerTiers}
      timeZone={tz}
      minAt={minAt}
      moonDates={moonDates}
      personal={isPersonalMode()}
      closeHref={`/panel/comunidad?tab=${where}`}
    />
  );

  return (
    <div className={tab === "cartas" ? "max-w-6xl" : "max-w-3xl"}>
      <PageHeader title="Membresía" subtitle={`${totalMembers} ${totalMembers === 1 ? "persona dentro" : "personas dentro"}`} />

      {/* Las cinco partes de Comunidad, bien separadas: cada una con su icono, su nombre y para qué es. */}
      <nav className="com-sections mb-6" aria-label="Secciones de Membresía">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={q({ tab: t.key, antes: undefined, editar: undefined, ok: undefined, t: undefined, tipo: undefined, buscar: undefined })}
            aria-current={tab === t.key ? "page" : undefined}
            className="com-section"
          >
            <t.icon className="h-5 w-5" strokeWidth={1.4} />
            <span className="com-section-name"><Tr s={t.label} /></span>
            <span className="com-section-hint"><Tr s={t.hint} /></span>
          </Link>
        ))}
      </nav>

      {/* Las membresías, cada una en su columna con el icono que tiene en la web. */}
      {tab !== "cartas" && tab !== "publicar" && <div className="com-tiers mb-5" role="group" aria-label="Membresía">
        {tab !== "miembros" && (
          <Link href={q({ nivel: undefined, antes: undefined, ok: undefined, t: undefined, tipo: undefined })} aria-current={!tierId ? "true" : undefined} className="com-tier com-tier-all">
            <LayoutGrid className="h-6 w-6" strokeWidth={1.3} />
            <span className="com-tier-name"><Tr s={"Todas"} /></span>
          </Link>
        )}
        {tiers.map((t, i) => {
          const on = tab === "miembros" ? (tierId ?? tiers[tiers.length - 1].id) === t.id : tierId === t.id;
          return (
            <Link key={t.id} href={q({ nivel: t.id, antes: undefined, ok: undefined, t: undefined, tipo: undefined })} aria-current={on ? "true" : undefined} className="com-tier">
              <span className="relative grid h-9 w-9 place-items-center"><TierEmblemIcon emblem={t.emblem} level={i} speed={on ? 0.45 : 0.2} className="h-9 w-9" /></span>
              <span className="com-tier-name">{t.title}</span>
              <span className="com-tier-meta">{composerTiers.find((c) => c.id === t.id)?.readers ?? 0}{" "}<Tr s={"dentro"} /></span>
            </Link>
          );
        })}
      </div>}

      <Flash ok={sp.ok} error={sp.error} />

      {tab === "muro" && (
        <Wall
          owner={owner}
          tiers={tiers}
          tierId={tierId}
          composer={editing ? composer("muro") : null}
          before={sp.antes && !Number.isNaN(Date.parse(sp.antes)) ? new Date(sp.antes) : null}
          kind={sp.tipo ?? null}
          search={sp.buscar?.trim() || null}
          q={q}
          base="/panel/comunidad"
          tab="muro"
        />
      )}
      {tab === "publicar" && <Queue owner={owner} tiers={tiers} composer={composer("publicar")} picker={{ minAt, moonDates, cityLabel: tzCity(tz) }} folder={sp.carpeta === "programadas" || sp.carpeta === "borradores" ? sp.carpeta : null} />}
      {tab === "miembros" && <Members owner={owner} tiers={tiers} tierId={tierId} base="/panel/comunidad" />}
      {tab === "datos" && <Data owner={owner} ids={tierId ? [tierId] : tiers.map((t) => t.id)} />}
      {tab === "cartas" && <Cards creator={creator} scope="web" />}
    </div>
  );
}

// ── Publicar y programar ──

type Picker = { minAt: string; moonDates: { title: string; date: string; time: string }[]; cityLabel: string };

async function Queue({ owner, tiers, composer, picker, folder }: { owner: Owner; tiers: Tiers; composer: React.ReactNode; picker: Picker; folder: "programadas" | "borradores" | null }) {
  const t = await getT();
  const { scheduled, drafts } = await loadQueue(owner, null);
  type Row = (typeof drafts)[number];
  const card = (p: Row, state: "SCHEDULED" | "DRAFT", at: string, label: string) => (
    <article className="com-post vip-glass vip-post relative overflow-hidden rounded-[1.6rem] p-4 sm:p-5" data-queue-post={p.id}>
      <div className="flex flex-col gap-4 sm:flex-row sm:gap-5">
        <PostCover post={{ ...p, state, likedByMe: false }} />
        <div className="min-w-0 flex-1">
          <PostCardBody post={{ ...p, state, likedByMe: false, pinned: !!p.pinnedAt }} timeZone={owner.timezone} tier={p.product.title} views={0} />
        </div>
      </div>
      <div className="com-post-tools mt-4 flex flex-wrap gap-1 pt-3">
        <Reschedule postId={p.id} at={at} label={label} {...picker} />
        <Link href={`/panel/comunidad?tab=publicar&editar=${p.id}#publicar`} className="btn btn-ghost btn-sm min-h-10"><Pencil className="h-4 w-4" />{" "}<Tr s={"Editar"} /></Link>
        <Link href={`/area/membership/${p.productId}/${p.id}`} className="btn btn-ghost btn-sm min-h-10"><Eye className="h-4 w-4" />{" "}<Tr s={"Verla en el área"} /></Link>
        <ConfirmForm action={publishNow} message="¿Publicarla ahora? La verán tus miembros desde este momento.">
          <input type="hidden" name="postId" value={p.id} />
          <button className="btn btn-ghost btn-sm min-h-10"><Send className="h-4 w-4" />{" "}<Tr s={"Publicar ahora"} /></button>
        </ConfirmForm>
        <ConfirmForm action={deleteStudioPost} message="¿Eliminar esta publicación? Se borrarán también sus archivos.">
          <input type="hidden" name="postId" value={p.id} />
          <input type="hidden" name="tab" value="publicar" />
          <button className="btn btn-ghost btn-sm min-h-10 hover:text-rose" aria-label={`Eliminar ${p.title}`}><Trash2 className="h-4 w-4" /></button>
        </ConfirmForm>
      </div>
    </article>
  );
  return (
    <div className="space-y-8">
      <QueueFolders
        tiers={tiers.map((t) => ({ id: t.id, title: t.title }))}
        startOpen={folder}
        folders={[
          {
            key: "programadas",
            title: "Lo que va a salir",
            hint: t("Programadas · nadie las ve hasta su hora (de {city})", { city: tzCity(owner.timezone) }),
            empty: "No hay nada programado aquí.",
            items: scheduled.map((p) => ({ id: p.id, tierId: p.productId, node: card(p, "SCHEDULED", p.at, `Cambiar día · ${p.label}`) })),
          },
          {
            key: "borradores",
            title: "Borradores",
            hint: "Solo los ves tú",
            empty: "No hay borradores aquí.",
            items: drafts.map((p) => ({ id: p.id, tierId: p.productId, node: card(p, "DRAFT", "", "Programar") })),
          },
        ]}
      />
      {composer}
    </div>
  );
}

