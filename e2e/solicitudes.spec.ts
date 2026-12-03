import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { freeTimes, pickDay } from "./slots";

/**
 * Solicitudes (lib/requests.ts): la web no cobra. Quien quiere algo escribe una carta desde su ficha (sus datos, un
 * mensaje y, en una sesión, el día y la hora); se guarda como un pedido de 0 € en «REQUESTED», con su hora guardada.
 * Le llega un email a la dueña y otro a ella («He recibido tu mensaje»). La dueña lo habla por email y, en
 * Personas › Nuevas, la confirma (acceso, cuenta, reserva y el email para entrar) o la descarta (la hora queda
 * libre; «Recuperar» la vuelve a abrir).
 *
 * Plataforma (3100) y web personal (3101). Lo que crea se borra al final.
 */

const PERSONAL = `http://localhost:${process.env.E2E_PERSONAL_PORT ?? 3101}`;
const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const TAG = `solicitud${stamp}`;
const email = (who: string) => `${TAG}-${who}@example.com`;
/** Pedidos de personas de la demo (no llevan TAG en el email): se borran por su id. */
const created: string[] = [];

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** Los botones del panel piden confirmación en una ventana de la propia página (components/ui/ask-confirm.ts). */
async function accept(page: Page) {
  await page.getByRole("dialog", { name: "Confirmar" }).getByRole("button", { name: "Aceptar" }).click();
}

/** Rellena y envía la carta de la ficha (/…/request). */
async function sendLetter(page: Page, o: { name: string; email: string; message?: string; newsletter?: boolean }) {
  if (o.message) await page.locator("#message").fill(o.message);
  await page.locator('input[name="name"]').fill(o.name);
  await page.locator('input[name="email"]').fill(o.email);
  const send = page.getByRole("button", { name: /Enviar mi mensaje a/ });
  // Sin la casilla de privacidad no se puede enviar.
  await expect(send).toBeDisabled();
  await page.locator('input[name="privacy"]').check();
  if (o.newsletter) await page.locator('input[name="newsletter"]').check();
  await send.click();
  await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
  await expect(page.locator("[data-request-sent]")).toContainText(o.email);
}

const lastOrder = (buyerEmail: string) => prisma.order.findFirstOrThrow({ where: { buyerEmail }, orderBy: { createdAt: "desc" } });

async function slotStarts(page: Page, productId: string): Promise<string[]> {
  const res = await page.request.get(`/api/slots?productId=${productId}&tz=Europe/Madrid`);
  expect(res.status()).toBe(200);
  const data = (await res.json()) as { days: { slots: { start: string }[] }[] };
  return data.days.flatMap((d) => d.slots.map((s) => s.start));
}

test.afterAll(async () => {
  const orders = await prisma.order.findMany({ where: { OR: [{ buyerEmail: { startsWith: TAG } }, { id: { in: created } }] }, select: { id: true } });
  const ids = orders.map((o) => o.id);
  await prisma.booking.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.access.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.emailMessage.deleteMany({ where: { OR: [{ to: { startsWith: TAG } }, { replyTo: { startsWith: TAG } }, { dedupeKey: { in: ids.flatMap((id) => [`request-owner:${id}`, `request-received:${id}`]) } }] } });
  await prisma.order.deleteMany({ where: { id: { in: ids } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: TAG } } });
  await prisma.$disconnect();
});

test.describe.serial("Solicitudes · plataforma", () => {
  const sara = email("sara");
  let orderId = "";

  test("curso: el checkout de antes lleva a la carta; privacidad obligatoria, dos emails y nada cobrado", async ({ page }) => {
    await page.goto("/ana/know-your-energy/checkout");
    await page.waitForURL(/\/ana\/know-your-energy\/request$/);
    await expect(page.getByText("Querida Cirella")).toBeVisible();
    await expect(page.getByPlaceholder("Número de tarjeta")).toHaveCount(0);

    await sendLetter(page, { name: "Sara Solicitud", email: sara, message: "Quiero empezar en enero, ¿se puede pagar en dos veces?", newsletter: true });

    const order = await lastOrder(sara);
    orderId = order.id;
    expect(order.status).toBe("REQUESTED");
    expect(order.amountCents).toBe(0);
    expect(order.paymentProvider).toBe("manual");
    expect(order.marketingOptIn).toBe(true);
    expect((order.metadata as { message?: string }).message).toBe("Quiero empezar en enero, ¿se puede pagar en dos veces?");
    // A la dueña (respondiendo a ella) y a ella («He recibido tu mensaje»). Todavía no tiene cuenta ni acceso.
    await expect.poll(() => prisma.emailMessage.count({ where: { template: "REQUEST_OWNER", replyTo: sara } })).toBe(1);
    await expect.poll(() => prisma.emailMessage.count({ where: { template: "REQUEST_RECEIVED", to: sara } })).toBe(1);
    // En el idioma en que escribió (español), aunque todavía no tenga cuenta.
    expect((await prisma.emailMessage.findFirstOrThrow({ where: { template: "REQUEST_RECEIVED", to: sara } })).subject).toContain("He recibido tu mensaje");
    expect(await prisma.user.count({ where: { email: sara } })).toBe(0);
  });

  test("la dueña la ve en Personas y la confirma: cuenta, acceso al curso y email para entrar", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await page.goto("/panel/clientes");
    const card = page.locator(`article[data-request="${orderId}"]`);
    await expect(card).toContainText("Sara Solicitud");
    await expect(card).toContainText("¿se puede pagar en dos veces?");
    await expect(card).toContainText("Quiere recibir tus novedades.");
    await expect(card).toContainText("Pendiente");

    const before = await prisma.emailMessage.count({ where: { to: sara } });
    await card.getByRole("button", { name: /Confirmar y dar el acceso/ }).click();
    await accept(page);
    await expect(page.getByText("Confirmada: ya tiene el acceso y le hemos enviado el email para entrar.")).toBeVisible();
    await expect(page.locator(`article[data-request="${orderId}"]`)).toHaveCount(0);

    const course = await prisma.product.findFirstOrThrow({ where: { slug: "know-your-energy", creator: { username: "ana" } } });
    const access = await prisma.access.findFirst({ where: { productId: course.id, user: { email: sara } } });
    expect(access?.status).toBe("ACTIVE");
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).not.toBe("REQUESTED");
    await expect.poll(() => prisma.emailMessage.count({ where: { to: sara } })).toBeGreaterThan(before);
  });
});

test.describe.serial("Solicitudes · sesión con hora", () => {
  // Laura ya es clienta: tiene ficha, que es donde se recupera una solicitud descartada. (Una persona nueva no tiene
  // ficha hasta que se le confirma algo.) Su solicitud se borra al final por su id.
  const laura = "laura@example.com";
  let orderId = "";
  let slot = "";
  let productId = "";

  test("la hora elegida se guarda mientras está pendiente: nadie más la ve", async ({ page }) => {
    productId = (await prisma.product.findFirstOrThrow({ where: { slug: "one-on-one", creator: { username: "ana" } } })).id;
    await page.goto("/ana/one-on-one/request");
    await pickDay(page, 0);
    await freeTimes(page).first().click();
    await sendLetter(page, { name: "Laura Martín", email: laura });
    await expect(page.getByText(/Tu hora queda guardada/)).toBeVisible();

    const order = await lastOrder(laura);
    orderId = order.id;
    created.push(order.id);
    slot = (order.metadata as { slotStart?: string }).slotStart ?? "";
    expect(slot).not.toBe("");
    expect(await slotStarts(page, productId)).not.toContain(slot);
  });

  test("descartada, la hora vuelve a estar libre; «Recuperar» la abre otra vez", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await page.goto("/panel/clientes");
    const card = page.locator(`article[data-request="${orderId}"]`);
    await expect(card).toContainText("Día y hora de la sesión");
    await card.getByRole("button", { name: "Descartar" }).click();
    await accept(page);
    await expect(page.getByText("Solicitud descartada. Su hora vuelve a estar libre.")).toBeVisible();
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe("DECLINED");
    // A ella no se le envía nada al descartar.
    const since = (await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).createdAt;
    expect(await prisma.emailMessage.count({ where: { to: laura, createdAt: { gt: since }, template: { not: "REQUEST_RECEIVED" } } })).toBe(0);
    expect(await slotStarts(page, productId)).toContain(slot);

    // En su ficha, en «Respondidas»: «Recuperar» la vuelve a «Nuevas».
    const customer = await prisma.customer.findFirstOrThrow({ where: { email: laura, creator: { username: "ana" } } });
    await page.goto(`/panel/clientes/${customer.id}`);
    await page.locator("li", { hasText: "Descartada" }).filter({ hasText: "Sesión 1:1" }).getByRole("button", { name: "Recuperar" }).first().click();
    await expect(page.locator(`article[data-request="${orderId}"]`)).toBeVisible();
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe("REQUESTED");
  });
});

test.describe.serial("Solicitudes · web personal", () => {
  test.use({ baseURL: PERSONAL });
  const vera = email("vera");

  test("el checkout de antes lleva a la carta en su sección (/courses/…/request) y se guarda la solicitud", async ({ page }) => {
    await page.goto("/ana/know-your-energy/checkout");
    await page.waitForURL(/\/courses\/know-your-energy\/request$/);
    await sendLetter(page, { name: "Vera Personal", email: vera, message: "Hola, me interesa el curso." });
    const order = await lastOrder(vera);
    expect(order.status).toBe("REQUESTED");
    expect(order.amountCents).toBe(0);
  });
});
