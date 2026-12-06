import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";
import { lauraSessionLabel } from "./demo-data";
import { freeTimes, pickDay } from "./slots";

/**
 * Instagram → página → producto → solicitud → acceso → clienta recurrente.
 * Recorre el flujo completo como lo haría una creadora nueva y su primera clienta. La web no cobra
 * (lib/requests.ts): la clienta escribe una carta, la creadora lo habla por email y lo confirma en Personas.
 */

const stamp = Date.now().toString().slice(-6);
const username = `luna${stamp}`;
const creatorEmail = `creadora${stamp}@example.com`;
const buyerEmail = `compradora${stamp}@example.com`;

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** Rellena y envía la carta de solicitud (/…/request). */
async function sendLetter(page: Page, name: string, email: string) {
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="privacy"]').check();
  await page.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
}

test.describe.serial("Flujo principal", () => {
  test("1. Landing → registro → onboarding de 10 pasos → «Tu página está lista»", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("negocio completo");
    await page.getByRole("link", { name: "Crear mi página" }).first().click();
    await page.waitForURL("**/signup**");

    await page.fill("#email", creatorEmail);
    await page.fill("#password", "secreto123");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await page.waitForURL("**/onboarding");

    const next = page.getByRole("button", { name: /Continuar|Lo haré más tarde/ });
    // 2. Usuario: sin aceptar los Términos del servicio no se puede seguir.
    await page.getByPlaceholder("tunombre").fill(username);
    await expect(page.getByText("✓ Disponible")).toBeVisible();
    await expect(next).toBeDisabled();
    await page.getByLabel(/Acepto los Términos del servicio/).check();
    await next.click();
    // 3. Foto (se puede omitir)
    await expect(page.getByText("Sube tu foto")).toBeVisible();
    await next.click();
    // 4. Nombre
    await page.getByPlaceholder("Cirella").fill("Luna Prueba");
    await next.click();
    // 5. Categoría
    await page.getByRole("button", { name: /Tarot y oráculos/ }).click();
    await next.click();
    // 6. Colores
    await expect(page.getByText("Tus colores")).toBeVisible();
    await next.click();
    // 7. Tu primer producto: nombre, descripción y precio (sin precio no se sigue).
    await expect(page.getByRole("heading", { name: "Tu primer producto" })).toBeVisible();
    await page.getByPlaceholder("Lectura de Astrología").fill("Tirada de tarot en PDF");
    await page.getByPlaceholder("Qué recibe tu clienta").fill("Tres cartas y su interpretación.");
    await expect(next).toBeDisabled();
    await page.getByPlaceholder("49").fill("29");
    await next.click();
    // 8. Cómo se entrega: sin nada que entregar no se puede seguir (salvo «Lo añado más tarde»).
    await expect(page.getByRole("heading", { name: "¿Cómo lo entregas?" })).toBeVisible();
    await expect(next).toBeDisabled();
    await page.getByRole("button", { name: /Lo preparo yo para cada clienta/ }).click();
    await page.getByLabel("¿Qué recibirá y cuándo?").fill("Te envío la tirada en PDF en 3 días.");
    await next.click();
    // 9. Datos legales de quien vende (obligatorios, con el NIF validado) y la cuenta (simulada).
    await page.getByLabel("Nombre y apellidos").fill("Luna Prueba García");
    await page.getByLabel("NIF / NIE / CIF").fill("12345678A");
    await page.getByLabel("Dirección").fill("Calle Mayor 1, 3.º A");
    await page.getByLabel("Código postal").fill("28001");
    await page.getByLabel("Ciudad").fill("Madrid");
    await page.getByRole("button", { name: "Conectar con Stripe" }).click();
    await expect(page.getByText("Revisa el NIF: la letra no coincide")).toBeVisible();
    await page.getByLabel("NIF / NIE / CIF").fill("12345678Z");
    await page.getByRole("button", { name: "Conectar con Stripe" }).click();
    await page.waitForURL("**/test-payment/account**");
    await page.getByRole("button", { name: "Verificar al instante" }).click();
    await page.waitForURL("**/onboarding");
    // 10. Publicar
    await expect(page.getByRole("heading", { name: /Todo listo/ })).toBeVisible();
    await page.getByRole("button", { name: "Publicar mi página" }).click();
    await page.waitForURL("**/onboarding/lista");
    await expect(page.getByRole("heading", { name: "Tu página está lista" })).toBeVisible();
    await expect(page.getByText(`/${username}`).first()).toBeVisible();
    for (const b of ["Copiar enlace", "Instagram", "WhatsApp", "Telegram", "Ver página"]) await expect(page.getByText(b, { exact: true }).first()).toBeVisible();
  });

  test("2. Clienta sin cuenta: página → producto → carta de solicitud", async ({ page }) => {
    await page.goto(`/${username}`);
    await expect(page.getByRole("heading", { name: "Luna Prueba" }).first()).toBeVisible();
    await page.getByRole("link", { name: /Tirada de tarot/ }).first().click();
    await expect(page.getByRole("heading", { name: "Tirada de tarot en PDF" }).first()).toBeVisible();
    await page.getByRole("link", { name: /Escríbeme para pedirlo/ }).first().click();
    await page.waitForURL(`**/${username}/**/request`);
    await sendLetter(page, "Paula Compradora", buyerEmail);
    await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    // Nada cobrado: un pedido de 0 € pendiente de que la creadora lo confirme.
    const prisma = new PrismaClient();
    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail } });
    await prisma.$disconnect();
    expect([order.status, order.amountCents]).toEqual(["REQUESTED", 0]);
  });

  test("3. La creadora la ve en Personas, la confirma y la clienta entra a su contenido", async ({ page, browser }) => {
    await page.goto("/login");
    await page.fill("#email", creatorEmail);
    await page.fill("#password", "secreto123");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/login"));
    const prisma = new PrismaClient();
    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail } });
    await page.goto("/panel/clientes");
    const card = page.locator(`article[data-request="${order.id}"]`);
    await expect(card).toContainText("Paula Compradora");
    await card.getByRole("button", { name: /Confirmar y dar/ }).click();
    await page.getByRole("dialog", { name: "Confirmar" }).getByRole("button").last().click();
    await expect(page.getByText(/^Confirmada/)).toBeVisible();

    // Le llega su enlace personal: abre su compra, y solo esa.
    const mail = await prisma.emailMessage.findFirstOrThrow({ where: { to: buyerEmail, template: "ACCESS_GRANTED" }, orderBy: { createdAt: "desc" } });
    await prisma.$disconnect();
    const link = [...mail.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")).find((u) => /\/auth\/link\?t=/.test(u));
    expect(link, "el email lleva su enlace personal").toBeTruthy();
    const buyer = await (await browser.newContext()).newPage();
    await buyer.goto(link!);
    await buyer.waitForURL("**/area/**");
    await expect(buyer.getByText("Tirada de tarot en PDF").first()).toBeVisible();
    // Para ver todas sus compras tiene que demostrar que el email es suyo.
    await buyer.goto("/area/purchases");
    await expect(buyer).toHaveURL(/\/login/);
    await buyer.context().close();
  });

  test("4. Demo: la clienta de Cirella ve su curso a medias, su sesión y su PDF", async ({ page }) => {
    await demoLogin(page, "Laura Martín");
    await page.goto("/area/courses");
    // Los cursos van agrupados por método (plegados): la tarjeta lleva su progreso, a medias (la demo la deja en 3;
    // otras pruebas pueden haberla hecho avanzar).
    const card = page.locator(`a[href^="/area/courses/"]`, { hasText: "Conócete a través de tu energía" });
    await expect(card).toContainText(/\d+\/\d+/);
    const [done, total] = (await card.textContent())!.match(/(\d+)\/(\d+)/)!.slice(1).map(Number);
    expect(done).toBeGreaterThanOrEqual(3);
    expect(done).toBeLessThan(total);
    await page.goto("/area/sessions");
    await expect(page.getByText(await lauraSessionLabel()).first()).toBeVisible();
    // El PDF de su curso (el cuaderno de trabajo) se descarga.
    const prisma = new PrismaClient();
    const file = await prisma.productFile.findFirstOrThrow({ where: { kind: "PDF", product: { slug: "know-your-energy", creator: { username: "ana" } } } });
    await prisma.$disconnect();
    const res = await page.request.get(`/api/download/${file.id}`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("pdf");
  });

  test("5. Multi-tenant: Cirella no puede abrir productos ni archivos de María; Laura tampoco", async ({ page }) => {
    const prisma = new PrismaClient();
    const maria = await prisma.creator.findUniqueOrThrow({ where: { username: "maria" } });
    const product = await prisma.product.findFirstOrThrow({ where: { creatorId: maria.id } });
    const file = await prisma.productFile.findFirstOrThrow({ where: { creatorId: maria.id } });
    const customer = await prisma.customer.findFirstOrThrow({ where: { creatorId: maria.id } });
    await prisma.$disconnect();

    await demoLogin(page, "Cirella");
    await expect(page).toHaveURL(/\/panel/);
    expect((await page.request.get(`/panel/productos/${product.id}`)).status()).toBe(404);
    expect((await page.request.get(`/panel/clientes/${customer.id}`)).status()).toBe(404);
    expect((await page.request.get(`/api/download/${file.id}`)).status()).toBe(403);

    await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
    await demoLogin(page, "Laura Martín");
    expect((await page.request.get(`/api/download/${file.id}`)).status()).toBe(403);
  });

  test("6. Seguridad: registrarse con el email de una compradora no da acceso a su cuenta", async ({ page }) => {
    // Carmen compró como invitada: su cuenta no tiene contraseña.
    await page.goto("/signup");
    await page.fill("#email", "carmen@example.com");
    await page.fill("#password", "intrusa1234");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await expect(page.getByText(/Ya tienes una cuenta con este email/)).toBeVisible();
    await expect(page).toHaveURL(/\/signup/);
    await page.goto("/area");
    await expect(page).toHaveURL(/\/login/);
  });

  test("7. Panel móvil: el menú abre sin errores y «Más» lleva al inicio", async ({ page }) => {
    await demoLogin(page, "Cirella");
    const res = await page.goto("/panel/mas");
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(/\/panel$/);
    await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
    // En la plataforma el borde de abajo lleva «Clientes» y «Ventas».
    await expect(page.getByRole("navigation", { name: "Personas" }).locator(`a[href="/panel/clientes"]`)).toBeVisible();
  });

  test("8. Una sesión: la hora elegida es la que se guarda, aunque cambie de día antes de enviar", async ({ page }) => {
    await page.goto("/ana/one-on-one/request");
    await pickDay(page, 1);
    await freeTimes(page).first().click();
    // Cambia de día antes de enviar: la solicitud se queda con el día nuevo.
    const dayNumber = await pickDay(page, 2);
    await expect(page.getByRole("radiogroup", { name: new RegExp(`Horas libres el .*\\b${dayNumber} de `) })).toBeVisible();
    await freeTimes(page).first().click();
    await expect(freeTimes(page).first()).toBeChecked();
    const email = `rocio${stamp}@example.com`;
    await sendLetter(page, "Rocío Reintento", email);
    await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    const prisma = new PrismaClient();
    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail: email } });
    await prisma.order.delete({ where: { id: order.id } });
    await prisma.$disconnect();
    const slot = new Date((order.metadata as { slotStart: string }).slotStart);
    expect(new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric" }).format(slot)).toBe(dayNumber);
  });
});
