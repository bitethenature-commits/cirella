import { Prisma, PrismaClient } from "@prisma/client";
import { COMO_TRABAJO, withHomeBlocks } from "./home-blocks";
import { expect, test, type Page } from "@playwright/test";

/**
 * Modo personal · contenido de la portada (servidor en modo personal, puerto 3101, web de Cirella):
 *   · «Actualidades» se llena sola (lib/web-news.ts): lo nuevo de la web (un curso, un código…) sale arriba
 *     con su enlace; las publicaciones escritas a mano ya no salen en la web;
 *   · bloques: la demo no trae ninguno; con uno de texto puesto por la prueba, su título, su texto y su
 *     botón a una web de fuera;
 *   · «Códigos de descuento»: «Copiar código» (aviso «Copiado» y portapapeles) e «Ir a la tienda»,
 *     los dos registrados por /api/track; los caducados y los ocultos no se ven;
 *   · sin «Powered by», «IVA incluido» ni condiciones de venta en el pie;
 *   · panel: crear, caducar y ocultar un código desde el editor de la página (/panel/codigos).
 * Deja los datos de demostración como estaban.
 */

const PERSONAL = process.env.E2E_PERSONAL_URL ?? `http://localhost:${process.env.E2E_PERSONAL_PORT ?? 3101}`;
test.use({ baseURL: PERSONAL });

const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const CODE = `E2E${stamp}`;
const COURSE_SLUG = `curso-nuevo-${stamp}`;
const COURSE_TITLE = `Curso nuevo ${stamp}`;

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** Espera la respuesta de /api/track a un evento de ese tipo (así se sabe qué contestó el servidor). */
function trackResponse(page: Page, type: string) {
  return page.waitForResponse(
    (r) => r.url().endsWith("/api/track") && r.request().method() === "POST" && (r.request().postData() ?? "").includes(`"type":"${type}"`),
  );
}

/** Abre un desplegable de la portada («Actualidades», «Portal de Noticias»…): sus pestañas lo abren y lo cierran. */
async function openFold(page: Page, id: string) {
  await page.locator(`[data-fold-tab="${id}"]`).first().click();
  await expect(page.locator(`#${id}`)).toBeVisible();
  return page.locator(`#${id}`);
}

/** Desde cuándo cuentan los eventos de códigos de esta prueba (se borran al acabar). */
let trackSince: Date | null = null;
/** La portada publicada de Cirella antes de añadirle el bloque de prueba (afterAll la deja como estaba). */
let publishedBefore: { value: Prisma.JsonValue } | null = null;

/** Publica en la portada el bloque de texto «Cómo trabajo» (la demo no trae bloques). */
async function addTextBlock() {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" }, select: { id: true, pageDraft: true, pagePublished: true } });
  publishedBefore ??= { value: ana.pagePublished };
  await prisma.creator.update({ where: { id: ana.id }, data: { pagePublished: withHomeBlocks(ana.pagePublished ?? ana.pageDraft, [COMO_TRABAJO]) } });
}

test.afterAll(async () => {
  // Por si una prueba falló a medias: nada de lo creado aquí se queda en la demo.
  const ana = await prisma.creator.findUnique({ where: { username: "ana" }, select: { id: true } });
  if (ana) {
    if (publishedBefore)
      await prisma.creator.update({ where: { id: ana.id }, data: { pagePublished: publishedBefore.value === null ? Prisma.DbNull : (publishedBefore.value as Prisma.InputJsonValue) } });
    await prisma.product.deleteMany({ where: { creatorId: ana.id, slug: COURSE_SLUG } });
    await prisma.discountCode.deleteMany({ where: { creatorId: ana.id, code: CODE } });
    if (trackSince)
      await prisma.analyticsEvent.deleteMany({ where: { creatorId: ana.id, type: { in: ["CODE_COPY", "CODE_CLICK"] }, createdAt: { gte: trackSince } } });
  }
  await prisma.$disconnect();
});

test.describe.serial("Modo personal · contenido", () => {
  test("la portada: actualidades, códigos y bloques; sin «Powered by», IVA ni condiciones de venta", async ({ page }) => {
    await page.goto("/");
    const news = await openFold(page, "actualidades");
    await expect(news.getByRole("heading", { name: "Actualidades" })).toBeVisible();
    // Los códigos nuevos salen solos y llevan a su sección.
    await expect(news.getByRole("link", { name: /Nuevo código de descuento.*Velas Alba/ })).toHaveAttribute("href", "#codigos");

    const codes = page.locator("#codigos");
    await expect(codes.getByText("CIRELLA15")).toBeVisible();

    // La demo no trae bloques: «Cómo trabajo» no sale en la portada.
    await expect(page.getByText("Cómo trabajo")).toHaveCount(0);

    // Con un bloque de texto: su título, su texto y su botón a una web de fuera (en otra pestaña).
    await addTextBlock();
    await page.reload();
    // Los bloques ya no van en una sección propia: cada uno va en su sitio entre las secciones (homeLayout).
    const blocks = page.locator("main");
    await expect(blocks.getByRole("heading", { name: "Cómo trabajo" })).toBeVisible();
    await expect(blocks.getByText(/Cada lectura parte de tu carta natal/)).toBeVisible();
    const blockButton = blocks.getByRole("link", { name: /Ver mi agenda/ });
    await expect(blockButton).toHaveAttribute("href", "https://calendly.com/cirella");
    await expect(blockButton).toHaveAttribute("target", "_blank");
    await expect(blockButton).toHaveAttribute("rel", "noopener noreferrer");

    const text = await page.locator("body").innerText();
    expect(text).not.toContain("Powered by");
    expect(text).not.toContain("IVA incluido");
    // Sin condiciones de venta en el pie: aquí no se cobra nada.
    const footer = page.getByRole("navigation", { name: "Información legal" });
    await expect(footer.getByRole("link", { name: "Privacidad" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Condiciones" })).toHaveCount(0);
  });

  test("actualidades se llenan solas: un curso nuevo sale arriba con su ficha; lo escrito a mano no sale", async ({ page }) => {
    const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" }, select: { id: true } });
    const course = await prisma.product.create({
      data: { creatorId: ana.id, type: "COURSE", slug: COURSE_SLUG, title: COURSE_TITLE, priceCents: 3900, status: "PUBLISHED", accessMode: "PAID", sortOrder: 99 },
    });
    const mod = await prisma.courseModule.create({ data: { creatorId: ana.id, productId: course.id, title: "Módulo", sortOrder: 0 } });
    await prisma.lesson.create({ data: { creatorId: ana.id, productId: course.id, moduleId: mod.id, title: "Lección 1", kind: "TEXT", body: "Hola.", published: true } });

    await page.goto("/");
    const news = await openFold(page, "actualidades");
    const first = news.locator("li").first();
    await expect(first).toContainText(COURSE_TITLE);
    await expect(first.getByRole("link")).toHaveAttribute("href", `/courses/${COURSE_SLUG}`);

    // Las publicaciones escritas a mano (las de antes) ya no tienen página.
    expect((await page.request.get("/ana/news/october-eclipse")).status()).toBe(404);
  });

  test("copiar un código: «Copiado», al portapapeles y medido; «Ir a la tienda» también se mide", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: PERSONAL });
    // La tienda es de fuera: no salimos a internet.
    await context.route("https://example.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Tienda</h1>" }));
    const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" }, select: { id: true } });
    // Sin duplicados en 30 minutos (lib/limits.ts): se olvidan los de antes para que esta vez cuente.
    // Las claves llevan hash, así que se borran por el prefijo (solo en la BD local de e2e).
    await prisma.rateLimit.deleteMany({ where: { key: { startsWith: "track:" } } });
    const since = new Date();
    trackSince ??= since;
    const recorded = (type: string, codeId: string) =>
      prisma.analyticsEvent.count({ where: { creatorId: ana.id, type, productId: codeId, createdAt: { gte: since } } });
    await page.goto("/");
    const card = page.getByRole("article", { name: "Código de descuento de Velas Alba" });
    await card.scrollIntoViewIfNeeded();

    const copied = trackResponse(page, "CODE_COPY");
    await card.getByRole("button", { name: "Copiar código CIRELLA15" }).click();
    await expect(card.getByRole("button", { name: /Copiado/ })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("CIRELLA15");
    const copyRes = await copied;
    expect(copyRes.status()).toBe(204);
    const copyBody = JSON.parse(copyRes.request().postData() ?? "{}");
    expect(copyBody.codeId).toBeTruthy();
    expect(copyBody.productId).toBeUndefined();
    // El servidor lo ha guardado de verdad, con el código como objeto del evento.
    expect(await recorded("CODE_COPY", copyBody.codeId)).toBe(1);

    const shop = card.getByRole("link", { name: /Ir a la tienda/ });
    await expect(shop).toHaveAttribute("href", "https://example.com/velas-alba");
    await expect(shop).toHaveAttribute("rel", /noopener/);
    await expect(shop).toHaveAttribute("rel", /sponsored/);
    const clicked = trackResponse(page, "CODE_CLICK");
    const popup = page.waitForEvent("popup");
    await shop.click();
    const clickRes = await clicked;
    await (await popup).close();
    expect(clickRes.status()).toBe(204);
    expect(JSON.parse(clickRes.request().postData() ?? "{}").codeId).toBe(copyBody.codeId);
    expect(await recorded("CODE_CLICK", copyBody.codeId)).toBe(1);

    // /api/track solo acepta códigos de esa creadora.
    const bad = await page.request.post("/api/track", { data: { creatorId: ana.id, type: "CODE_COPY", codeId: "no-existe" } });
    expect(bad.status()).toBe(400);
    const signup = await page.request.post("/api/track", { data: { creatorId: ana.id, type: "SIGNUP" } });
    expect(signup.status()).toBe(400);
  });

  test("panel: un código caducado no se ve; sin caducidad sí; oculto no", async ({ page }) => {
    await demoLogin(page, "Cirella");
    // Los códigos se editan en el editor de la página, en su ventana (/panel/codigos lleva ahí).
    await page.goto("/panel/codigos");
    await page.waitForURL("**/panel/pagina?ver=codigos");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Códigos de descuento")).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Velas Alba CIRELLA15 · Visible/ })).toBeVisible();
    await dialog.getByRole("button", { name: "Añadir código" }).click();

    const yesterday = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    await dialog.getByLabel("Marca").fill("Marca de prueba");
    await dialog.getByLabel("Código", { exact: true }).fill(CODE);
    await dialog.getByLabel("Enlace a la tienda").fill("http://example.com/prueba");
    await dialog.getByLabel(/Válido hasta/).fill(yesterday);
    await dialog.getByRole("button", { name: "Añadir código" }).click();
    await expect(dialog.getByText("El enlace de la tienda debe empezar por https://")).toBeVisible();
    await dialog.getByLabel("Enlace a la tienda").fill("https://example.com/prueba");
    await dialog.getByRole("button", { name: "Añadir código" }).click();
    const saved = () => prisma.discountCode.findFirst({ where: { code: CODE } });
    await expect.poll(async () => (await saved())?.id ?? null).not.toBeNull();

    // Ya caducado al crearlo: no se ve.
    await page.goto("/");
    await expect(page.getByText(CODE)).toHaveCount(0);

    // Sin caducidad: se ve.
    await prisma.discountCode.update({ where: { id: (await saved())!.id }, data: { expiresAt: null } });
    await page.goto("/");
    await expect(page.locator("#codigos").getByText(CODE)).toBeVisible();

    // Oculto desde el panel: tampoco se ve.
    await page.goto("/panel/codigos");
    const row = page.getByRole("dialog").getByRole("button", { name: new RegExp(`Marca de prueba ${CODE}`) });
    await expect(row).toBeVisible();
    // Sus botones (Subir, Bajar, Ocultar, Cambiar) van junto a su nombre.
    const ocultar = page.getByRole("button", { name: "Ocultar" });
    // El elemento más pequeño que lleva su nombre y un «Ocultar» (el último de la lista, en orden del documento).
    await page.getByRole("dialog").locator("li, div").filter({ has: page.getByRole("button", { name: new RegExp(`Marca de prueba ${CODE}`) }) }).filter({ has: ocultar }).last().getByRole("button", { name: "Ocultar" }).click();
    await expect.poll(async () => (await saved())?.active).toBe(false);
    await page.goto("/");
    await expect(page.getByText(CODE)).toHaveCount(0);
  });
});
