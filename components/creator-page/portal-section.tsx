"use client";
import { CalmAudio } from "@/components/media/calm-audio";
import { useCaptionTracks } from "@/components/media/caption-tracks";
import Link from "next/link";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, CalendarClock, ChevronDown, Headphones, Images, Lock, MailCheck, Play, Sparkles, Video } from "lucide-react";
import { requestPortalAccess, type PortalAccessState } from "@/app/[username]/portal-actions";
import { homePortalItems, PORTAL_KIND_LABEL, PORTAL_LOCK_WHAT, type PortalKind, type PublicPortalItem } from "@/lib/portal-rules";
import { safeHref } from "@/lib/page-config";
import { SubmitButton } from "@/components/ui/submit-button";
import { HomeRows, PortalNoteIcon } from "./home-rows";
import { useT, Tr } from "@/lib/i18n/client";

type Access = { unlocked: boolean; reason: string; email: string | null; verified: boolean };

const KIND_ICON: Record<PortalKind, typeof Video> = { VIDEO: Video, AUDIO: Headphones, PHOTOS: Images, LIVE: CalendarClock, EARLY_BIRD: Sparkles };

/**
 * «Portal de Noticias» (el desplegable de la portada y la página de cada noticia, /portal/<noticia>). La página llega cacheada con todo bloqueado (sin archivos,
 * enlaces ni textos completos); aquí se pregunta a /api/portal, con la sesión de quien mira, si lo tiene
 * desbloqueado y solo entonces llega el contenido. Bloqueado: la portada desenfocada con el candado y
 * el formulario de la newsletter (nombre, email y la casilla).
 */
export function PortalSection({
  items: lockedItems,
  title,
  creatorName,
  privacyHref,
  portalHref,
  username,
  preview,
  home,
  fallbackImage = null,
  limit,
  timeZone,
  single = false,
}: {
  items: PublicPortalItem[];
  title: string;
  creatorName: string;
  privacyHref: string;
  /** La base de las páginas de las noticias («/portal»): cada una vive en /portal/<noticia>. */
  portalHref: string;
  username: string;
  preview: boolean;
  /** Portada: el destacado y dos más pequeños (con «Ver todo»). */
  home?: boolean;
  /** Portada: la foto que sale en una fila sin portada propia (la de la web). */
  fallbackImage?: string | null;
  /** Cuántas noticias salen debajo del audio (en la portada, 1; en su página, todas). */
  limit?: number;
  /** Las noticias agrupadas por meses (con la zona de la dueña). */
  timeZone?: string;
  /** La página de una noticia: solo esa (aunque /api/portal devuelva todas), en grande y con su formulario. */
  single?: boolean;
}) {
  const t = useT();
  const [items, setItems] = useState(lockedItems);
  // «Ver más»: el resto de noticias se abre aquí mismo, dentro del desplegable (el portal no tiene página).
  const [showAll, setShowAll] = useState(false);
  const [access, setAccess] = useState<Access | null>(null);

  useEffect(() => {
    if (preview) return;
    let alive = true;
    fetch(`/api/portal?u=${encodeURIComponent(username)}`, { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: (Access & { items: PublicPortalItem[] }) | null) => {
        if (!alive || !d) return;
        setAccess({ unlocked: d.unlocked, reason: d.reason, email: d.email, verified: d.verified });
        if (d.unlocked) setItems(single ? d.items.filter((i) => lockedItems.some((l) => l.id === i.id)) : d.items);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // lockedItems llega del servidor y no cambia mientras se ve la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, username, single]);

  const unlocked = !!access?.unlocked;
  const reload = useCallback(() => window.location.reload(), []);
  const { main, rest } = home ? homePortalItems(items) : { main: items.find((i) => i.featured) ?? items[0] ?? null, rest: items.filter((i) => i !== (items.find((x) => x.featured) ?? items[0])) };
  if (!main) return null;
  // Portada: arriba el audio (el destacado o el último) y, debajo, solo las noticias.
  const top = home ? (items.find((i) => i.kind === "AUDIO" && i.featured) ?? items.find((i) => i.kind === "AUDIO") ?? main) : main;
  const allNews = home ? items.filter((i) => i !== top) : rest;
  const news = limit != null && !showAll ? allNews.slice(0, limit) : allNews;
  const itemHref = (id: string) => `${portalHref}/${id}`;
  // En su página, las noticias por meses (como «Actualidades»).
  const months = new Map<string, typeof news>();
  for (const n of news) {
    const m = timeZone ? new Date(n.publishedAt).toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone }) : "";
    months.set(m, [...(months.get(m) ?? []), n]);
  }

  return (
    <div data-portal={unlocked ? "unlocked" : "locked"}>
      {home ? (
        // Portada: el título está en la fila del desplegable (section-dropdown.tsx).
        <div className="flex items-center justify-between gap-4">
          <p className="cp-eyebrow">{t(unlocked ? "Gracias por estar suscrita" : "Para quien está suscrita a mi newsletter")}</p>

        </div>
      ) : (
        <div>
          <p className="cp-eyebrow">{t(unlocked ? "Gracias por estar suscrita" : "Para quien está suscrita a mi newsletter")}</p>
          {!single && <h2 className="cp-display mt-1.5 text-[2rem] sm:text-[2.3rem]">{title}</h2>}
        </div>
      )}

      {home ? (
        <div className="mt-4">
          {/* Arriba, el audio, más grande: que se vea de un vistazo que es para escuchar. */}
          <HomeAudio item={top} unlocked={unlocked} fallbackImage={fallbackImage} href={itemHref(top.id)} />
          {!unlocked && (
            <div className="mt-3">
              <NewsletterUnlockForm what={t(PORTAL_LOCK_WHAT[top.kind])} access={access} creatorName={creatorName} privacyHref={privacyHref} onUnlocked={reload} />
            </div>
          )}
          {[...months].map(([month, list]) => (
          <div key={month || "noticias"}>
          <p className={timeZone ? "cp-display mb-3 mt-9 text-[1.5rem] capitalize" : "cp-eyebrow mb-2.5 mt-7"}><Tr s={timeZone ? month : t("Noticias")} /></p>
          <HomeRows
            fallbackImage={fallbackImage}
            rows={list.map((i) => {
              const Icon = KIND_ICON[i.kind];
              const locked = i.locked || !unlocked;
              return {
                key: i.id,
                href: itemHref(i.id),
                image: i.coverUrl,
                icon: <PortalNoteIcon className="h-7 w-7 opacity-80" />,
                locked,
                eyebrow: (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <Icon className="h-3 w-3" /> {t(PORTAL_KIND_LABEL[i.kind])}
                    </span>
                    {i.eventLabel && <span className="normal-case tracking-normal">· <Tr s={i.eventLabel} /></span>}
                  </>
                ),
                title: i.title,
                text: locked ? t("Suscríbete a mi newsletter para {what}", { what: t(PORTAL_LOCK_WHAT[i.kind]) }) : i.summary,
              };
            })}
          />
          </div>
          ))}
          {limit != null && allNews.length > limit && (
            <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="cp-btn-ghost mt-4 w-full">
              {showAll ? t("Ver menos") : t("Ver más noticias ({n})", { n: allNews.length - limit })}
              <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
      ) : (
      <>
      <div className="mt-5">
        <PortalCard item={main} big unlocked={unlocked} />
        {/* El formulario va en su propia tarjeta, separado de la portada: nunca toca el marco del vídeo. */}
        {!unlocked && (
          <div className="mt-3">
            <NewsletterUnlockForm
              what={t(PORTAL_LOCK_WHAT[main.kind])}
              access={access}
              creatorName={creatorName}
              privacyHref={privacyHref}
              onUnlocked={reload}
              next={single ? itemHref(main.id) : undefined}
              sentHint={single ? "se abrirá esta noticia" : undefined}
              footerHint={single ? "se abre esta noticia" : undefined}
            />
          </div>
        )}
      </div>
      {rest.length > 0 && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {rest.map((i) => (
            <PortalCard key={i.id} item={i} unlocked={unlocked} />
          ))}
        </div>
      )}
      </>
      )}
    </div>
  );
}

function PortalCard({ item, big, unlocked }: { item: PublicPortalItem; big?: boolean; unlocked: boolean }) {
  const t = useT();
  const Icon = KIND_ICON[item.kind];
  const media = item.media;
  const header = (
    <>
      <span className="cp-tag" data-tone={item.kind === "LIVE" ? "accent" : undefined}>
        <Icon className="h-3 w-3" /> {t(PORTAL_KIND_LABEL[item.kind])}
      </span>
      <h3 className={`cp-display ${big ? "text-[1.9rem]" : "text-[1.45rem]"} mt-2 leading-tight`}>{item.title}</h3>
      {item.eventLabel && <p className="cp-muted mt-1 text-[0.85rem]"><Tr s={item.eventLabel} /></p>}
      {item.summary && <p className="cp-muted mt-1 text-[0.88rem] leading-relaxed"><Tr s={item.summary} /></p>}
    </>
  );

  if (item.locked || !unlocked) {
    // Bloqueado: la portada desenfocada y el candado; nada del contenido ha llegado al navegador.
    return (
      <article className="cp-card" data-portal-item={item.id} data-locked="true">
        {big ? (
          <div className="cp-photo-bubble cp-photo-in relative aspect-[4/3]">
            {item.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.coverUrl} alt="" className="cp-locked-cover absolute inset-0 h-full w-full object-cover" loading="lazy" decoding="async" />
            ) : (
              <span className="absolute inset-0" style={{ background: "linear-gradient(135deg, color-mix(in oklab, var(--c-accent) 40%, #000), color-mix(in oklab, var(--c-gold) 30%, #000))" }} />
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center text-white">
              <Lock className="h-8 w-8" aria-hidden />
              <p className="cp-display text-[1.9rem] leading-tight">{item.title}</p>
              <p className="text-[0.95rem]">{t("Suscríbete a mi newsletter para {what}", { what: t(PORTAL_LOCK_WHAT[item.kind]) })}</p>
              {item.eventLabel && <p className="text-[0.8rem] opacity-80"><Tr s={item.eventLabel} /></p>}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col p-5">
            {header}
            <a href="#portal-form" className="cp-faint mt-auto inline-flex items-center gap-1.5 pt-3 text-[0.8rem]">
              <Lock className="h-3.5 w-3.5" /> {t("Al suscribirte")}
            </a>
          </div>
        )}
      </article>
    );
  }

  return (
    <article className="cp-card" data-portal-item={item.id} data-locked="false">
      {item.kind === "VIDEO" && media[0] && (
        <PortalVideo src={media[0].url} poster={item.coverUrl} title={item.title} target={`p:${item.id}:0`} />
      )}
      {item.kind === "PHOTOS" && media.length > 0 && (
        <div className={`cp-photo-in grid gap-2 ${media.length > 1 ? "grid-cols-2" : ""}`}>
          {media.map((m) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={m.url} src={m.url} alt={m.name} loading="lazy" decoding="async" className="cp-photo-bubble aspect-[4/3] w-full object-cover" />
          ))}
        </div>
      )}
      {(item.kind === "AUDIO" || item.kind === "LIVE" || item.kind === "EARLY_BIRD") && item.coverUrl && big && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.coverUrl} alt="" className="cp-photo-bubble cp-photo-in block aspect-[4/3] w-[calc(100%-1.7rem)] object-cover" loading="lazy" decoding="async" />
      )}
      <div className="p-5">
        {header}
        {item.kind === "AUDIO" && media[0] && <CalmAudio src={media[0].url} preload="none" title={item.title} className="mt-4" />}
        {item.body && <p className="mt-3 whitespace-pre-line text-[0.92rem] leading-relaxed"><Tr s={item.body} /></p>}
        {item.linkUrl && (
          <a href={safeHref(item.linkUrl)} className="cp-btn mt-4" {...(item.linkUrl.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })}>
            <Tr s={item.linkLabel || t(item.kind === "LIVE" ? "Entrar al directo" : "Ver la oferta")} />
            {item.linkUrl.startsWith("/") ? <ArrowRight className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
          </a>
        )}
        {item.kind === "VIDEO" && !media[0] && (
          <p className="cp-muted mt-3 inline-flex items-center gap-1.5 text-sm">
            <Play className="h-4 w-4" /> {t("Pronto estará aquí el vídeo.")}
          </p>
        )}
      </div>
    </article>
  );
}

/** Lo que sabe el navegador de quien mira (de /api/portal o /api/mi-energia) para el formulario del candado. */
export type UnlockAccess = { reason: string; email: string | null; verified: boolean };

/**
 * Formulario del candado: nombre, email y la casilla de la newsletter (o solo la casilla si ya ha
 * entrado). Lo usan el portal y, con `next` (volver a esa página) y `via="carta"`, el «Calcular con mis
 * datos» de los modelos y «Mi energía». `attached`: pegado debajo de la tarjeta del portal.
 */
export function NewsletterUnlockForm({
  what,
  access,
  creatorName,
  privacyHref,
  onUnlocked,
  next,
  via,
  id = "portal-form",
  attached = false,
  signedInHint,
  sentHint = "el portal se abrirá con todo",
  footerHint = "se abre el portal",
  label = "Suscríbete para ver el portal",
}: {
  what: string;
  access: UnlockAccess | null;
  creatorName: string;
  privacyHref: string;
  onUnlocked: () => void;
  next?: string;
  via?: "carta";
  id?: string;
  attached?: boolean;
  /** Texto para quien ya ha entrado (por defecto, «Solo falta que te apuntes a la newsletter para …»). */
  signedInHint?: string;
  /** Lo que pasa al abrir el enlace del email («el portal se abrirá con todo» / «se abre el portal»). */
  sentHint?: string;
  footerHint?: string;
  label?: string;
}) {
  const t = useT();
  const [state, action] = useActionState<PortalAccessState, FormData>(requestPortalAccess, undefined);
  useEffect(() => {
    if (state?.unlocked) onUnlocked();
  }, [state, onUnlocked]);
  const signedIn = access?.reason === "subscribe" && access.verified;
  // .cp-card fija su radio fuera de las capas de Tailwind: los bordes se quitan con estilo en línea.
  const attachedStyle = attached ? { borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTopWidth: 0 } : undefined;

  if (state?.sent)
    return (
      <div id={id} className="cp-card p-5 text-center sm:p-6" style={attachedStyle} role="status">
        <MailCheck className="mx-auto h-7 w-7" />
        <p className="mt-2 font-semibold">{t("Revisa tu email")}</p>
        <p className="cp-muted mt-1 text-sm">
          {t("Te hemos enviado un enlace a")} <strong><Tr s={state.sent} /></strong>. {t("Ábrelo y pulsa «Confirmar y entrar»: {hint}.", { hint: t(sentHint) })}
        </p>
      </div>
    );

  return (
    <form id={id} action={action} className="cp-card space-y-3 p-5 sm:p-6" style={attachedStyle} aria-label={t(label)}>
      {next && <input type="hidden" name="next" value={next} />}
      {via && <input type="hidden" name="via" value={via} />}
      {state?.error && (
        <p role="alert" className="text-sm font-medium" style={{ color: "#e5484d" }}>
          <Tr s={state.error} />
        </p>
      )}
      {signedIn ? (
        <>
          <input type="hidden" name="signedIn" value="1" />
          <p className="text-sm">
            {t("Has entrado como")} <strong>{access?.email}</strong>. {signedInHint ? t(signedInHint) : t("Solo falta que te apuntes a la newsletter para {what}.", { what })}
          </p>
        </>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium">
            {t("Tu nombre")}
            <input name="name" autoComplete="name" required maxLength={80} className="cp-input mt-1.5" defaultValue={state?.name} />
          </label>
          <label className="block text-xs font-medium">
            {t("Tu email")}
            <input name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" required className="cp-input mt-1.5" placeholder={t("tu@email.com")} defaultValue={state?.email} />
          </label>
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        </div>
      )}
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {t("Quiero recibir la newsletter de {name} (puedo darme de baja cuando quiera). Acepto la", { name: creatorName })}{" "}
          <a href={privacyHref} className="underline underline-offset-2">
            {t("política de privacidad")}
          </a>
          .
        </span>
      </label>
      <SubmitButton className="cp-btn h-12 w-full text-base" pendingLabel={t("Enviando…")}>
        {signedIn ? t("Suscribirme y verlo") : t("Suscribirme para {what}", { what })}
      </SubmitButton>
      {!signedIn && <p className="cp-faint text-xs">{t("Te enviaremos un enlace para confirmar tu email: al pulsarlo, entras en tu área y {hint}.", { hint: t(footerHint) })}</p>}
    </form>
  );
}

/** El audio del portal en la portada: su portada en grande, unos cascos que no dejan dudas y el reproductor. */
function HomeAudio({ item, unlocked, fallbackImage, href }: { item: PublicPortalItem; unlocked: boolean; fallbackImage: string | null; href: string }) {
  const t = useT();
  const locked = item.locked || !unlocked;
  const cover = item.coverUrl ?? fallbackImage;
  const isAudio = item.kind === "AUDIO";
  const Icon = KIND_ICON[item.kind];
  return (
    <article className="cp-card portal-audio overflow-hidden" data-portal-item={item.id} data-locked={locked ? "true" : "false"}>
      <div className="cp-photo-bubble cp-photo-in relative aspect-[5/2]">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className={`absolute inset-0 h-full w-full object-cover ${locked ? "cp-locked-cover" : ""}`} loading="lazy" decoding="async" />
        ) : (
          <span className="absolute inset-0" style={{ background: "linear-gradient(135deg, color-mix(in oklab, var(--c-accent) 40%, #000), color-mix(in oklab, var(--c-gold) 30%, #000))" }} />
        )}
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/10" />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[0.66rem] font-semibold uppercase tracking-[0.16em] text-white backdrop-blur">
          <Icon className="h-3 w-3" /> {t(PORTAL_KIND_LABEL[item.kind])}
        </span>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-white">
          {/* Solo el dibujo en línea dorada, sin aro. */}
          <span className="grid place-items-center" style={{ color: "var(--c-gold)" }} aria-hidden>
            {locked ? <Lock className="h-6 w-6" strokeWidth={1.3} /> : isAudio ? <Headphones className="h-7 w-7" strokeWidth={1.3} /> : <Icon className="h-7 w-7" strokeWidth={1.3} />}
          </span>
          {/* El título abre su página (el resto de la portada no es enlace: el reproductor se toca aquí). */}
          <Link href={href} className="cp-display max-w-lg text-[1.25rem] leading-tight underline-offset-4 hover:underline sm:text-[1.55rem]">
            {item.title}
          </Link>
          {item.eventLabel && <p className="text-[0.85rem] opacity-85"><Tr s={item.eventLabel} /></p>}
        </div>
      </div>
      <div className="p-5">
        {!locked && isAudio && item.media[0] ? (
          <CalmAudio src={item.media[0].url} preload="none" title={item.title} variant="line" />
        ) : locked ? (
          <p className="cp-muted text-center text-[0.92rem]">{t("Suscríbete a mi newsletter para {what}", { what: t(PORTAL_LOCK_WHAT[item.kind]) })}</p>
        ) : (
          item.summary && <p className="cp-muted text-[0.92rem]"><Tr s={item.summary} /></p>
        )}
        {!locked && item.body && <p className="mt-3 whitespace-pre-line text-[0.92rem] leading-relaxed"><Tr s={item.body} /></p>}
      </div>
    </article>
  );
}

/** El vídeo de un elemento del Portal, con sus subtítulos (si los tiene). */
function PortalVideo({ src, poster, title, target }: { src: string; poster: string | null | undefined; title: string; target: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const tracks = useCaptionTracks(ref, target);
  return (
    <video ref={ref} src={src} poster={poster ?? undefined} controls playsInline preload="none" controlsList="nodownload" className="aspect-video w-full bg-black" aria-label={title}>
      {tracks}
    </video>
  );
}
