import { PrismaClient, type Prisma } from "@prisma/client";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { mp4 } from "../scripts/fixtures/iso-media";
import { COMO_TRABAJO, mediaBlocks, withHomeBlocks } from "./home-blocks";

/**
 * Editor de la página y páginas extra (servidor en modo personal, puerto 3101, web de Cirella; y la plataforma en el
 * 3100). El editor es un lienzo (un iframe en /panel/pagina) que se guarda y se publica solo; las ventanas de vídeo e
 * imagen van fuera:
 *   · la portada con bloques de prueba (la demo no trae ninguno; e2e/home-blocks.ts): su vídeo subido (302 firmado y
 *     Range → 206), su gráfico y su galería; «Sobre mí» en el pie y en /aboutme; la de borrador da 404;
 *   · «Nueva página» desde el móvil: negrita, imagen de Canva (1080×1920 con sus medidas y srcset), /<slug> y
 *     /ana/p/<slug> con canonical a la raíz;
 *   · direcciones (query de Instagram, otras usuarias, mayúsculas, la dueña) y el sitemap; borrarla → 404;
 *   · un bloque de vídeo de YouTube que no carga nada de fuera hasta pulsar ▶; un enlace de Instagram no vale y un
 *     vídeo HEVC subido enseña su duración y el aviso;
 *   · plataforma: /ana/p/<slug>, sin alias en la raíz, sin «Subir vídeo» y el vídeo subido se rechaza.
 * Deja los datos de demostración como estaban.
 */

const PERSONAL = process.env.E2E_PERSONAL_URL ?? `http://localhost:${process.env.E2E_PERSONAL_PORT ?? 3101}`;
const PLATFORM = process.env.E2E_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`;
test.use({ baseURL: PERSONAL });

const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const TITLE = `Mi historia ${stamp}`;
const SLUG = `mi-historia-${stamp}`;

async function demoLogin(page: Page, label: string, base = PERSONAL) {
  await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
  await page.goto(`${base}/login`);
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

async function canvaPng() {
  return sharp({ create: { width: 1080, height: 1920, channels: 3, background: "#d8c4ef" } }).png().toBuffer();
}

/** El lienzo del editor (un iframe en la misma página). */
const canvas = (page: Page) => page.frameLocator("main iframe");

/** Pulsa algo del lienzo (en el móvil, los bordes del panel quedan por encima: se pulsa directamente). */
const tap = (l: Locator) => l.dispatchEvent("click");

/** Añade una sección al final de la página del lienzo (Texto, Imagen, Vídeo…). */
async function addSection(page: Page, item: string) {
  await tap(canvas(page).getByRole("button", { name: "Añadir una sección aquí" }).last());
  await tap(canvas(page).getByRole("menuitem", { name: item, exact: true }));
}

/** Espera a que el editor diga «Guardado» (o «Publicado»): se guarda solo al rato de cambiar algo. */
async function saved(page: Page) {
  await expect(page.locator("main [role=status]").filter({ hasText: /Guardad|Publicad/ }).or(page.locator("main [role=status]:has(svg.text-emerald-500)")).first()).toBeAttached({ timeout: 30_000 });
}

/** Crea una página nueva desde «Nueva página» y abre su lienzo. */
async function newPage(page: Page, title: string, template = "En blanco") {
  await page.goto("/panel/paginas/nueva");
  await page.getByText(template, { exact: true }).click();
  await page.getByLabel("Título").fill(title);
  await page.getByRole("button", { name: "Crear página" }).click();
  await page.waitForURL(/\/panel\/pagina\?pagina=/);
  await expect(canvas(page).getByRole("heading", { name: title, level: 1 })).toBeVisible();
}

let anaId = "";
let homeBefore: { pageDraft: Prisma.JsonValue; pagePublished: Prisma.JsonValue } | null = null;

test.beforeAll(async () => {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  anaId = ana.id;
  homeBefore = { pageDraft: ana.pageDraft, pagePublished: ana.pagePublished };
  // La demo no trae bloques en la portada: estas pruebas ponen los suyos (texto, vídeo subido,
  // gráfico y galería) en el borrador, que es lo que se publica desde el editor, y en lo publicado.
  // afterAll lo deja como estaba.
  const blocks = [COMO_TRABAJO, ...(await mediaBlocks(prisma, anaId))];
  await prisma.creator.update({ where: { id: anaId }, data: { pageDraft: withHomeBlocks(ana.pageDraft, blocks), pagePublished: withHomeBlocks(ana.pagePublished ?? ana.pageDraft, blocks) } });
});

test.afterAll(async () => {
  await prisma.sitePage.deleteMany({ where: { creatorId: anaId, slug: { contains: stamp } } });
  if (homeBefore)
    await prisma.creator.update({
      where: { id: anaId },
      data: { pageDraft: homeBefore.pageDraft as Prisma.InputJsonValue, pagePublished: homeBefore.pagePublished as Prisma.InputJsonValue },
    });
  await prisma.$disconnect();
});

test.describe.serial("Editor de la página y páginas extra", () => {
  test("portada con bloques: vídeo subido, gráfico, galería y «Sobre mí» en el pie", async ({ page, request }) => {
    await page.goto("/");
    // Los bloques ya no van en una sección propia: cada uno en su sitio de la portada.
    const blocks = page.locator("main");
    await expect(blocks.getByRole("heading", { name: "Cómo trabajo" })).toBeVisible();

    const video = blocks.locator('[data-block="video"] video').first();
    await expect(video).toHaveAttribute("playsinline", "");
    await expect(video).toHaveAttribute("poster", /^\/media\//);
    await expect(video).toHaveAttribute("preload", "none");
    expect(await video.getAttribute("autoplay")).toBeNull();
    const src = (await video.getAttribute("src")) ?? "";
    expect(src).toMatch(/^\/media\/video\/[a-z0-9]+\/[a-f0-9]{24}\.mp4$/);
    const redirect = await request.get(src, { maxRedirects: 0 });
    expect(redirect.status()).toBe(302);
    const location = redirect.headers()["location"] ?? "";
    expect(location).toContain("/api/storage/local");
    expect(redirect.headers()["cache-control"]).toContain("max-age=600");
    const range = await request.get(location, { headers: { Range: "bytes=0-1" } });
    expect(range.status()).toBe(206);
    expect((await request.get("/media/video/abc/../../private/x.mp4", { maxRedirects: 0 })).status()).toBe(404);

    // El gráfico: sus medidas reales, srcset y carga diferida; se amplía.
    const graphic = blocks.locator('[data-block="image"] img').first();
    await expect(graphic).toHaveAttribute("width", "1200");
    await expect(graphic).toHaveAttribute("loading", "lazy");
    await expect(graphic).toHaveAttribute("srcset", /-w400\.webp 400w/);
    await expect(blocks.locator('[data-block="gallery"] button[aria-label^="Ampliar imagen"]')).toHaveCount(3);

    const nav = page.getByRole("navigation", { name: "Páginas" });
    await expect(nav.getByRole("link", { name: "Sobre mí" })).toHaveAttribute("href", "/aboutme");
    await expect(nav.getByRole("link", { name: "Preguntas frecuentes" })).toHaveCount(0);

    await page.goto("/aboutme");
    await expect(page.getByRole("heading", { name: "Sobre mí", level: 1 })).toBeVisible();
    await expect(page.locator("main strong", { hasText: "8 años" })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`^${PERSONAL}(/es)?/aboutme$`));
    expect((await request.get("/preguntas-frecuentes")).status()).toBe(404);
  });

  test("nueva página desde el iPhone: negrita, gráfico de Canva y se publica sola", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await newPage(page, TITLE);
    const c = canvas(page);
    // Un texto con negrita.
    await addSection(page, "Texto");
    const text = c.getByRole("textbox", { name: "Texto del bloque" }).last();
    await text.fill(`Soy **astróloga ${stamp}** desde hace 8 años.`);
    await text.evaluate((el) => (el as HTMLElement).blur());
    // Una imagen de Canva (1080×1920), en la ventana de la imagen.
    await addSection(page, "Imagen");
    await tap(c.getByRole("button", { name: "Añade la imagen" }).last());
    const dialog = page.getByRole("dialog", { name: "Imagen" });
    const chooser = page.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "Subir imagen" }).click();
    await (await chooser).setFiles({ name: "canva.png", mimeType: "image/png", buffer: await canvaPng() });
    // Su descripción (para quien no la ve).
    await dialog.getByRole("textbox", { name: "Descripción de la imagen" }).fill("Mi carta natal en una historia");
    await dialog.getByRole("button", { name: "Listo" }).click();
    await saved(page);
    // En el iPhone, sin scroll lateral.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

    const row = () => prisma.sitePage.findFirst({ where: { creatorId: anaId, slug: SLUG } });
    await expect.poll(async () => JSON.stringify((await row())?.published ?? null), { timeout: 30_000 }).toContain(`astróloga ${stamp}`);
    await expect.poll(async () => JSON.stringify((await row())?.published ?? null), { timeout: 30_000 }).toContain("Mi carta natal en una historia");

    await page.goto(`/${SLUG}`);
    await expect(page.getByRole("heading", { name: TITLE, level: 1 })).toBeVisible();
    await expect(page.locator("main strong", { hasText: `astróloga ${stamp}` })).toBeVisible();
    const img = page.locator('main img[alt="Mi carta natal en una historia"]').first();
    await expect(img).toHaveAttribute("width", "1080");
    await expect(img).toHaveAttribute("height", "1920");
    await expect(img).toHaveAttribute("srcset", /-w400\.webp 400w/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`^${PERSONAL}(/es)?/${SLUG}$`));
    await page.goto(`/ana/p/${SLUG}`);
    await expect(page.getByRole("heading", { name: TITLE, level: 1 })).toBeVisible();
  });

  test("direcciones y sitemap; borrarla desde «Mis páginas» la quita", async ({ page, request }) => {
    expect((await request.get(`/${SLUG}?utm_source=instagram`)).status()).toBe(200);
    expect((await request.get("/no-existe-esta")).status()).toBe(404);
    expect((await request.get("/maria")).status()).toBe(404);
    expect((await request.get("/maria/therapeutic-yoga")).status()).toBe(404);
    expect((await request.get(`/${SLUG.toUpperCase()}`)).status()).toBe(404);
    const owner = await request.get("/ana", { maxRedirects: 0 });
    expect([307, 308]).toContain(owner.status());
    expect(await (await request.get("/sitemap.xml")).text()).toContain(`${PERSONAL}/${SLUG}</loc>`);

    await demoLogin(page, "Cirella");
    await page.goto(`/panel/pagina?pagina=${SLUG}`);
    await page.getByRole("button", { name: /^Mis páginas:/ }).click();
    await page.getByRole("button", { name: `Borrar «${TITLE}»` }).click();
    const confirm = page.getByRole("dialog", { name: "Confirmar" });
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button").last().click();
    await expect.poll(async () => prisma.sitePage.count({ where: { creatorId: anaId, slug: SLUG } })).toBe(0);
    expect((await request.get(`/${SLUG}`)).status()).toBe(404);
    expect((await request.get(`/ana/p/${SLUG}`)).status()).toBe(404);
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).not.toContain(`/${SLUG}</loc>`);
    expect(sitemap).toContain(`${PERSONAL}/aboutme</loc>`);
  });

  test("vídeo: YouTube no carga nada hasta pulsar ▶, Instagram no vale y un HEVC subido avisa", async ({ page, context }) => {
    await context.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>YouTube</p>" }));
    const slug = `videos-${stamp}`;
    await demoLogin(page, "Cirella");
    await newPage(page, `Vídeos ${stamp}`);
    await addSection(page, "Vídeo");
    const card = page.getByRole("dialog", { name: "Vídeo" });
    await card.getByRole("radio", { name: "Enlace de YouTube o Vimeo" }).click();
    await card.getByLabel("Enlace del vídeo").fill("https://instagram.com/reel/abc");
    await expect(card.getByText(/no es de YouTube ni de Vimeo.*súbelo/)).toBeVisible();
    await card.getByLabel("Enlace del vídeo").fill("https://youtu.be/dQw4w9WgXcQ");
    await expect(card.getByText("Vídeo de YouTube")).toBeVisible();
    await card.getByLabel("Título del vídeo").fill(`Directo ${stamp}`);
    await card.getByRole("button", { name: "Listo" }).click();

    // Otro: un vídeo HEVC vertical del iPhone (que luego se quita).
    await addSection(page, "Vídeo");
    const upload = page.getByRole("dialog", { name: "Vídeo" });
    await upload.getByLabel("Elegir vídeo").setInputFiles({ name: "bienvenida.mov", mimeType: "video/quicktime", buffer: mp4({ codec: "hvc1", width: 1080, height: 1920, durationSec: 5, brand: "qt  " }) });
    await expect(upload.locator("[data-video-facts]")).toContainText("0:05 · vertical");
    await expect(upload.getByText("Formato del iPhone (HEVC).")).toBeVisible();
    await upload.getByRole("button", { name: "Listo" }).click();
    await tap(canvas(page).getByRole("button", { name: "Quitar «Vídeo» (se borra)" }).last());
    const confirm = page.getByRole("dialog", { name: "Confirmar" });
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button").last().click();
    await saved(page);
    await expect.poll(async () => JSON.stringify((await prisma.sitePage.findFirst({ where: { creatorId: anaId, slug } }))?.published ?? null), { timeout: 30_000 }).toContain("dQw4w9WgXcQ");

    await page.goto(`/${slug}`);
    const facade = page.getByRole("button", { name: `Reproducir: Directo ${stamp}` });
    await expect(facade).toBeVisible();
    await expect(page.locator("main iframe")).toHaveCount(0);
    await facade.click();
    await expect(page.locator("main iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?.*autoplay=1/);
  });

  test("plataforma: /ana/p/<slug>, sin alias en la raíz, sin «Subir vídeo» y el vídeo subido se rechaza", async ({ page }) => {
    await demoLogin(page, "Cirella", PLATFORM);
    const sign = await page.request.post(`${PLATFORM}/api/upload/sign`, { data: { purpose: "video", name: "x.mp4", contentType: "video/mp4", size: 1000 } });
    expect(sign.status()).toBe(400);
    expect((await sign.json()).error).toContain("enlace de YouTube o Vimeo");

    await page.goto(`${PLATFORM}/panel/paginas/nueva`);
    await page.getByText("En blanco", { exact: true }).click();
    await page.getByLabel("Título").fill(`Plataforma ${stamp}`);
    await page.getByRole("button", { name: "Crear página" }).click();
    await page.waitForURL(/\/panel\/pagina\?pagina=/);
    await addSection(page, "Vídeo");
    const card = page.getByRole("dialog", { name: "Vídeo" });
    await expect(card.getByRole("radio", { name: "Subir vídeo" })).toHaveCount(0);
    await expect(card.getByText("Sube el vídeo a YouTube o Vimeo y pega aquí el enlace.")).toBeVisible();
    await card.getByRole("button", { name: "Cerrar" }).click();
    await addSection(page, "Texto");
    const text = canvas(page).getByRole("textbox", { name: "Texto del bloque" }).last();
    await text.fill("Hola desde la plataforma");
    await text.evaluate((el) => (el as HTMLElement).blur());
    await saved(page);
    await expect.poll(async () => (await page.request.get(`${PLATFORM}/ana/p/plataforma-${stamp}`)).status(), { timeout: 30_000 }).toBe(200);
    expect((await page.request.get(`${PLATFORM}/plataforma-${stamp}`)).status()).toBe(404);
    await page.goto(`${PLATFORM}/ana/p/plataforma-${stamp}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`^${PLATFORM}(/es)?/ana/p/plataforma-${stamp}$`));
    await expect(page.getByText("Hola desde la plataforma")).toBeVisible();
  });
});
