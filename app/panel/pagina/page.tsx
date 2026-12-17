import type { Metadata } from "next";
import { automaticEmailProps, emailPages, EMAIL_PAGE_PREFIX } from "../canva/email-data";
import { EmailCanva } from "../canva/email-canva";
import { getT } from "@/lib/i18n/server";
import { cookies } from "next/headers";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { canvaTextMap, canvaTexts, textsOf } from "@/lib/i18n/content";
import { makeT } from "@/lib/i18n/dict";
import { AREA_TEXTS, type AreaTextKey } from "@/lib/area-pieces";
import type { AreaDesign } from "@/lib/area-design";
import { CANVA_LANG_COOKIE } from "../canva/canva-lang-cookie";
import { hiddenProductSlugs } from "@/components/creator-page/site-page-view";
import { requireCreator } from "@/lib/auth";
import { CODE_STATE_LABEL, codeState, dateKeyFromExpiry, readCodePhotos, readCodeRecommendations } from "@/lib/discount-codes";
import { appHost, appUrl } from "@/lib/env";
import { creatorLegalHref } from "@/lib/legal";
import { nextMoonCircles } from "@/lib/moon-circles";
import { getPublishedOracleDecks } from "@/lib/oracle-decks";
import { readPageConfig, withRetreat } from "@/lib/page-config";
import { getPublicCreator } from "@/lib/public";
import { isPersonalMode } from "@/lib/site-mode";
import { COMMUNITY_SLUG, isFixedPageSlug, readSitePageContent, sitePagePath, sitePageState } from "@/lib/site-pages";
import { ensureCommunityPage, ensureGiftsPage, ensureOneToOnePage, ensureRetreatPage, sitePageLinkTargets } from "@/lib/site-pages.server";
import { webTiers } from "@/lib/web-tiers.server";
import { sectionPagePath, type SectionPage } from "@/lib/site-sections";
import { tenantDb } from "@/lib/tenant";
import { readAreaDesign } from "@/lib/area-design";
import { communityTiers } from "@/lib/community-tiers";
import { hasLookColors, readCourseLook } from "@/lib/course-design";
import { prisma } from "@/lib/db";
import { areaProductPath, loginPath, productPath } from "@/lib/public-paths";
import { postPath } from "@/lib/posts";
import { giftPath, portalItemPath } from "@/lib/site-sections";
import { AreaCanva, type AreaTier, type AreaView } from "../canva/area-canva";
import { BuiltinCanva, type CanvaView } from "../canva/builtin-canva";
import { HomeCanva, type CanvaCode } from "../canva/home-canva";
import { PageCanva } from "../canva/page-canva";
import { AREA_PAGES, LEGAL_PAGES, OTHER_PAGES, WEB_PAGES, type OtherPageKey, type PanelPage } from "../canva/web-pages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Mi página") };
}

/** Dónde se cambia lo que enseña cada página que se crea sola. */
const MANAGE: Partial<Record<SectionPage | "legal", { href: string; label: string }>> = {
  cursos: { href: "/panel/cursos", label: "Tus cursos" },
  comunidad: { href: "/panel/comunidad", label: "Tu membresía" },
  actualidades: { href: "/panel/actualidades", label: "Actualidades" },
  portal: { href: "/panel/portal", label: "Portal de Noticias" },
  ofertas: { href: "/panel/ofertas", label: "Ofertas" },
  sesiones: { href: "/panel/sesiones", label: "Lecturas y sesiones" },
  lecturas: { href: "/panel/sesiones", label: "Lecturas y sesiones" },
  legal: { href: "/panel/ajustes/legal", label: "Tus datos legales" },
};

/** Lo que se dice abajo en cada una de «Otras páginas», dónde se cambia lo suyo y qué se dice si no hay nada. */
const OTHER_INFO: Record<OtherPageKey, { hint: string; manage?: { href: string; label: string }; empty?: string }> = {
  _solicitud: {
    hint: "Aquí eliges qué producto ver. Los textos con raya y el diseño valen para la solicitud de todos; su nombre, su foto y su precio son de cada producto.",
    empty: "Aún no tienes productos publicados que se pidan con una solicitud.",
  },
  _enviado: {
    hint: "Así lo ve quien acaba de mandarte una solicitud («Laura» es un ejemplo). Su diseño es el de la solicitud.",
    empty: "Aún no tienes productos publicados que se pidan con una solicitud.",
  },
  _fichas: {
    hint: "Aquí eliges qué ficha ver. El diseño vale para todas; sus textos son de cada producto y se cambian en su sitio del panel.",
    empty: "Aún no tienes productos publicados.",
  },
  _apuntada: {
    hint: "Así lo ve quien acaba de apuntarse a algo gratis («laura@email.com» es un ejemplo). Su diseño es el de las fichas.",
    empty: "Aún no tienes productos gratis publicados a los que apuntarse con el email.",
  },
  _publicacion: { hint: "El diseño vale para todas tus publicaciones. Lo que dicen se cambia en", manage: { href: "/panel/actualidades", label: "Actualidades" }, empty: "Aún no has publicado nada en Actualidades." },
  _aviso: { hint: "El diseño vale para todos los avisos. Lo que dicen se cambia en", manage: { href: "/panel/portal", label: "Portal de Noticias" }, empty: "Aún no hay avisos publicados en el Portal de Noticias." },
  _regalo: { hint: "El diseño vale para todos los regalos y para la página Gifts. Lo que dicen se cambia en", manage: { href: "/panel/pagina?pagina=gifts", label: "Gifts" }, empty: "Aún no hay regalos en tu página Gifts." },
  _entrar: { hint: "Escribe encima de los textos con raya. Los campos para escribir el email son los mismos en toda la web." },
  _contrasena: { hint: "Es lo que se abre con «¿Tienes contraseña? Entra con ella», y lo que ve al abrir el enlace para cambiarla. Su diseño es el de «Entrar y crear cuenta»; sus textos se escriben encima." },
  _404: { hint: "Es lo que ve quien llega a una dirección que no existe: un enlace mal escrito o algo que ya quitaste." },
  _error: { hint: "Es lo que se ve si algo falla al cargar una página de tu web." },
};

/** El tipo de un producto para elegirlo en «Solicitud» y «Fichas de producto», en el orden de la lista. */
const PRODUCT_KIND: { label: string; is: (p: { type: string; moonCircle?: boolean }) => boolean }[] = [
  { label: "Sesión", is: (p) => p.type === "SESSION" && !p.moonCircle },
  { label: "Lectura", is: (p) => p.type === "DIGITAL" },
  { label: "Curso", is: (p) => p.type === "COURSE" },
  { label: "Membresía", is: (p) => p.type === "MEMBERSHIP" },
  { label: "Círculo de la luna", is: (p) => p.type === "SESSION" && !!p.moonCircle },
];

/**
 * Mi página, dentro del panel: la web con todo editable encima, en su marco de ordenador o de móvil, y lo que se
 * cambia en formularios al lado (las partes y el Diseño). Arriba, «Mis páginas» lleva a cada página (?pagina=):
 *   · la portada (sin nada) y las suyas (también la 1:1 y Gifts): se escriben encima;
 *   · las que se crean solas (Cursos, Ofertas…) y las legales: se ven de verdad, con sus textos fijos encima.
 * ?ver=paginas abre «Mis páginas» al llegar y ?ver=codigos, la lista de códigos de la portada. ?vista= (del botón
 * «Diseñar» de la web): en las que se elige qué ver, la que se estaba viendo.
 */
export default async function MiPagina({ searchParams }: { searchParams: Promise<{ pagina?: string; ver?: string; vista?: string }> }) {
  const { pagina, ver, vista } = await searchParams;
  const { creator } = await requireCreator();
  const personal = isPersonalMode();
  const db = tenantDb(creator.id);
  // La 1:1, Gifts y Hacerte miembro salen siempre en «Mis páginas» (la primera vez se crean con lo que enseña la web).
  await ensureOneToOnePage(creator.id);
  await ensureGiftsPage(creator.id);
  await ensureCommunityPage(creator.id);
  // El retiro (web personal): su página, una vez, para que el banner de la portada lleve a algún sitio.
  if (personal) await ensureRetreatPage(creator.id);
  // ES · DE · EN de la barra (en todas las páginas): en alemán o en inglés, sus productos, publicaciones y códigos
  // llegan ya en ese idioma; sus textos, con su traducción (la portada, home-canva.tsx; las demás, canvaTextMap), y las
  // páginas que se hacen solas y el área se ven en ese idioma (canva-lang.tsx → canvaSrc).
  const chosen = (await cookies()).get(CANVA_LANG_COOKIE)?.value;
  const lang: Locale = isLocale(chosen) ? chosen : "es";
  const [data, pages, oracleDecks, linkTargets] = await Promise.all([
    getPublicCreator(creator.username, true, lang === "es" ? undefined : lang),
    db.sitePage.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    getPublishedOracleDecks(creator.id),
    sitePageLinkTargets(creator.id, creator.username, personal),
  ]);
  const panelPages: PanelPage[] = pages.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    state: sitePageState(p),
    path: sitePagePath(creator.username, p.slug, personal),
    inNav: p.showInNav,
    fixed: isFixedPageSlug(p.slug),
  }));
  // Las páginas que en su web aún no existen no salen en «Mis páginas» (sin cursos, sin nada gratis, sin avisos…).
  const live = data?.products ?? [];
  const has = (type: string) => live.some((p) => p.type === type);
  const hide = [
    ...(has("COURSE") ? [] : ["cursos", "_cursos"]),
    ...(has("MEMBERSHIP") ? [] : ["comunidad", "_membresias"]),
    ...(has("SESSION") ? [] : ["sesiones"]),
    ...(has("DIGITAL") ? [] : ["lecturas"]),
    ...(live.length ? [] : ["_fichas"]),
    ...(live.some((p) => p.accessMode === "PAID") ? [] : ["_solicitud", "_enviado"]),
    ...(live.some((p) => p.accessMode === "FREE_EMAIL") ? [] : ["_apuntada"]),
    ...(data?.posts.length ? [] : ["_publicacion"]),
    ...(data?.portal.length ? [] : ["_aviso"]),
    ...((data?.gifts?.items ?? []).some((g) => g.slug) ? [] : ["_regalo"]),
  ];
  const menu = { pages: panelPages, initialOpen: ver === "paginas", hide, emails: emailPages() };

  // Un email automático (grupo «Emails» de «Mis páginas»): se escribe encima, aquí mismo.
  if (pagina?.startsWith(EMAIL_PAGE_PREFIX)) {
    const email = await automaticEmailProps(creator, pagina.slice(EMAIL_PAGE_PREFIX.length));
    if (email && menu.emails.some((e) => e.key === pagina)) {
      return <EmailCanva page={pagina} label={email.label} description={email.description} menu={menu} personal={personal} viewHref={personal ? "/" : `/${creator.username}`} editor={email.editor} />;
    }
  }
  const designPages = pages.map((p) => ({ title: p.title, slug: p.slug }));
  // El diseño de la web va en la portada (también el de cada página).
  // El banner del retiro (web personal): si nunca lo ha tenido, el de serie, como en la web.
  const draft = withRetreat(readPageConfig(creator.pageDraft, creator.displayName), personal);
  const page = pagina ? pages.find((p) => p.slug === pagina) : undefined;

  if (page && data) {
    const initial = readSitePageContent(page.draft, page.title);
    // Hacerte miembro: sus niveles con sus textos en español (lo escrito en DE o EN encima es su traducción).
    const esProducts = lang === "es" || page.slug !== COMMUNITY_SLUG ? data.products : ((await getPublicCreator(creator.username, true))?.products ?? data.products);
    const tiers = page.slug === COMMUNITY_SLUG ? await webTiers(creator.id, creator.username, esProducts, { href: personal ? "/" : `/${creator.username}`, texts: data.config.texts }) : undefined;
    return (
      <PageCanva
        key={`${page.id}-${lang}`}
        lang={lang}
        langMap={lang === "es" ? undefined : await canvaTextMap(creator.id, lang, textsOf(initial, data.config.texts, data.config.newsletter, data.config.displayName, tiers?.tiers))}
        id={page.id}
        title={WEB_PAGES.find((w) => w.key === page.slug)?.label ?? page.title}
        initial={initial}
        status={page.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT"}
        slug={page.slug}
        showInNav={page.showInNav}
        username={creator.username}
        personal={personal}
        host={appHost()}
        origin={appUrl()}
        linkTargets={linkTargets.filter((t) => !t.href.endsWith(`/${page.slug}`))}
        config={{ displayName: data.config.displayName, avatarUrl: data.config.avatarUrl, theme: data.config.theme, pageThemes: data.config.pageThemes, newsletter: data.config.newsletter, texts: data.config.texts }}
        allowCustom={data.allowCustom}
        signupsOnly={data.signupsOnly}
        hiddenSlugs={[...hiddenProductSlugs(data.products, data.signupsOnly)]}
        navPages={data.pages}
        menu={menu}
        design={draft}
        designPages={designPages}
        oracleDecks={oracleDecks}
        moonCircles={nextMoonCircles(data.products)}
        tiers={tiers}
        viewHref={sitePagePath(creator.username, page.slug, personal)}
      />
    );
  }

  // Lo de dentro (los colores del área, de los cursos y de las membresías): una página de verdad del área al lado.
  const area = AREA_PAGES.find((a) => a.key === pagina && (personal || !a.personalOnly));
  if (area) {
    const saved = await prisma.creator.findUnique({ where: { id: creator.id }, select: { areaDesign: true } });
    let src: string | null = null;
    let tiers: AreaTier[] = [];
    let views: AreaView[] = [];
    let empty: string | undefined;
    if (area.key === "_area") {
      // Todas las páginas del área y, por dentro, la última publicación, una sesión y una compra de verdad (de una
      // clienta: la dueña las ve tal cual las ve ella; sus botones siguen siendo solo de la clienta).
      const [post, booking, order] = await Promise.all([
        prisma.membershipPost.findFirst({
          where: { creatorId: creator.id, status: "PUBLISHED", publishedAt: { lte: new Date() }, product: { status: "PUBLISHED" } },
          orderBy: { publishedAt: "desc" },
          select: { id: true, product: { select: { id: true, slug: true, type: true } } },
        }),
        prisma.booking.findFirst({
          where: { creatorId: creator.id, status: { in: ["CONFIRMED", "COMPLETED", "PENDING_SCHEDULE"] }, userId: { not: creator.userId } },
          orderBy: { startAt: { sort: "desc", nulls: "last" } },
          select: { id: true },
        }),
        prisma.order.findFirst({
          where: { creatorId: creator.id, status: "PAID", customer: { userId: { not: creator.userId } } },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        }),
      ]);
      views = [
        ...(personal ? [{ label: "Mi energía", src: "/area/energy" }] : []),
        { label: "Mis membresías", src: "/area/membership" },
        ...(post ? [{ label: "Una publicación por dentro", src: `${areaProductPath(post.product)}/${post.id}` }] : []),
        { label: "Mis cursos", src: "/area/courses" },
        { label: personal ? "Lecturas y sesiones" : "Mis sesiones", src: "/area/sessions" },
        { label: "Sesiones pasadas", src: "/area/sessions/past" },
        ...(booking ? [{ label: "Una sesión por dentro", src: `/area/sessions/${booking.id}` }] : []),
        ...(personal ? [] : [{ label: "Mis compras", src: "/area/purchases" }]),
        ...(order ? [{ label: "Una compra por dentro", src: `/area/orders/${order.id}` }] : []),
        { label: "Favoritos", src: "/area/files?abrir=favoritos" },
        { label: "Me gusta", src: "/area/files?abrir=me-gusta" },
        { label: "Comentarios", src: "/area/files?abrir=comentarios" },
        { label: "Ajustes y perfil", src: "/area/settings" },
      ];
      src = views[0].src;
    }
    else if (area.key === "_cursos") {
      // Un curso sin diseño propio, que es el que sigue la base (si todos tienen el suyo, el primero).
      const courses = await db.product.findMany({ where: { type: "COURSE", status: "PUBLISHED" }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, slug: true, type: true, courseDesign: true } });
      const pick = courses.find((c) => !hasLookColors(readCourseLook(c.courseDesign))) ?? courses[0];
      src = pick ? areaProductPath(pick) : null;
      empty = "Aún no tienes cursos publicados: cuando tengas uno, aquí se ve por dentro.";
    } else {
      const order = (await communityTiers(creator.id)).map((t) => t.id);
      const rows = await db.product.findMany({ where: { id: { in: order } }, select: { id: true, slug: true, type: true, title: true } });
      tiers = order.flatMap((id) => {
        const r = rows.find((x) => x.id === id);
        return r ? [{ id: r.id, title: r.title, src: areaProductPath(r) }] : [];
      });
      src = tiers[0]?.src ?? null;
      empty = "Aún no tienes membresías: cuando tengas una, aquí se ve por dentro.";
    }
    const areaDesign = readAreaDesign(saved?.areaDesign);
    return (
      <AreaCanva
        key={`${area.key}-${lang}`}
        lang={lang}
        langTexts={lang === "es" ? undefined : await areaTextsIn(creator.id, lang, areaDesign.texts)}
        page={area.key}
        label={area.label}
        menu={menu}
        personal={personal}
        initial={areaDesign}
        src={src}
        tiers={tiers}
        views={views}
        empty={empty}
      />
    );
  }

  // Otras páginas (la solicitud, entrar, el 404…): se ven de verdad, con lo que se elige ver abajo.
  const other = OTHER_PAGES.find((o) => o.key === pagina);
  if (other && data) {
    const u = creator.username;
    const products = PRODUCT_KIND.flatMap((k) => data.products.filter((p) => k.is(p)).map((p) => ({ p, kind: k.label })));
    const productViews = (sub?: "request") =>
      products.filter(({ p }) => !sub || p.accessMode === "PAID").map(({ p, kind }) => ({ label: `${kind} · ${p.title}`, src: productPath(u, p, sub) }));
    let views: CanvaView[] = [];
    if (other.key === "_solicitud") views = productViews("request");
    else if (other.key === "_enviado") views = productViews("request").slice(0, 1).map((v) => ({ ...v, src: `${v.src}?vista=enviado` }));
    else if (other.key === "_fichas") views = productViews();
    else if (other.key === "_apuntada")
      views = products.filter(({ p }) => p.accessMode === "FREE_EMAIL").map(({ p, kind }) => ({ label: `${kind} · ${p.title}`, src: `${productPath(u, p)}?vista=apuntada#acceso` }));
    else if (other.key === "_publicacion") views = data.posts.map((p) => ({ label: p.title, src: postPath(u, p.slug) }));
    else if (other.key === "_aviso") views = data.portal.map((i) => ({ label: i.title, src: portalItemPath(u, i.id, personal) }));
    else if (other.key === "_regalo") views = (data.gifts?.items ?? []).filter((g) => g.slug).map((g) => ({ label: g.title, src: giftPath(u, g.slug, personal) }));
    else if (other.key === "_entrar") views = [{ label: "Entrar", src: loginPath(u) }, ...(personal ? [{ label: "Crear mi cuenta", src: `${loginPath(u)}?modo=alta` }] : [])];
    else if (other.key === "_contrasena")
      views = [
        { label: "Con contraseña", src: `${loginPath(u)}?modo=contrasena` },
        { label: "Ha olvidado su contraseña", src: `${loginPath(u)}?modo=olvido` },
        { label: "Contraseña nueva", src: `${loginPath(u)}?modo=nueva` },
      ];
    // Una dirección que no existe (ningún producto ni página se llama así): su 404 de verdad.
    else if (other.key === "_404") views = [{ label: "", src: personal ? "/pagina-no-encontrada" : `/${u}/pagina-no-encontrada` }];
    else views = [{ label: "", src: `/${u}/_vista-error` }];
    const info = OTHER_INFO[other.key];
    // ?vista=: la que se estaba viendo en la web al pulsar «Diseñar» (si no está, la primera).
    const noHash = (s: string) => s.split("#")[0];
    const first = (vista ? views.find((v) => noHash(v.src) === vista) ?? views.find((v) => noHash(v.src).split("?")[0] === vista.split("?")[0]) : undefined)?.src ?? views[0]?.src ?? null;
    return (
      <BuiltinCanva
        key={`${other.key}-${lang}`}
        lang={lang}
        page={other.key}
        designKey={other.design}
        label={other.designLabel}
        src={first}
        viewHref={first ?? (personal ? "/" : `/${u}`)}
        manage={info.manage ?? null}
        hint={info.hint}
        empty={info.empty}
        views={views}
        menu={menu}
        personal={personal}
        design={draft}
        designPages={designPages}
        allowCustom={data.allowCustom}
        texts={data.config.texts ?? {}}
      />
    );
  }

  // Una página que se crea sola o una parte de la legal: se ve de verdad.
  const web = WEB_PAGES.find((w) => w.key === pagina && (personal || !w.personalOnly));
  const legal = LEGAL_PAGES.find((l) => l.key === pagina);
  if ((web || legal) && data) {
    const viewHref = web ? sectionPagePath(creator.username, web.key, personal) : creatorLegalHref(creator.username, legal!.anchor);
    return (
      <BuiltinCanva
        key={`${pagina}-${lang}`}
        lang={lang}
        page={pagina!}
        designKey={web ? web.key : "legal"}
        label={web?.label ?? legal!.label}
        src={viewHref}
        viewHref={viewHref}
        manage={MANAGE[web ? web.key : "legal"] ?? null}
        hint={legal ? "Escribe encima de cualquier texto o dato: se publica al momento. Un apartado nuevo empieza con «## » y una viñeta con «• »; para quitar un párrafo, bórralo entero. Para volver a la plantilla:" : undefined}
        menu={menu}
        personal={personal}
        design={draft}
        designPages={designPages}
        allowCustom={data.allowCustom}
        texts={data.config.texts ?? {}}
      />
    );
  }

  // La portada.
  const allCodes = await db.discountCode.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  // Todos los códigos (también los ocultos y caducados), para cambiarlos en su ventanita.
  const codes: CanvaCode[] = allCodes.map((c) => ({
    id: c.id,
    brand: c.brand,
    code: c.code,
    description: c.description ?? "",
    url: c.url,
    imageUrl: c.imageUrl,
    images: readCodePhotos(c.images),
    recommendations: readCodeRecommendations(c.recommendations),
    expiresOn: dateKeyFromExpiry(c.expiresAt, creator.timezone),
    active: c.active,
    stateLabel: CODE_STATE_LABEL[codeState(c)],
  }));
  const published = creator.pagePublished ? readPageConfig(creator.pagePublished, creator.displayName) : null;
  return (
    <HomeCanva
      menu={menu}
      openCodes={ver === "codigos"}
      sellerName={data?.creator.legalName ?? null}
      viewHref={personal ? "/" : `/${creator.username}`}
      codes={codes}
      editor={{
        initial: draft,
        publishedJson: published ? JSON.stringify(published) : "",
        creatorId: creator.id,
        username: creator.username,
        products: data?.products ?? [],
        posts: data?.posts ?? [],
        postCount: data?.postCount ?? 0,
        news: data?.news ?? [],
        portal: data?.portal ?? [],
        gifts: data?.gifts,
        discountCodes: data?.discountCodes ?? [],
        personal: data?.personal ?? false,
        signupsOnly: data?.signupsOnly ?? false,
        siteOrigin: appUrl(),
        allowCustom: data?.features.customDesign ?? false,
        allowRemoveBranding: data?.features.removeBranding ?? false,
        platformName: data?.platformName ?? "Cirella",
        referralCode: creator.referralCode,
        pages: pages.map((p) => ({ id: p.id, title: p.title, slug: p.slug, state: sitePageState(p) })),
        linkTargets,
        oracleDecks,
        lang,
        texts: lang === "es" ? undefined : await canvaTexts(creator.id, lang, draft),
        // En ES: si ya escribió textos en alemán, el aviso de cambiarlos en DE (si cambia aquí el español, se pierden).
        germanTexts: lang === "es" && (await prisma.textTranslation.count({ where: { creatorId: creator.id, manual: { has: "de" } } })) > 0,
      }}
    />
  );
}

/** Los textos de lo de dentro en alemán o en inglés, como se verán (para escribir encima su traducción). */
async function areaTextsIn(creatorId: string, lang: "de" | "en", texts: AreaDesign["texts"]): Promise<AreaDesign["texts"]> {
  const keys = Object.keys(AREA_TEXTS) as AreaTextKey[];
  const source = (k: AreaTextKey) => texts[k]?.trim() || AREA_TEXTS[k].def;
  const map = await canvaTextMap(creatorId, lang, keys.map(source));
  const t = makeT(lang);
  return Object.fromEntries(keys.map((k) => [k, map[source(k)] ?? t(source(k))]));
}
