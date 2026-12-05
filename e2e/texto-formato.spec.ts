import { PrismaClient } from "@prisma/client";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Texto con formato (servidor en modo personal, puerto 3101, web de Cirella):
 *   · descripción de un curso: la barra (Negrita, Encabezado, Lista, Enlace) escribe las marcas, «Cómo queda»
 *     las pinta y la ficha pública también; el enlace se abre fuera y un <script> escrito se ve como texto;
 *   · lo de antes no cambia al guardar sin tocar el texto;
 *   · lección con formato vista por Laura (h3 y lista numerada); la de antes, igual que siempre;
 *   · demo: «Qué incluye» con ✦;
 *   · Automatizaciones › Email de bienvenida con formato: el email lleva la negrita y el dominio del enlace.
 * (Las publicaciones escritas a mano ya no salen en la web; el editor de lecciones y el de la página son lienzos
 * con sus propias pruebas.)
 * Deja los datos de demostración como estaban.
 */

test.use({ baseURL: process.env.E2E_PERSONAL_URL ?? `http://localhost:${process.env.E2E_PERSONAL_PORT ?? 3101}` });

const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const TAG = `texto-formato-${stamp}`;
const COURSE_SLUG = `${TAG}-curso`;

async function demoLogin(page: Page, label: string) {
  await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** Selecciona un trozo del texto del <textarea>. */
async function select(field: Locator, word: string) {
  await field.evaluate((el: HTMLTextAreaElement, w: string) => {
    const i = el.value.indexOf(w);
    el.focus();
    el.setSelectionRange(i, i + w.length);
  }, word);
}

/** El cursor justo detrás de `text` (la tecla Fin no sirve en el móvil emulado). */
async function caretAfter(field: Locator, text: string) {
  await field.evaluate((el: HTMLTextAreaElement, t: string) => {
    const i = el.value.lastIndexOf(t) + t.length;
    el.focus();
    el.setSelectionRange(i, i);
  }, text);
}

async function caretAt(field: Locator, text: string) {
  await field.evaluate((el: HTMLTextAreaElement, t: string) => {
    const i = el.value.indexOf(t);
    el.focus();
    el.setSelectionRange(i, i);
  }, text);
}

let anaId = "";
let courseId = "";
type SavedPart = { creatorId: string; productId: string; lessonId: string; sortOrder: number; kind: string; body: string | null; bodyFormat: string | null; fileId: string | null; url: string | null };
type SavedLesson = { id: string; title: string; kind: string; body: string | null; bodyFormat: string | null; fileId: string | null; version: number; parts: SavedPart[] };
const restore: { lessons: SavedLesson[]; welcome: Awaited<ReturnType<typeof prisma.automation.findFirst>> | undefined; product: { id: string; description: string | null; descriptionFormat: string | null } | null } = {
  lessons: [],
  welcome: undefined,
  product: null,
};

/** La lección y sus partes tal y como están, para dejarlas igual al acabar. */
async function snapshotLesson(id: string): Promise<SavedLesson> {
  const l = await prisma.lesson.findUniqueOrThrow({ where: { id }, include: { parts: { orderBy: { sortOrder: "asc" } } } });
  return {
    id: l.id, title: l.title, kind: l.kind, body: l.body, bodyFormat: l.bodyFormat, fileId: l.fileId, version: l.version,
    parts: l.parts.map(({ creatorId, productId, lessonId, sortOrder, kind, body, bodyFormat, fileId, url }) => ({ creatorId, productId, lessonId, sortOrder, kind, body, bodyFormat, fileId, url })),
  };
}

test.beforeAll(async () => {
  anaId = (await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } })).id;
  // Un curso de prueba (publicado, con una lección) para escribir su descripción.
  const c = await prisma.product.create({ data: { creatorId: anaId, type: "COURSE", slug: COURSE_SLUG, title: `Curso con formato ${stamp}`, priceCents: 2900, status: "PUBLISHED", accessMode: "PAID", sortOrder: 99 } });
  const mod = await prisma.courseModule.create({ data: { creatorId: anaId, productId: c.id, title: "Módulo", sortOrder: 0 } });
  await prisma.lesson.create({ data: { creatorId: anaId, productId: c.id, moduleId: mod.id, title: "Lección 1", kind: "TEXT", body: "Hola.", published: true } });
  courseId = c.id;
});

test.afterAll(async () => {
  for (const l of restore.lessons) {
    await prisma.lesson.update({ where: { id: l.id }, data: { title: l.title, kind: l.kind, body: l.body, bodyFormat: l.bodyFormat, fileId: l.fileId, version: l.version } });
    await prisma.lessonPart.deleteMany({ where: { lessonId: l.id } });
    await prisma.lessonPart.createMany({ data: l.parts });
  }
  if (restore.product) await prisma.product.update({ where: { id: restore.product.id }, data: { description: restore.product.description, descriptionFormat: restore.product.descriptionFormat } });
  if (restore.welcome !== undefined) {
    await prisma.automation.deleteMany({ where: { creatorId: anaId, trigger: "WELCOME" } });
    if (restore.welcome) await prisma.automation.create({ data: { ...restore.welcome, design: restore.welcome.design ?? undefined } as never });
  }
  const users = await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const orders = await prisma.order.findMany({ where: { OR: [{ buyerEmail: { startsWith: TAG } }, { productId: courseId }] }, select: { id: true } });
  const ids = orders.map((o) => o.id);
  await prisma.emailMessage.deleteMany({ where: { OR: [{ to: { startsWith: TAG } }, { replyTo: { startsWith: TAG } }] } });
  if (ids.length) await prisma.outboxEvent.deleteMany({ where: { OR: ids.map((id) => ({ payload: { path: ["orderId"], equals: id } })) } });
  await prisma.analyticsEvent.deleteMany({ where: { visitorId: { in: userIds.map((u) => `user:${u}`) } } });
  await prisma.access.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.orderLink.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.order.deleteMany({ where: { id: { in: ids } } });
  await prisma.customer.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.access.deleteMany({ where: { productId: courseId } });
  await prisma.lesson.deleteMany({ where: { productId: courseId } });
  await prisma.courseModule.deleteMany({ where: { productId: courseId } });
  await prisma.product.deleteMany({ where: { id: courseId } });
  await prisma.$disconnect();
});

test.describe.serial("Texto con formato", () => {
  test("descripción de un curso: barra de formato, «Cómo queda» y la ficha pública", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await demoLogin(page, "Cirella");
    await page.goto(`/panel/productos/${courseId}`);
    // La barra se desliza de lado dentro de su caja: la página no se ensancha en el móvil.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const body = page.getByRole("textbox", { name: "Descripción completa" });
    const bar = page.getByRole("toolbar", { name: "Barra de formato" });
    await body.fill("Mi consejo\nHola mundo <script>alert(1)</script>\nuno");
    await select(body, "mundo");
    await bar.getByRole("button", { name: "Negrita" }).click();
    await caretAt(body, "Mi consejo");
    await bar.getByRole("button", { name: "Encabezado", exact: true }).click();
    await caretAt(body, "uno");
    await bar.getByRole("button", { name: "Lista", exact: true }).click();
    await caretAfter(body, "uno");
    await body.press("Enter");
    await body.pressSequentially("dos");
    await caretAfter(body, "dos");
    await body.press("Enter");
    // Intro en un punto vacío termina la lista; otro Intro deja la línea en blanco.
    await body.press("Enter");
    await body.press("Enter");
    await body.pressSequentially("Sígueme en ");
    await bar.getByRole("button", { name: "Enlace" }).click();
    const linkForm = page.getByRole("group", { name: "Añadir un enlace" });
    await linkForm.getByLabel("Texto que se ve").fill("mi Instagram");
    const href = linkForm.getByLabel("Dirección");
    await href.fill("hola");
    await linkForm.getByRole("button", { name: "Insertar enlace" }).click();
    await expect(page.getByText(/Revisa la dirección/)).toBeVisible();
    await href.fill("instagram.com/ana");
    await linkForm.getByRole("button", { name: "Insertar enlace" }).click();
    await expect(body).toHaveValue("## Mi consejo\nHola **mundo** <script>alert(1)</script>\n- uno\n- dos\n\nSígueme en [mi Instagram](https://instagram.com/ana)");

    const preview = page.locator("[data-rte-preview]");
    await expect(preview.getByRole("heading", { name: "Mi consejo" })).toBeVisible();
    await expect(preview.locator("strong", { hasText: "mundo" })).toBeVisible();
    await expect(preview.locator("ul li")).toHaveCount(2);
    await expect(preview.getByRole("link", { name: "mi Instagram" })).toHaveAttribute("href", "https://instagram.com/ana");

    await page.getByRole("button", { name: "Guardar", exact: true }).first().click();
    await expect(page.getByText("Guardado y publicado en tu página")).toBeVisible();
    const saved = await prisma.product.findUniqueOrThrow({ where: { id: courseId } });
    expect(saved.descriptionFormat).toBe("MD");

    await page.goto(`/courses/${COURSE_SLUG}`);
    const section = page.locator("section", { has: page.getByRole("heading", { name: "Qué incluye" }) });
    await expect(section.getByText("Mi consejo").first()).toBeVisible();
    await expect(section.locator("strong", { hasText: "mundo" })).toBeVisible();
    await expect(section.locator("li")).toHaveCount(2);
    const link = section.getByRole("link", { name: "mi Instagram" });
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(section.getByText("<script>alert(1)</script>", { exact: false })).toBeVisible();
    expect(dialogs).toHaveLength(0);
  });

  test("lo de antes se guarda igual sin tocar el texto", async ({ page }) => {
    // El mini-curso de la demo tiene la descripción de antes del formato (viñetas «•»).
    const mini = await prisma.product.findFirstOrThrow({ where: { creatorId: anaId, slug: "natal-chart-in-3-steps" } });
    restore.product = { id: mini.id, description: mini.description, descriptionFormat: mini.descriptionFormat };
    expect(mini.descriptionFormat).toBeNull();
    await demoLogin(page, "Cirella");
    await page.goto(`/panel/productos/${mini.id}`);
    await expect(page.getByText(/Este texto es de antes del formato/)).toBeVisible();
    await page.locator('input[name="title"]').fill(`${mini.title}`);
    await page.getByRole("button", { name: "Guardar", exact: true }).first().click();
    await expect(page.getByText("Guardado y publicado en tu página")).toBeVisible();
    const after = await prisma.product.findUniqueOrThrow({ where: { id: mini.id } });
    expect(after.descriptionFormat).toBeNull();
    expect(after.description).toBe(mini.description);
  });

  test("lección con formato: Laura ve h3 y lista numerada; la de antes, igual que siempre", async ({ page }) => {
    const course = await prisma.product.findFirstOrThrow({ where: { creatorId: anaId, slug: "know-your-energy" } });
    const lesson = await prisma.lesson.findFirstOrThrow({ where: { productId: course.id, title: "Ejercicio: dibuja tu mapa" }, include: { parts: { orderBy: { sortOrder: "asc" } } } });
    restore.lessons.push(await snapshotLesson(lesson.id));
    // El texto con formato lo escribe el editor de lecciones (un lienzo, con su prueba en cursos-partes); aquí, cómo se ve.
    const md = "## Cómo hacerlo\n\n1. Descarga el cuaderno\n2. Completa el ejercicio 1";
    const textPart = lesson.parts.find((p) => p.kind === "TEXT");
    if (textPart) await prisma.lessonPart.update({ where: { id: textPart.id }, data: { body: md, bodyFormat: "MD" } });
    else await prisma.lessonPart.create({ data: { creatorId: anaId, productId: course.id, lessonId: lesson.id, sortOrder: 0, kind: "TEXT", body: md, bodyFormat: "MD" } });
    await prisma.lesson.update({ where: { id: lesson.id }, data: { body: md, bodyFormat: "MD" } });

    await demoLogin(page, "Laura Martín");
    await page.goto(`/area/courses/${course.id}?leccion=${lesson.id}`);
    await expect(page.getByRole("heading", { name: "Cómo hacerlo", level: 3 })).toBeVisible();
    await expect(page.locator("article ol li")).toHaveCount(2);

    // La de antes (sin formato): sus párrafos tal cual, sin pasar por el formato.
    const legacyLesson = await prisma.lesson.findFirstOrThrow({ where: { productId: course.id, title: "Sol, Luna y Ascendente" } });
    expect(legacyLesson.bodyFormat).toBeNull();
    await page.goto(`/area/courses/${course.id}?leccion=${legacyLesson.id}`);
    const first = legacyLesson.body!.split(/\n{2,}/)[0];
    await expect(page.locator("article").getByText(first.slice(0, 60))).toBeVisible();
    expect(await page.locator("article [data-rich]").count()).toBe(0);
  });

  test("demo: «Qué incluye» con ✦", async ({ page }) => {
    await page.goto("/courses/natal-chart-in-3-steps");
    const includes = page.locator("section", { has: page.getByRole("heading", { name: "Qué incluye" }) });
    await expect(includes.getByText("✦").first()).toBeVisible();
    await expect(includes.getByText("3 lecciones de lectura (10 minutos cada una)")).toBeVisible();
  });

  test("Email de bienvenida con formato: el email lleva la negrita y el dominio del enlace", async ({ page, browser }) => {
    restore.welcome = await prisma.automation.findFirst({ where: { creatorId: anaId, trigger: "WELCOME" } });
    await demoLogin(page, "Cirella");
    await page.goto("/panel/newsletter/automatizaciones/emails/WELCOME");
    await expect(page.getByRole("heading", { name: "Email de bienvenida", level: 1 })).toBeVisible();
    await page.getByRole("textbox", { name: "Texto", exact: true }).fill(`Hola, **bienvenida ${stamp}**. Mira [mi Instagram](https://instagram.com/ana)`);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect.poll(async () => JSON.stringify((await prisma.automation.findFirst({ where: { creatorId: anaId, trigger: "WELCOME" } }))?.design ?? null)).toContain(`bienvenida ${stamp}`);

    // Una clienta nueva: pide el curso y Cirella se lo confirma (la bienvenida sale tras su primera compra).
    const to = `${TAG}-bienvenida@example.com`;
    const v = await (await browser.newContext()).newPage();
    await v.goto(`/courses/${COURSE_SLUG}/request`);
    await v.locator('input[name="name"]').fill("Prueba Formato");
    await v.locator('input[name="email"]').fill(to);
    await v.locator('input[name="privacy"]').check();
    await v.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
    await expect(v.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    await v.context().close();
    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail: to } });
    await page.goto("/panel/clientes");
    await page.locator(`article[data-request="${order.id}"]`).getByRole("button", { name: /Confirmar y dar/ }).click();
    await page.getByRole("dialog", { name: "Confirmar" }).getByRole("button").last().click();
    await expect(page.getByText(/^Confirmada/)).toBeVisible();

    // Queda programada (sale a los minutos de la compra): su HTML ya está guardado.
    await expect.poll(async () => (await prisma.emailMessage.findFirst({ where: { to, template: "WELCOME" } }))?.html ?? "").toContain(`bienvenida ${stamp}`);
    const mail = await prisma.emailMessage.findFirstOrThrow({ where: { to, template: "WELCOME" } });
    expect(mail.html).toMatch(new RegExp(`<strong[^>]*>bienvenida ${stamp}</strong>`));
    expect(mail.html.replace(/<[^>]+>/g, "")).toContain("mi Instagram (instagram.com)");
    expect(mail.dedupeKey).toMatch(/^welcome:/);
  });
});
