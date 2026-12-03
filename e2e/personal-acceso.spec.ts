import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/**
 * Modo personal · acceso a los productos (servidor en modo personal, puerto 3101). Lo normal es la solicitud
 * (e2e/solicitudes.spec.ts); aquí, los otros dos modos que la dueña puede elegir. La demo los tiene todos con
 * solicitud, así que la prueba pone el mini-curso en «Gratis con email» y la revolución solar en «Pago en otra web»
 * y al final los deja como estaban:
 *   · gratis con email: privacidad obligatoria (validada en el servidor), acceso por email con el
 *     enlace directo al curso, y repetir con el mismo email reenvía el enlace sin duplicar;
 *   · pago en otra web: botón a la web externa (clic medido), precio sin «IVA incluido»;
 *   · panel: el formulario ofrece solicitud, gratis o externo; «Dar acceso» y «Quitar acceso»;
 *     Personas con quién se ha apuntado y el CSV de inscripciones.
 * Deja los datos de demostración como estaban.
 */

test.use({ baseURL: process.env.E2E_PERSONAL_URL ?? "http://localhost:3101" });

const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const TAG = `personal-acceso-${stamp}`;
const email = (n: string) => `${TAG}-${n}@example.com`;
const FREE = "/courses/natal-chart-in-3-steps";
const EXTERNAL = "/sessions/solar-return";
let extProductId = "";
/** Cómo estaban los dos productos de la demo que la prueba cambia de modo. */
let originals: { id: string; accessMode: string; priceCents: number; externalUrl: string | null; externalLabel: string | null }[] = [];

/** Los botones del panel piden confirmación en una ventana de la propia página (components/ui/ask-confirm.ts). */
const accept = (page: Page) => page.getByRole("dialog", { name: "Confirmar" }).getByRole("button").last().click();

test.beforeAll(async () => {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  const select = { id: true, accessMode: true, priceCents: true, externalUrl: true, externalLabel: true } as const;
  const free = await prisma.product.findFirstOrThrow({ where: { creatorId: ana.id, slug: "natal-chart-in-3-steps" }, select });
  const ext = await prisma.product.findFirstOrThrow({ where: { creatorId: ana.id, slug: "solar-return" }, select });
  originals = [free, ext];
  await prisma.product.update({ where: { id: free.id }, data: { accessMode: "FREE_EMAIL", priceCents: 0 } });
  await prisma.product.update({ where: { id: ext.id }, data: { accessMode: "EXTERNAL", externalUrl: "https://calendly.com/cirella/revolucion-solar", externalLabel: null } });
  // Un curso que se paga en Hotmart pero se hace aquí: la dueña da el acceso a mano.
  const p = await prisma.product.create({
    data: {
      creatorId: ana.id, type: "COURSE", slug: `${TAG}-curso`, title: `Curso de prueba ${stamp}`, priceCents: 2900, status: "PUBLISHED",
      accessMode: "EXTERNAL", externalUrl: "https://pay.hotmart.com/prueba", externalLabel: "Comprar en Hotmart", sortOrder: 99,
    },
  });
  const mod = await prisma.courseModule.create({ data: { creatorId: ana.id, productId: p.id, title: "Módulo", sortOrder: 0 } });
  await prisma.lesson.create({ data: { creatorId: ana.id, productId: p.id, moduleId: mod.id, title: "Lección 1", kind: "TEXT", body: "Hola.", published: true } });
  await prisma.productFile.create({ data: { creatorId: ana.id, productId: p.id, name: "Guía en PDF", kind: "LINK", url: "https://example.com/guia.pdf" } });
  extProductId = p.id;
});

test.afterAll(async () => {
  const orders = await prisma.order.findMany({ where: { buyerEmail: { startsWith: TAG } }, select: { id: true } });
  const ids = orders.map((o) => o.id);
  const users = await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  await prisma.emailMessage.deleteMany({ where: { to: { startsWith: TAG } } });
  if (ids.length) await prisma.outboxEvent.deleteMany({ where: { OR: ids.map((id) => ({ payload: { path: ["orderId"], equals: id } })) } });
  await prisma.analyticsEvent.deleteMany({ where: { OR: [{ productId: extProductId }, { visitorId: { in: userIds.map((u) => `user:${u}`) } }] } });
  await prisma.access.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.lessonProgress.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.orderLink.deleteMany({ where: { orderId: { in: ids } } });
  await prisma.session.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.order.deleteMany({ where: { id: { in: ids } } });
  await prisma.customer.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  for (const { id, ...data } of originals) await prisma.product.update({ where: { id }, data });
  if (extProductId) {
    await prisma.lesson.deleteMany({ where: { productId: extProductId } });
    await prisma.courseModule.deleteMany({ where: { productId: extProductId } });
    await prisma.productFile.deleteMany({ where: { productId: extProductId } });
    await prisma.product.deleteMany({ where: { id: extProductId } });
  }
  await prisma.$disconnect();
});

/** Enlace del botón (por su texto) del último email de acceso enviado a `to`. */
async function accessEmailLink(to: string, label: string) {
  const m = await prisma.emailMessage.findFirstOrThrow({ where: { to, template: "ACCESS_GRANTED" }, orderBy: { createdAt: "desc" } });
  const href = m.html.match(new RegExp(`<a href="([^"]+)"[^>]*>${label}</a>`))?.[1];
  if (!href) throw new Error(`El email de acceso a ${to} no tiene el botón «${label}»`);
  return { url: href.replace(/&amp;/g, "&"), subject: m.subject, html: m.html };
}

async function ownerLogin(page: Page) {
  await page.goto("/login");
  await page.fill("#email", "ana@cirella.app");
  await page.fill("#password", "demo1234");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

test.describe.serial("Modo personal · acceso a los productos", () => {
  const lucia = email("lucia");

  test("gratis con email: privacidad obligatoria, acceso por email y directo al curso", async ({ page }) => {
    await page.goto(FREE);
    await expect(page.getByText("Gratis", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("IVA incluido")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^(Pagar|Comprar)/ })).toHaveCount(0);

    await page.fill("#claim-name", "Lucía Prueba");
    await page.fill("#claim-email", lucia);
    // La casilla de privacidad empieza sin marcar y el servidor no deja seguir sin ella.
    await expect(page.getByLabel(/política de privacidad/)).not.toBeChecked();
    await expect(page.getByLabel(/Quiero recibir novedades/)).not.toBeChecked();
    await page.getByRole("button", { name: /Quiero el mini-curso/ }).click();
    await expect(page.getByText("necesitamos que aceptes la política de privacidad")).toBeVisible();
    expect(await prisma.order.count({ where: { buyerEmail: lucia } })).toBe(0);

    await page.getByLabel(/política de privacidad/).check();
    await page.getByLabel(/Quiero recibir novedades/).check();
    await page.getByRole("button", { name: /Quiero el mini-curso/ }).click();
    await expect(page.getByText("¡Listo! Revisa tu email")).toBeVisible();
    // En la demo los emails no salen: el buzón de demostración está a un clic.
    await expect(page.getByRole("link", { name: /Abrir el buzón de demostración/ })).toHaveAttribute("href", "/dev/email");

    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail: lucia }, include: { transactions: true } });
    expect(order.paymentProvider).toBe("free");
    expect(order.amountCents).toBe(0);
    expect(order.platformFeeCents).toBe(0);
    expect(order.transactions).toHaveLength(0);

    const mail = await accessEmailLink(lucia, "Empezar el curso");
    expect(mail.subject).toBe("Ya tienes acceso a «Mini-curso: tu carta natal en 3 pasos»");
    expect(mail.html).not.toContain("Enviado con Cirella");
    // El enlace personal abre una sesión limitada a este acceso y lleva directo al curso.
    await page.goto(mail.url);
    await page.waitForURL("**/area/courses/**");
    await expect(page.getByRole("heading", { name: "Mini-curso: tu carta natal en 3 pasos", level: 1 })).toBeVisible();
    await expect(page.getByText("Estás viendo solo este contenido.")).toBeVisible();
  });

  test("repetir con el mismo email reenvía el enlace y no duplica", async ({ page }) => {
    await page.goto(FREE);
    await page.fill("#claim-name", "Lucía Prueba");
    await page.fill("#claim-email", lucia);
    await page.getByLabel(/política de privacidad/).check();
    await page.getByRole("button", { name: /Quiero el mini-curso/ }).click();
    // Mismo mensaje que la primera vez: el formulario no revela quién está apuntado.
    await expect(page.getByText("¡Listo! Revisa tu email")).toBeVisible();
    expect(await prisma.order.count({ where: { buyerEmail: lucia } })).toBe(1);
    expect(await prisma.emailMessage.count({ where: { to: lucia, template: "ACCESS_GRANTED" } })).toBe(2);
  });

  test("las novedades solo cuentan cuando las confirma desde su email", async ({ page }) => {
    // Marcó la casilla en el formulario: queda pendiente, sin consentimiento todavía.
    const customer = () => prisma.customer.findFirstOrThrow({ where: { email: lucia } });
    expect((await customer()).marketingOptIn).toBe(false);
    const access = await accessEmailLink(lucia, "Empezar el curso");
    const confirm = await accessEmailLink(lucia, "Confirmar que quiero recibir novedades");
    // El enlace de novedades va después del botón principal.
    expect(access.html.indexOf("Empezar el curso")).toBeLessThan(access.html.indexOf("Confirmar que quiero recibir novedades"));
    await page.goto(confirm.url);
    await page.waitForURL("**/area/newsletter/confirm?pedido=**");
    // Abrir el enlace no confirma nada: hace falta el botón.
    expect((await customer()).marketingOptIn).toBe(false);
    await page.getByRole("button", { name: "Sí, quiero recibir novedades" }).click();
    await expect(page.getByRole("heading", { name: "Listo, recibirás sus novedades" })).toBeVisible();
    expect((await customer()).marketingOptIn).toBe(true);
  });

  test("pago en otra web: botón a la web externa con el clic medido y sin «IVA incluido»", async ({ page, context }) => {
    // La web externa no se visita de verdad.
    await context.route("https://calendly.com/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>Calendly</p>" }));
    // Sin duplicados en 30 minutos (lib/limits.ts): se olvidan los de antes para que este clic cuente.
    await prisma.rateLimit.deleteMany({ where: { key: { startsWith: "track:" } } });
    const product = await prisma.product.findFirstOrThrow({ where: { slug: "solar-return" } });
    const clicksBefore = await prisma.analyticsEvent.count({ where: { productId: product.id, type: "PRODUCT_CLICK" } });
    await page.goto(EXTERNAL);
    await expect(page.getByText("Pago en calendly.com").first()).toBeVisible();
    await expect(page.getByText("IVA incluido")).toHaveCount(0);
    const button = page.getByRole("link", { name: /Reservar en calendly\.com/ }).first();
    await expect(button).toHaveAttribute("href", "https://calendly.com/cirella/revolucion-solar");
    await expect(button).toHaveAttribute("target", "_blank");
    const popup = page.waitForEvent("popup");
    await button.click();
    await (await popup).close();
    await expect.poll(() => prisma.analyticsEvent.count({ where: { productId: product.id, type: "PRODUCT_CLICK" } })).toBeGreaterThan(clicksBefore);
  });

  test("panel: solicitud, gratis o externo, dar y quitar acceso, e inscripciones con CSV", async ({ page }) => {
    await ownerLogin(page);
    const free = await prisma.product.findFirstOrThrow({ where: { slug: "natal-chart-in-3-steps" } });
    await page.goto(`/panel/productos/${free.id}`);
    const modes = page.getByRole("radiogroup", { name: "Cómo se consigue" });
    await expect(modes.getByText("Gratis con email")).toBeVisible();
    await expect(modes.getByText("Pago en otra web")).toBeVisible();
    await expect(modes.getByText("Con solicitud")).toBeVisible();

    // Dar acceso a una persona que ha pagado en Hotmart.
    const eva = email("eva");
    await page.goto(`/panel/productos/${extProductId}`);
    await page.fill("#grant-name", "Eva Prueba");
    await page.fill("#grant-email", eva);
    await page.getByRole("button", { name: "Dar acceso" }).click();
    await expect(page.getByText(`${eva} ya tiene acceso`)).toBeVisible();
    // El formulario se vacía para la siguiente persona.
    await expect(page.locator("#grant-name")).toHaveValue("");
    await expect(page.locator("#grant-email")).toHaveValue("");
    const manual = await prisma.order.findFirstOrThrow({ where: { buyerEmail: eva }, include: { customer: true } });
    expect(manual.paymentProvider).toBe("manual");
    expect(manual.amountCents).toBe(0);
    const mail = await accessEmailLink(eva, "Empezar el curso");
    expect(mail.subject).toBe(`Ya tienes acceso a «Curso de prueba ${stamp}»`);

    // Quitar acceso: confirmación y el acceso queda retirado.
    await page.reload();
    await page.getByRole("button", { name: `Quitar acceso a ${eva}` }).click();
    await accept(page);
    await expect(page.getByText("Acceso retirado. Sus enlaces ya no funcionan.")).toBeVisible();
    const access = await prisma.access.findFirstOrThrow({ where: { userId: manual.customer!.userId, productId: extProductId } });
    expect(access.status).toBe("REVOKED");

    // Personas (antes «Inscripciones», /panel/ventas lleva aquí): quién se ha apuntado, y el CSV de inscripciones.
    await page.goto("/panel/ventas?rango=all");
    await page.waitForURL("**/panel/clientes");
    await expect(page.getByText("Lucía Prueba").first()).toBeVisible();
    const csv = await page.request.get("/panel/ventas/csv?rango=all");
    expect(csv.status()).toBe(200);
    const body = await csv.text();
    expect(body.split("\n")[0]).toContain("quiere_novedades");
    expect(body).toContain(lucia);
    expect(body).toContain(eva);
  });

  test("si le quitas el acceso gratis, volver a apuntarse no lo devuelve", async ({ page }) => {
    const rosa = email("rosa");
    await page.goto(FREE);
    await page.fill("#claim-name", "Rosa Prueba");
    await page.fill("#claim-email", rosa);
    await page.getByLabel(/política de privacidad/).check();
    await page.getByRole("button", { name: /Quiero el mini-curso/ }).click();
    await expect(page.getByText("¡Listo! Revisa tu email")).toBeVisible();
    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail: rosa }, include: { customer: true } });
    expect(await prisma.emailMessage.count({ where: { to: rosa, template: "ACCESS_GRANTED" } })).toBe(1);

    await ownerLogin(page);
    await page.goto(`/panel/productos/${order.productId}`);
    await page.getByRole("button", { name: `Quitar acceso a ${rosa}` }).click();
    await accept(page);
    await expect(page.getByText("Acceso retirado. Sus enlaces ya no funcionan.")).toBeVisible();
    const where = { userId: order.customer!.userId, productId: order.productId };
    expect((await prisma.access.findFirstOrThrow({ where })).status).toBe("REVOKED");

    // Otra vez el formulario con el mismo email (sin sesión): respuesta neutra, sin acceso ni email.
    await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
    await page.goto(FREE);
    await page.fill("#claim-name", "Rosa Prueba");
    await page.fill("#claim-email", rosa);
    await page.getByLabel(/política de privacidad/).check();
    await page.getByRole("button", { name: /Quiero el mini-curso/ }).click();
    await expect(page.getByText("¡Listo! Revisa tu email")).toBeVisible();
    expect((await prisma.access.findFirstOrThrow({ where })).status).toBe("REVOKED");
    expect(await prisma.emailMessage.count({ where: { to: rosa, template: "ACCESS_GRANTED" } })).toBe(1);
    expect(await prisma.order.count({ where: { buyerEmail: rosa } })).toBe(1);
  });
});
