import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/**
 * Newsletter propia en la web personal (puerto 3101):
 *   · una visitante se apunta en el formulario del pie de la portada → «Confirma que quieres recibir la
 *     newsletter» → «Sí, quiero recibirla» → confirmada;
 *   · la dueña escribe una newsletter «En blanco» (asunto, texto y un botón), la ve en «Cómo le llega», se
 *     manda una prueba y la envía; con las tareas programadas sale con su «Darme de baja», que la da de baja;
 *   · edita el email «Solicitud recibida»: lo usa la siguiente solicitud (y al final se deja como estaba);
 *   · en la plataforma no hay newsletter.
 * Deja los datos de demostración como estaban.
 */

const PERSONAL = process.env.E2E_PERSONAL_URL ?? "http://localhost:3101";
const PLATFORM = process.env.E2E_BASE_URL ?? "http://localhost:3100";
test.use({ baseURL: PERSONAL });

const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const TAG = `nl-e2e-${stamp}`;
const visitor = `${TAG}-eva@example.com`;
const rosa = `${TAG}-rosa@example.com`;
const CRON = readFileSync(".env", "utf8").match(/^CRON_SECRET="?([^"\n]+)"?/m)?.[1] ?? "";

let requestBefore: Awaited<ReturnType<typeof prisma.automation.findFirst>> = null;

test.beforeAll(async () => {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  requestBefore = await prisma.automation.findFirst({ where: { creatorId: ana.id, trigger: "REQUEST_RECEIVED" } });
});

test.afterAll(async () => {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  const campaigns = await prisma.campaign.findMany({ where: { creatorId: ana.id, subject: { contains: TAG } }, select: { id: true } });
  await prisma.emailMessage.deleteMany({
    where: { OR: [{ to: { startsWith: TAG } }, { replyTo: { startsWith: TAG } }, { campaignId: { in: campaigns.map((c) => c.id) } }, { template: "NEWSLETTER_TEST", subject: { contains: TAG } }] },
  });
  await prisma.campaign.deleteMany({ where: { id: { in: campaigns.map((c) => c.id) } } });
  await prisma.subscriber.deleteMany({ where: { email: { startsWith: TAG } } });
  await prisma.order.deleteMany({ where: { buyerEmail: { startsWith: TAG } } });
  await prisma.automation.deleteMany({ where: { creatorId: ana.id, trigger: "REQUEST_RECEIVED" } });
  if (requestBefore) await prisma.automation.create({ data: { ...requestBefore, design: requestBefore.design ?? undefined } as never });
  await prisma.$disconnect();
});

/** Enlace (por su texto) del último email de esa plantilla a `to`. */
async function mailLink(to: string, template: string, label: string) {
  const m = await prisma.emailMessage.findFirstOrThrow({ where: { to, template }, orderBy: { createdAt: "desc" } });
  const href = m.html.match(new RegExp(`<a href="([^"]+)"[^>]*>${label}</a>`))?.[1];
  if (!href) throw new Error(`El email ${template} a ${to} no tiene «${label}»`);
  return href.replace(/&amp;/g, "&");
}

/** Un campo del editor por su nombre (el que se ve: la vista previa puede llevar otro igual). */
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true }).filter({ visible: true }).first();

async function loginAna(page: Page) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText("Cirella", { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

test.describe.serial("Web personal · newsletter", () => {
  test("una visitante se apunta en el pie de la portada y lo confirma desde su email", async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto("/");
    const form = page.getByTestId("newsletter-footer");
    await expect(form).toBeVisible();
    await form.locator('input[name="email"]').fill(visitor);
    await form.getByRole("button", { name: "Apuntarme" }).click();
    await expect(page.getByText("Revisa tu email y confirma")).toBeVisible();
    const pending = await prisma.subscriber.findFirstOrThrow({ where: { email: visitor } });
    expect(pending.status).toBe("PENDING");
    expect(pending.consentText).toContain("newsletter de Cirella");

    await page.goto(await mailLink(visitor, "NEWSLETTER_CONFIRM", "Sí, quiero recibirla"));
    await expect(page.getByRole("heading", { name: /¿Quieres recibir la newsletter/ })).toBeVisible();
    // Abrir el enlace no confirma nada: hace falta el botón.
    expect((await prisma.subscriber.findFirstOrThrow({ where: { email: visitor } })).status).toBe("PENDING");
    await page.getByRole("button", { name: "Sí, quiero recibirla" }).click();
    await expect(page.getByRole("heading", { name: "¡Listo! Ya estás dentro" })).toBeVisible();
    expect((await prisma.subscriber.findFirstOrThrow({ where: { email: visitor } })).status).toBe("CONFIRMED");
    await ctx.close();
  });

  test("la dueña escribe una newsletter, se manda una prueba y la envía; la baja funciona", async ({ page, request, browser }) => {
    await loginAna(page);
    await page.goto("/panel/newsletter");
    await page.getByRole("button", { name: "En blanco" }).click();
    await page.waitForURL(/\/panel\/newsletter\/c[a-z0-9]+$/);
    const campaignId = new URL(page.url()).pathname.split("/").pop()!;
    // Un botón (arriba del todo), antes de escribir: el menú de bloques se cierra al guardar lo escrito.
    await expect(field(page, "Asunto")).toBeVisible();
    await page.getByRole("button", { name: "Añadir aquí", exact: true }).first().click();
    await page.getByRole("button", { name: "Botón", exact: true }).first().click();
    await field(page, "Asunto").fill(`Luna nueva ${TAG}`);
    await field(page, "Título").fill("Plazas abiertas");
    await field(page, "Texto").fill(`Hola de nuevo. **Ya puedes reservar** ${TAG}.`);
    await field(page, "Texto del botón").fill("Reservar mi plaza");
    await field(page, "Enlace del botón").fill("https://example.com/reservar");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect.poll(async () => (await prisma.campaign.findUnique({ where: { id: campaignId } }))?.subject).toBe(`Luna nueva ${TAG}`);

    await page.getByRole("tab", { name: "Cómo le llega" }).click();
    const frame = page.frameLocator("iframe").first();
    await expect(frame.getByText("Ya puedes reservar")).toBeVisible();
    await expect(frame.getByRole("link", { name: "Reservar mi plaza" })).toBeVisible();
    await expect(frame.getByText("Darme de baja")).toBeVisible();
    await page.getByRole("tab", { name: "Escribir encima" }).click();

    await page.getByRole("button", { name: "Enviarme una prueba" }).click();
    await expect(page.getByText(/Prueba enviada a ana@cirella.app/)).toBeVisible();
    const testMail = await prisma.emailMessage.findFirstOrThrow({ where: { template: "NEWSLETTER_TEST", subject: { contains: TAG } } });
    expect(testMail.subject).toBe(`[Prueba] Luna nueva ${TAG}`);

    await page.getByRole("button", { name: "Enviar ahora" }).click();
    const confirm = page.getByRole("dialog", { name: "¿Enviarla ya?" });
    await expect(confirm).toContainText(/Se enviará a \d+ personas/);
    await confirm.getByRole("button", { name: "Enviar" }).click();
    await expect.poll(async () => (await prisma.campaign.findUniqueOrThrow({ where: { id: campaignId } })).status).not.toBe("DRAFT");

    const cron = await request.get("/api/cron", { headers: { Authorization: `Bearer ${CRON}` } });
    expect(cron.status()).toBe(200);
    const sent = await prisma.emailMessage.findFirstOrThrow({ where: { to: visitor, template: "NEWSLETTER" } });
    expect(sent.status).toBe("SENT");
    expect(sent.subject).toBe(`Luna nueva ${TAG}`);
    expect((sent.headers as Record<string, string>)["List-Unsubscribe"]).toContain("/unsubscribe/newsletter/one-click?t=");

    const ctx = await browser.newContext();
    const reader = await ctx.newPage();
    await reader.goto(await mailLink(visitor, "NEWSLETTER", "Darme de baja"));
    await reader.getByRole("button", { name: "Darme de baja" }).click();
    await expect(reader.getByRole("heading", { name: "Hecho" })).toBeVisible();
    await ctx.close();
    expect((await prisma.subscriber.findFirstOrThrow({ where: { email: visitor } })).status).toBe("UNSUBSCRIBED");
  });

  test("edita el email «Solicitud recibida»: lo usa la siguiente solicitud", async ({ page, browser }) => {
    await loginAna(page);
    await page.goto("/panel/newsletter/automatizaciones/emails/REQUEST_RECEIVED");
    await expect(page.getByRole("heading", { name: "Solicitud recibida", level: 1 })).toBeVisible();
    await field(page, "Asunto").fill("Ya tengo tu carta, {nombre}");
    await field(page, "Texto").fill(`¡Qué alegría, {nombre}! Te respondo pronto sobre **{producto}**. ${TAG}`);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText(/Guardado/).first()).toBeVisible();

    const ctx = await browser.newContext();
    const v = await ctx.newPage();
    await v.goto("/courses/natal-chart-in-3-steps/request");
    await v.locator('input[name="name"]').fill("Rosa");
    await v.locator('input[name="email"]').fill(rosa);
    await v.locator('input[name="privacy"]').check();
    await v.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
    await expect(v.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    await ctx.close();
    await expect.poll(async () => (await prisma.emailMessage.findFirst({ where: { to: rosa, template: "REQUEST_RECEIVED" } }))?.subject).toBe("Ya tengo tu carta, Rosa");
    const mail = await prisma.emailMessage.findFirstOrThrow({ where: { to: rosa, template: "REQUEST_RECEIVED" } });
    expect(mail.html).toContain(TAG);
    expect(mail.html).toContain("Mini-curso: tu carta natal en 3 pasos");
  });

  test("en la plataforma no hay newsletter (ni en el menú ni en la página)", async ({ page }) => {
    await page.goto(`${PLATFORM}/login`);
    await page.locator("form").filter({ has: page.getByText("Cirella", { exact: true }) }).getByRole("button").click();
    await page.waitForURL((u) => !u.pathname.endsWith("/login"));
    await expect(page.getByRole("link", { name: "Newsletter", exact: true })).toHaveCount(0);
    expect((await page.request.get(`${PLATFORM}/panel/newsletter`)).status()).toBe(404);
    await page.goto(`${PLATFORM}/ana`);
    await expect(page.getByTestId("newsletter-footer")).toHaveCount(0);
  });
});
