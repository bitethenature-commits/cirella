import { PrismaClient } from "@prisma/client";
import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Portada nueva de la web personal de Cirella (iPhone 13):
 *   · el orden de la portada y los accesos (tres burbujas en una fila, también en el móvil);
 *   · «Actualidades»: se llenan solas con lo nuevo de la web; las direcciones antiguas de «Novedades» llevan a ellas;
 *   · Portal de Noticias: bloqueado (nada secreto en la página), «Suscribirme» → email → «Confirmar y
 *     entrar» → desbloqueado con su cuenta;
 *   · las ofertas con su precio tachado, en la ficha y en la solicitud (la web no cobra: lib/requests.ts);
 *   · /courses por método y /membership con los tres niveles;
 *   · una miembro de «Luna completa» lee las publicaciones de «Esencia» (nivel de abajo).
 * Deja los datos de demostración como estaban.
 */

const PERSONAL = `http://localhost:${process.env.E2E_PERSONAL_PORT ?? 3101}`;
test.use({ baseURL: PERSONAL });

const prisma = new PrismaClient();
const TAG = `e2e-portada-${Date.now()}`;
const MADRID = "Europe/Madrid";

test.afterAll(async () => {
  const users = (await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } })).map((u) => u.id);
  const orders = (await prisma.order.findMany({ where: { buyerEmail: { startsWith: TAG } }, select: { id: true } })).map((o) => o.id);
  const customers = (await prisma.customer.findMany({ where: { userId: { in: users } }, select: { id: true } })).map((c) => c.id);
  await prisma.$transaction([
    prisma.emailMessage.deleteMany({ where: { to: { startsWith: TAG } } }),
    prisma.loginToken.deleteMany({ where: { email: { startsWith: TAG } } }),
    prisma.subscriber.deleteMany({ where: { email: { startsWith: TAG } } }),
    prisma.session.deleteMany({ where: { userId: { in: users } } }),
    prisma.access.deleteMany({ where: { userId: { in: users } } }),
    prisma.subscription.deleteMany({ where: { userId: { in: users } } }),
    prisma.transaction.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.paymentEvent.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.orderLink.deleteMany({ where: { orderId: { in: orders } } }),
    prisma.order.deleteMany({ where: { id: { in: orders } } }),
    prisma.outboxEvent.deleteMany({ where: { OR: customers.map((id) => ({ payload: { path: ["customerId"], equals: id } })) } }),
    prisma.customer.deleteMany({ where: { userId: { in: users } } }),
    prisma.user.deleteMany({ where: { id: { in: users } } }),
  ]);
  await prisma.$disconnect();
});

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", "demo1234");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

async function fresh(browser: Browser, baseURL = PERSONAL) {
  const ctx = await browser.newContext({ baseURL, timezoneId: MADRID });
  return { ctx, page: await ctx.newPage() };
}

/** Los desplegables de la portada (Actualidades, Portal, Ofertas, Gifts) empiezan cerrados: los abre su pestaña. */
async function openFold(page: Page, id: string) {
  await page.locator(`[data-fold-tab="${id}"]`).first().click();
  await expect(page.locator(`#${id}`)).toBeVisible();
  return page.locator(`#${id}`);
}

/** Enlace (por su texto) de un email guardado en el buzón de pruebas. */
const href = (html: string, label: string) => html.match(new RegExp(`<a href="([^"]+)"[^>]*>${label}</a>`))?.[1]?.replace(/&amp;/g, "&") ?? "";

test.describe.serial("Portada nueva", () => {
  test("el orden de la portada: presentación, accesos, desplegables, sobre mí, sistemas, lecturas, cursos y códigos", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Cirella", level: 1 })).toBeVisible();
    await expect(page.getByText("Astrología · Human Design · Gene Keys")).toBeVisible();
    await expect(page.getByText("Conócete. Compréndete. Transfórmate.")).toBeVisible();
    // Sin botones principales en la demo.
    await expect(page.locator("a.cp-link")).toHaveCount(0);
    await expect(page.getByText(/Empieza aquí/)).toHaveCount(0);
    // Sin bloques en la demo: ni «Cómo trabajo» ni el vídeo, el gráfico o la galería de antes.
    await expect(page.getByText("Cómo trabajo")).toHaveCount(0);
    await expect(page.getByText("Así son mis lecturas")).toHaveCount(0);
    // Actualidades, Portal, Ofertas y Gifts: pestañas que se despliegan, cerradas al llegar.
    await expect(page.locator("[data-fold-tab]")).toHaveCount(4);
    for (const id of ["actualidades", "portal", "ofertas", "gifts"]) await expect(page.locator(`#${id}`)).toBeHidden();

    const ids = ["desplegables", "sobre-mi", "sistemas", "lecturas", "cursos", "codigos"];
    const tops: number[] = [];
    for (const id of ids) {
      const box = await page.locator(`#${id}`).boundingBox();
      expect(box, `#${id} en la portada`).not.toBeNull();
      tops.push(box!.y);
    }
    const nav = page.getByRole("navigation", { name: "Accesos" });
    const navBox = await nav.boundingBox();
    expect(navBox!.y).toBeLessThan(tops[0]);
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);
    // Testimonios y preguntas frecuentes, después.
    const faq = await page.getByRole("heading", { name: "Preguntas frecuentes" }).boundingBox();
    expect(faq!.y).toBeGreaterThan(tops[tops.length - 1]);

    // «Sobre mí»: la tarjeta entera lleva a su página; los sistemas, a la suya.
    await expect(page.locator("#sobre-mi a").first()).toHaveAttribute("href", "/ana/p/aboutme");
    await expect(page.locator("#sobre-mi")).toContainText("Hola, soy Cirella");
    for (const name of ["Human Design", "Gene Keys", "Astrología", "Luna", "Mi energía"]) await expect(page.locator("#sistemas").getByRole("link", { name: new RegExp(name) })).toBeVisible();
    await page.locator("#sistemas").getByRole("link", { name: /Human Design/ }).click();
    await expect(page.getByRole("heading", { name: "Human Design", level: 1 })).toBeVisible();
  });

  test("accesos: tres burbujas con foto en una sola fila (también en el móvil)", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Accesos" });
    const links = nav.getByRole("link");
    await expect(links).toHaveCount(3);
    await expect(links.nth(0)).toHaveAccessibleName("1:1");
    await expect(links.nth(1)).toHaveAccessibleName("Cursos");
    await expect(links.nth(2)).toHaveAccessibleName("Hacerte miembro");
    await expect(links.nth(2)).toHaveAttribute("href", "/ana/membership");
    const ys = await Promise.all([0, 1, 2].map(async (i) => (await links.nth(i).locator("img").boundingBox())!.y));
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(2);
    const viewport = page.viewportSize()!;
    const last = await links.nth(2).boundingBox();
    expect(last!.x + last!.width).toBeLessThanOrEqual(viewport.width);
    await links.nth(1).click();
    await page.waitForURL("**/courses");
    await expect(page.getByRole("heading", { name: "Aprende a tu ritmo", level: 1 })).toBeVisible();
  });

  test("actualidades: se llenan solas con lo nuevo, lo más reciente arriba; las direcciones de antes llevan aquí", async ({ page }) => {
    await page.goto("/");
    // La pestaña dice cuántas novedades hay sin ver.
    await expect(page.locator('[data-fold-tab="actualidades"]')).toContainText(/novedades sin ver/);
    const section = await openFold(page, "actualidades");
    await expect(section.getByRole("heading", { name: "Actualidades" })).toBeVisible();
    const rows = section.locator("li");
    expect(await rows.count()).toBeGreaterThan(1);
    // Lo último que se ha subido a la web: los códigos de descuento de la demo (llevan a su sección).
    await expect(rows.first()).toContainText("Nuevo código de descuento");
    await expect(rows.first().getByRole("link")).toHaveAttribute("href", "#codigos");
    // Hay más: «Ver más novedades (N)».
    await expect(section.getByRole("button", { name: /Ver más novedades \(\d+\)/ })).toBeVisible();

    // Las direcciones de antes (la lista de «Novedades»/«Actualidades») llevan a la portada, a esta pestaña.
    for (const path of ["/news", "/ana/news", "/novedades"]) {
      await page.goto(path);
      expect(page.url(), path).toMatch(/\/(es\/?)?#actualidades$/);
    }
  });

  test("portal: bloqueado → suscribirse → confirmar desde el email → desbloqueado con su cuenta", async ({ browser }) => {
    const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
    const live = await prisma.portalItem.findFirstOrThrow({ where: { creatorId: ana.id, kind: "LIVE" } });
    const featured = await prisma.portalItem.findFirstOrThrow({ where: { creatorId: ana.id, featured: true } });
    const email = `${TAG}-nuria@example.com`;
    const { ctx, page } = await fresh(browser);
    await page.goto("/");
    const portal = page.locator("#portal");
    await openFold(page, "portal");
    await expect(portal.locator('[data-portal="locked"]')).toBeVisible();
    await expect(portal.getByText(/Suscríbete a mi newsletter para (ver el vídeo|escuchar el audio)/)).toBeVisible();
    // Nada bloqueado viaja en la página ni sale de la API sin desbloquear.
    const html = await page.content();
    expect(html).not.toContain(live.linkUrl!);
    expect(html).not.toContain("/api/portal/");
    const api = await (await page.request.get("/api/portal?u=ana")).json();
    expect([api.unlocked, api.items.length]).toEqual([false, 0]);
    expect((await page.request.get(`/api/portal/${featured.id}/0`)).status()).toBe(401);

    const form = page.locator("#portal-form");
    await form.getByLabel("Tu nombre").fill("Nuria");
    await form.getByLabel("Tu email").fill(email);
    // Sin la casilla de la newsletter no se envía (el navegador la exige).
    await form.getByRole("button", { name: /Suscribirme/ }).click();
    expect(await prisma.emailMessage.count({ where: { to: email } })).toBe(0);
    await form.getByLabel(/Quiero recibir la newsletter de Cirella/).check();
    await form.getByRole("button", { name: /Suscribirme/ }).click();
    await expect(form.getByText(/Te hemos enviado un enlace/)).toBeVisible();
    const mail = await prisma.emailMessage.findFirstOrThrow({ where: { to: email, template: "REGISTER" } });
    expect(mail.subject).toBe("Confirma tu suscripción y entra al Portal de Noticias");
    expect(await prisma.subscriber.findFirst({ where: { creatorId: ana.id, email } })).toBeNull();

    await page.goto(href(mail.html, "Confirmar y ver el portal"));
    await page.getByRole("button", { name: "Confirmar y entrar" }).click();
    // Vuelve a la portada, al Portal de Noticias (ya abierto o con su pestaña).
    await page.waitForURL((u) => u.searchParams.get("bienvenida") === "1");
    if (await page.locator("#portal").isHidden()) await openFold(page, "portal");
    await expect(page.locator('#portal [data-portal="unlocked"]')).toBeVisible();
    const sub = await prisma.subscriber.findFirstOrThrow({ where: { creatorId: ana.id, email } });
    expect([sub.status, sub.source]).toEqual(["CONFIRMED", "FORM"]);
    expect(sub.consentText).toContain("newsletter de Cirella");
    // Ya lo ve todo: el archivo privado y el enlace del directo.
    // La principal se ve entera; las demás, en la lista de «Noticias»: el directo se abre y lleva su enlace.
    await page.locator("#portal").getByRole("button", { name: /Ver más noticias/ }).click();
    await expect(page.locator(`#portal a[href="/#portal/${live.id}"]`).first()).toBeVisible();
    // Su página (/portal/<id>): con la suscripción, el botón para entrar al directo.
    await page.goto(`/portal/${live.id}`);
    await expect(page.getByRole("link", { name: "Entrar al directo" }).first()).toHaveAttribute("href", live.linkUrl!);
    const media = await page.request.get(`/api/portal/${featured.id}/0`);
    expect(media.status()).toBe(200);
    expect(media.headers()["content-type"]).toMatch(/^(video|audio)\//);
    expect((await (await page.request.get("/api/portal?u=ana")).json()).unlocked).toBe(true);
    // En la portada también, sin volver a escribir nada.
    await page.goto("/");
    await openFold(page, "portal");
    await expect(page.locator('#portal [data-portal="unlocked"]')).toBeVisible();
    await ctx.close();
  });

  test("ofertas: el precio de oferta tachado, en la ficha y en la solicitud (aquí no se cobra)", async ({ browser }) => {
    const { ctx, page } = await fresh(browser);
    await page.goto("/");
    const offers = await openFold(page, "ofertas");
    await expect(offers.getByRole("heading", { name: "Ofertas" })).toBeVisible();
    // La primera, la membresía: el precio de oferta es el del primer pago.
    const plena = offers.locator("li").first();
    await expect(plena).toContainText("Plena");
    await expect(plena.locator("s")).toContainText("22");
    await expect(plena).toContainText("11");
    await offers.getByRole("button", { name: /Ver más ofertas/ }).click();
    const card = offers.locator("li", { hasText: "Early Bird" });
    await expect(card.locator("s")).toContainText("99");
    await expect(card).toContainText("69");
    await card.getByRole("link").click();
    await page.waitForURL("**/courses/human-design-basics");
    await expect(page.locator("[data-price]").first()).toContainText("69");
    await expect(page.locator("[data-price] s").first()).toContainText("99");
    // Se pide con una carta: el precio de oferta va en la solicitud, sin pagar nada aquí.
    await page.goto("/courses/human-design-basics/request");
    await expect(page.locator("s").filter({ hasText: "99" }).first()).toBeVisible();
    await expect(page.getByText(/69\s€/).first()).toBeVisible();
    await expect(page.getByPlaceholder("Número de tarjeta")).toHaveCount(0);
    await ctx.close();
  });

  test("/courses agrupa los cursos por método", async ({ browser }) => {
    const { ctx, page } = await fresh(browser);
    await page.goto("/courses");
    await expect(page.getByRole("heading", { name: "Aprende a tu ritmo", level: 1 })).toBeVisible();
    // Un grupo por método y, para los cursos de varios, uno con la combinación.
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Astrología", "Human Design", "Gene Keys", "Luna", "Mi energía", "Especiales", "Astrología + Mi energía", "Human Design + Gene Keys"]);
    await expect(page.locator('[data-course-group="HUMAN_DESIGN"]')).toContainText("Human Design desde cero");
    await expect(page.locator('[data-course-group="MI_ENERGIA"]')).toContainText("Conócete a través de tu energía");
    await expect(page.locator('[data-course-group="ESPECIAL"]')).toContainText("Especial: tu año lunar");
    await expect(page.locator('[data-course-group="ASTROLOGIA"]')).toContainText("Mini-curso: tu carta natal en 3 pasos");
    // La portada lleva a esta página (hay más de un curso).
    await page.goto("/");
    await expect(page.locator("#cursos").getByRole("link", { name: /Ver todos los cursos/ })).toHaveAttribute("href", "/courses");
    await ctx.close();
  });

  test("/membership: tres niveles de menos a más, cada uno con todo lo del anterior", async ({ browser }) => {
    const { ctx, page } = await fresh(browser);
    await page.goto("/membership");
    await expect(page.getByRole("heading", { name: "Elige cómo quieres acompañarte" })).toBeVisible();
    // La página de siempre o, cuando la dueña ya ha abierto el editor, su versión editable (bloque «Niveles de la
    // comunidad»): las dos con los mismos tres niveles.
    const tiers = page.locator("main");
    const names = ["Esencia", "Plena", "Luna completa"];
    await expect(tiers.getByRole("heading", { level: 2 }).filter({ hasText: /^(Esencia|Plena|Luna completa)$/ })).toHaveText(names);
    await expect(tiers).toContainText("11 €");
    await expect(tiers).toContainText("Un texto energético cada semana");
    await expect(tiers).toContainText("Todo lo de Esencia");
    await expect(tiers.locator("s")).toContainText("22");
    await expect(tiers).toContainText("Todo lo de Plena");
    await expect(tiers).toContainText("33 €");
    await expect(tiers).toContainText("Próximos círculos");
    // Cada uno se pide con una solicitud (la web no cobra).
    const join = tiers.getByRole("link", { name: /^Escríbeme para unirte/ });
    expect(await join.evaluateAll((els) => els.map((e) => e.getAttribute("href")))).toEqual(["/membership/essence/request", "/membership/full/request", "/membership/full-moon/request"]);
    // Lado a lado en un ordenador.
    await page.setViewportSize({ width: 1280, height: 900 });
    // (El de en medio lleva encima «La más elegida»: se mira que vayan uno al lado del otro, de izquierda a derecha.)
    const boxes = await Promise.all(names.map(async (name) => (await tiers.getByRole("heading", { level: 2, name, exact: true }).boundingBox())!));
    expect(boxes[0].x).toBeLessThan(boxes[1].x);
    expect(boxes[1].x).toBeLessThan(boxes[2].x);
    expect(Math.max(...boxes.map((b) => b.y)) - Math.min(...boxes.map((b) => b.y))).toBeLessThan(100);
    await join.first().click();
    await page.waitForURL("**/membership/essence/request");
    await ctx.close();
  });

  test("una miembro de «Luna completa» lee las publicaciones de «Esencia», el nivel de abajo", async ({ page }) => {
    const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
    const esencia = await prisma.product.findFirstOrThrow({ where: { creatorId: ana.id, slug: "essence" } });
    const post = await prisma.membershipPost.findFirstOrThrow({ where: { productId: esencia.id, status: "PUBLISHED", publishedAt: { lte: new Date() } }, orderBy: { publishedAt: "desc" } });
    await login(page, "laura@example.com");
    await page.goto("/area/membership");
    // Sus tres niveles: los de abajo, incluidos en el suyo.
    for (const name of ["Esencia", "Plena"]) await expect(page.getByRole("link", { name: `Entrar en ${name}` })).toContainText("Acceso incluido");
    await expect(page.getByRole("link", { name: "Entrar en Luna completa" })).toBeVisible();
    await page.getByRole("link", { name: "Entrar en Esencia" }).click();
    await page.waitForURL("**/area/membership/essence");
    await expect(page.getByRole("heading", { name: "Esencia", level: 1 })).toBeVisible();
    await page.getByRole("link", { name: post.title }).first().click();
    await page.waitForURL((u) => u.pathname.includes(post.id));
    await expect(page.getByRole("heading", { name: post.title })).toBeVisible();
    const postUrl = new URL(page.url()).pathname;

    // Sin ese nivel (una alumna sin membresía), no.
    const other = await prisma.user.create({ data: { email: `${TAG}-sin@example.com`, name: "Sin nivel", passwordHash: await (await import("bcryptjs")).hash("demo1234", 10), emailVerifiedAt: new Date() } });
    await prisma.customer.create({ data: { creatorId: ana.id, userId: other.id, email: other.email, name: other.name } });
    await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
    await login(page, other.email);
    await page.goto(postUrl);
    await expect(page.getByRole("heading", { name: post.title })).toHaveCount(0);
  });
});
