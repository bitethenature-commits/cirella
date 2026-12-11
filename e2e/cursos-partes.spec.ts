import { rmSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { m4a, mp4 } from "../scripts/fixtures/iso-media";

/**
 * Lecciones por partes (web personal de Cirella en el 3101, tamaño iPhone; regresión en la plataforma, 3100).
 * El editor de lecciones es un lienzo (un iframe) que se guarda solo; las ventanas de subir y elegir van fuera:
 *   · la dueña crea una lección en el estudio de Cursos con texto, un .mov del iPhone, un .m4a de Zoom, el PDF de los
 *     materiales y una imagen; sube el vídeo arriba y la publica (las nuevas nacen en borrador);
 *   · dos pantallas a la vez: la segunda no pisa lo que guardó la primera;
 *   · la alumna (Laura) ve el vídeo arriba, el texto, el audio, el PDF y la imagen, y la lección cuenta como UN paso;
 *     «Mis archivos» enlaza cada material con su lección;
 *   · borrar un material usado pide confirmación y lo quita de la lección;
 *   · lista de lecciones plegable en el móvil;
 *   · plataforma: programa público sin nombres de archivo, PDF con «Descargar PDF», texto de antes igual que siempre
 *     y la estructura del estudio con cada lección enlazada a su editor.
 * Deja los datos de demostración como estaban.
 */

const PERSONAL = process.env.E2E_PERSONAL_URL ?? `http://localhost:${process.env.E2E_PERSONAL_PORT ?? 3101}`;
const PLATFORM = process.env.E2E_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`;

const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const TAG = `partes-${stamp}`;
const TITLE = `${TAG} Lección completa`;

async function demoLogin(page: Page, label: string, base = PERSONAL) {
  await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
  await page.goto(`${base}/login`);
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** El lienzo del editor de lecciones (un iframe en la misma página). */
const canvas = (page: Page) => page.frameLocator("main iframe");

/** Escribe en un texto del lienzo (contenteditable): lo vacía, escribe y sale (el lienzo lo toma al salir). */
async function typeIn(field: Locator, text: string) {
  await field.click();
  await field.press("ControlOrMeta+a");
  await field.press("Backspace");
  await field.pressSequentially(text);
  await field.evaluate((el) => (el as HTMLElement).blur());
}

/** Espera a que el lienzo diga «Guardado» (se guarda solo al rato de cambiar algo). */
async function saved(page: Page) {
  await expect(page.getByRole("status").filter({ has: page.locator("svg.text-emerald-500") }).first()).toBeVisible({ timeout: 30_000 });
}

/** Confirma la ventana de la propia página (components/ui/ask-confirm.ts) y devuelve lo que decía. */
async function accept(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Confirmar" });
  const text = await dialog.innerText();
  await dialog.getByRole("button").last().click();
  return text;
}

async function noHorizontalScroll(page: Page) {
  const width = await page.evaluate(() => document.scrollingElement!.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
}

let anaId = "";
let courseId = "";
let lauraId = "";
let lessonId = "";
const files = { video: "", audio: "", image: "", pdf: "" };

test.beforeAll(async () => {
  anaId = (await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } })).id;
  const course = await prisma.product.findFirstOrThrow({ where: { creatorId: anaId, slug: "know-your-energy" }, include: { files: true } });
  courseId = course.id;
  files.pdf = course.files.find((f) => f.name === "Cuaderno de trabajo.pdf")!.id;
  lauraId = (await prisma.user.findUniqueOrThrow({ where: { email: "laura@example.com" } })).id;
});

test.afterAll(async () => {
  const lessons = await prisma.lesson.findMany({ where: { creatorId: anaId, title: { startsWith: TAG } }, select: { id: true } });
  await prisma.lessonProgress.deleteMany({ where: { lessonId: { in: lessons.map((l) => l.id) } } });
  await prisma.lesson.deleteMany({ where: { id: { in: lessons.map((l) => l.id) } } });
  const uploaded = await prisma.productFile.findMany({ where: { creatorId: anaId, name: { startsWith: TAG } } });
  await prisma.productFile.deleteMany({ where: { id: { in: uploaded.map((f) => f.id) } } });
  for (const f of uploaded) if (f.storageKey) rmSync(path.join(process.cwd(), "storage", "private", f.storageKey), { force: true });
  await prisma.$disconnect();
});

test.describe.serial("Lecciones por partes · web personal (iPhone)", () => {
  test.use({ baseURL: PERSONAL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("la dueña crea una lección con texto, vídeo .mov, audio .m4a, PDF e imagen", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await page.goto(`/panel/cursos/${courseId}`);
    await page.getByRole("button", { name: /^Añadir lección a «/ }).first().click();
    await page.waitForURL(new RegExp(`/panel/cursos/${courseId}/lecciones/[^/?]+$`));
    lessonId = new URL(page.url()).pathname.split("/").pop()!;
    const c = canvas(page);
    await typeIn(c.locator("article h2 [contenteditable]"), TITLE);
    // Las lecciones nuevas nacen en borrador: se publica para que la vea Laura.
    await c.getByRole("radiogroup", { name: "Estado de la lección" }).getByRole("radio", { name: "Publicada" }).click();

    // Un texto.
    await c.getByRole("button", { name: "Texto", exact: true }).click();
    await typeIn(c.getByRole("textbox", { name: "Texto de la lección" }).last(), "Un párrafo de prueba para la lección.");

    // Lo demás se sube o se elige en una ventana fuera del lienzo.
    const pick = async (button: string, file: { name: string; mimeType: string; buffer: Buffer }) => {
      await c.getByRole("button", { name: button, exact: true }).click();
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("dialog").getByRole("button", { name: /Subir desde este dispositivo/ }).click();
      await (await chooser).setFiles(file);
      await expect(page.getByRole("status").filter({ hasText: /Subiendo/ })).toHaveCount(0, { timeout: 30_000 });
    };
    // Vídeo del iPhone (.mov) y audio de Zoom (.m4a).
    await pick("Vídeo", { name: `${TAG}-clase.mov`, mimeType: "video/quicktime", buffer: mp4({ codec: "avc1", width: 1080, height: 1920, durationSec: 95, brand: "qt  " }) });
    await pick("Audio", { name: `${TAG}-zoom.m4a`, mimeType: "audio/mp4", buffer: m4a({ durationSec: 125 }) });
    // PDF de los materiales del curso.
    await c.getByRole("button", { name: "PDF", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Cuaderno de trabajo\.pdf/ }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Imagen PNG.
    const png = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 120, g: 90, b: 160 } } }).png().toBuffer();
    await pick("Imagen", { name: `${TAG}-lamina.png`, mimeType: "image/png", buffer: png });

    // El vídeo, arriba del todo.
    // (Sus botones salen al pasar por encima de la pieza: se pulsa directamente.)
    await c.getByRole("button", { name: /^Subir: Vídeo/ }).first().dispatchEvent("click");
    await saved(page);
    await noHorizontalScroll(page);

    const kinds = async () => {
      const l = await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { parts: { orderBy: { sortOrder: "asc" }, include: { file: true } } } });
      return l.parts.map((p) => p.file?.kind ?? p.kind);
    };
    await expect.poll(kinds, { timeout: 20_000 }).toEqual(["VIDEO", "TEXT", "AUDIO", "PDF", "IMAGE"]);
    const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { parts: { orderBy: { sortOrder: "asc" }, include: { file: true } } } });
    expect(lesson.title).toBe(TITLE);
    expect(lesson.parts[0].file!.mimeType).toBe("video/quicktime");
    expect(lesson.parts[0].file!.durationSec).toBe(95);
    expect(lesson.parts[2].file!.durationSec).toBe(125);
    expect(lesson.parts[3].fileId).toBe(files.pdf);
    expect(lesson.kind).toBe("VIDEO");
    expect(lesson.published).toBe(true);
    files.video = lesson.parts[0].fileId!;
    files.audio = lesson.parts[2].fileId!;
    files.image = lesson.parts[4].fileId!;

    // En la estructura del curso, publicada.
    await page.goto(`/panel/cursos/${courseId}`);
    await expect(page.getByRole("button", { name: `Publicada: «${TITLE}». Pulsa para pasarla a borrador` })).toBeVisible();
  });

  test("dos pantallas a la vez: la segunda no pisa lo que guardó la primera", async ({ page, context }) => {
    await demoLogin(page, "Cirella");
    const url = `/panel/cursos/${courseId}/lecciones/${lessonId}`;
    await page.goto(url);
    const other = await context.newPage();
    await other.goto(`${PERSONAL}${url}`);
    await expect(canvas(other).locator("article h2 [contenteditable]")).toHaveText(TITLE);

    await typeIn(canvas(page).locator("article h2 [contenteditable]"), `${TITLE} A`);
    await saved(page);
    await expect.poll(async () => (await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId } })).title).toBe(`${TITLE} A`);

    await typeIn(canvas(other).locator("article h2 [contenteditable]"), `${TITLE} B`);
    await expect(other.getByRole("status").getByRole("button", { name: /No se ha guardado/ }).or(other.locator('[role=status] button[title*="otro dispositivo"]')).first()).toBeAttached({ timeout: 30_000 });
    expect(await other.locator('[role=status] button[title*="otro dispositivo"]').count()).toBeGreaterThan(0);
    expect((await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId } })).title).toBe(`${TITLE} A`);
    await other.close();

    // Se deja como estaba.
    await typeIn(canvas(page).locator("article h2 [contenteditable]"), TITLE);
    await saved(page);
    await expect.poll(async () => (await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId } })).title).toBe(TITLE);
  });

  test("la alumna ve el vídeo arriba y el resto en orden; la lección es un solo paso", async ({ page }) => {
    await demoLogin(page, "Laura Martín");
    const videoRequest = page.waitForRequest((r) => r.url().includes(`/api/download/${files.video}?inline=1`));
    await page.goto(`/area/courses/${courseId}?leccion=${lessonId}`);
    const article = page.locator("article");
    await expect(article.getByRole("heading", { name: TITLE, level: 2 })).toBeVisible();
    await videoRequest;

    // El vídeo va antes del título.
    const leadFirst = await page.evaluate(() => {
      const lead = document.querySelector("article [data-lesson-lead] video");
      const h2 = document.querySelector("article h2");
      return !!lead && !!h2 && !!(lead.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(leadFirst).toBe(true);
    await expect(article.getByText("Un párrafo de prueba para la lección.")).toBeVisible();
    await expect(article.locator("[data-audio-player] audio")).toHaveAttribute("src", `/api/stream/${files.audio}`);
    await expect(article.getByRole("link", { name: /Descargar audio/ })).toHaveAttribute("href", `/api/download/${files.audio}`);
    const pdfStream = page.waitForResponse((r) => r.url().includes(`/api/stream/${files.pdf}`) && [200, 206].includes(r.status()));
    await article.locator("[data-pdf-viewer]").scrollIntoViewIfNeeded();
    await pdfStream;
    await expect(article.getByRole("link", { name: /Descargar PDF/ })).toHaveAttribute("href", `/api/download/${files.pdf}`);
    const img = article.locator("[data-image-viewer] img").first();
    await img.scrollIntoViewIfNeeded();
    await expect(img).toHaveAttribute("src", `/api/stream/${files.image}`);
    await noHorizontalScroll(page);

    // «Siguiente lección»: una fila de progreso para toda la lección y a la siguiente.
    await article.getByRole("link", { name: "Siguiente lección" }).click();
    await page.waitForURL((u) => u.searchParams.get("leccion") !== lessonId);
    await expect.poll(() => prisma.lessonProgress.count({ where: { userId: lauraId, lessonId } })).toBe(1);
  });

  test("sus archivos: la carpeta del curso lleva el audio, la imagen y el PDF con su lección; el vídeo no", async ({ page }) => {
    await demoLogin(page, "Laura Martín");
    await page.goto("/area/files");
    // Cada curso es una carpeta que se abre en una ventana.
    await page.locator('[data-folder="course"]', { hasText: "Conócete a través de tu energía" }).click();
    const win = page.getByRole("dialog");
    for (const name of [`${TAG}-zoom.m4a`, `${TAG}-lamina.png`]) {
      const row = win.locator("li", { hasText: name });
      await expect(row.getByRole("link", { name: `Lección: ${TITLE}` })).toHaveAttribute("href", `/area/courses/${courseId}?leccion=${lessonId}`);
    }
    const cuaderno = win.locator("li", { hasText: "Cuaderno de trabajo.pdf" });
    await expect(cuaderno.getByRole("link", { name: /^Lección: / })).toHaveAttribute("href", new RegExp(`/area/courses/${courseId}\\?leccion=`));
    await expect(win.getByText(`${TAG}-clase.mov`)).toHaveCount(0);
  });

  test("lista de lecciones plegable en el móvil", async ({ page }) => {
    await demoLogin(page, "Laura Martín");
    await page.goto(`/area/courses/${courseId}?leccion=${lessonId}`);
    const outline = page.locator("[data-outline-mobile]");
    await expect(outline.locator("summary")).toHaveText(/Lecciones del curso · \d+ de \d+ completadas/);
    await expect(page.locator("[data-outline-desktop]")).toBeHidden();
    await outline.locator("summary").click();
    await outline.getByRole("link", { name: /Sol, Luna y Ascendente/ }).click();
    await expect(page.locator("article").getByRole("heading", { name: "Sol, Luna y Ascendente", level: 2 })).toBeVisible();
  });

  test("borrar un material usado pregunta y lo quita de la lección", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await page.goto(`/panel/productos/${courseId}`);
    const row = page.locator("li", { hasText: `${TAG}-zoom.m4a` });
    await expect(row.getByText("En 1 lección")).toBeVisible();
    await row.getByRole("button", { name: /Eliminar/ }).click();
    expect(await accept(page)).toContain("está en 1 lección");
    await expect(page.locator("li", { hasText: `${TAG}-zoom.m4a` })).toHaveCount(0);
    await expect.poll(async () => prisma.lessonPart.count({ where: { lessonId } })).toBe(4);

    // El enlace de antes lleva al editor del estudio.
    await page.goto(`/panel/productos/${courseId}/lecciones/${lessonId}`);
    await page.waitForURL(new RegExp(`/panel/cursos/${courseId}/lecciones/${lessonId}$`));
    await demoLogin(page, "Laura Martín");
    await page.goto(`/area/courses/${courseId}?leccion=${lessonId}`);
    await expect(page.locator("article").getByRole("heading", { name: TITLE, level: 2 })).toBeVisible();
    await expect(page.locator("article audio")).toHaveCount(0);
  });
});

test.describe.serial("Lecciones por partes · plataforma", () => {
  test.use({ baseURL: PLATFORM });

  test("programa público, PDF con «Descargar PDF», texto de antes y el programa del panel", async ({ page }) => {
    await page.goto("/ana/know-your-energy");
    const program = page.locator("section", { has: page.getByRole("heading", { name: "Programa" }) });
    // El programa: los módulos y los títulos de sus lecciones.
    for (const title of ["Tu mapa completo", "Sol, Luna y Ascendente", "Ejercicio: dibuja tu mapa", "Los 5 tipos de Human Design"]) await expect(program.getByText(title, { exact: true }).first()).toBeVisible();
    // Sin nombres de archivo en la página pública.
    await expect(program.getByText("Cuaderno de trabajo.pdf")).toHaveCount(0);
    const tipos = await prisma.lesson.findFirstOrThrow({ where: { productId: courseId, title: "Los 5 tipos de Human Design" }, include: { parts: { include: { file: true } } } });
    const kinds = tipos.parts.map((p) => p.file?.kind ?? p.kind);
    expect(kinds).toEqual(expect.arrayContaining(["TEXT", "IMAGE", "PDF"]));

    await demoLogin(page, "Laura Martín", PLATFORM);
    const ejercicio = await prisma.lesson.findFirstOrThrow({ where: { productId: courseId, title: "Ejercicio: dibuja tu mapa" } });
    await page.goto(`/area/courses/${courseId}?leccion=${ejercicio.id}`);
    const article = page.locator("article");
    const textFirst = await page.evaluate(() => {
      const p = document.querySelector("article p:not(.eyebrow)");
      const pdf = document.querySelector("article [data-pdf-viewer]");
      return !!p && !!pdf && !!(p.compareDocumentPosition(pdf) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(textFirst).toBe(true);
    await expect(article.getByRole("link", { name: /Descargar PDF/ })).toHaveAttribute("href", `/api/download/${files.pdf}`);

    const sol = await prisma.lesson.findFirstOrThrow({ where: { productId: courseId, title: "Sol, Luna y Ascendente" } });
    await page.goto(`/area/courses/${courseId}?leccion=${sol.id}`);
    const paragraphs = page.locator("article div.space-y-4 > p");
    await expect(paragraphs).toHaveCount(2);
    expect(await page.locator("article [data-rich]").count()).toBe(0);
    expect(await article.innerText()).not.toContain("**");

    await demoLogin(page, "Cirella", PLATFORM);
    // La ficha del producto resume el programa y lleva al estudio.
    await page.goto(`/panel/productos/${courseId}`);
    await expect(page.getByText(/\d+ módulos? · \d+ lecciones publicadas/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Abrir en Cursos" })).toHaveAttribute("href", `/panel/cursos/${courseId}`);
    await page.goto(`/panel/cursos/${courseId}`);
    // En «Módulos y lecciones», cada lección lleva a su editor.
    const board = page.getByRole("region", { name: "Módulos y lecciones" });
    const rows = board.getByRole("listitem").getByRole("link");
    const n = await rows.count();
    expect(n).toBeGreaterThan(5);
    for (let i = 0; i < n; i++) await expect(rows.nth(i)).toHaveAttribute("href", new RegExp(`/panel/cursos/${courseId}/lecciones/[^/]+$`));
  });
});
