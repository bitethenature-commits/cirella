import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

/**
 * Límites de intentos (lib/limits.ts): login, enlace mágico, solicitudes (la web no cobra: lib/requests.ts) y horarios.
 * En e2e no hay proxy y Next respeta la X-Forwarded-For que llega, así que cada bloque usa su
 * propia «conexión» y no gasta el cupo de las demás pruebas (que llegan desde localhost, que fuera
 * de producción no cuenta). Las claves de Turnstile no están configuradas: solo límites, sin captcha.
 */

const stamp = Date.now().toString().slice(-6);
const prisma = new PrismaClient();
const REQUESTER = `solicitudes${stamp}@example.com`;

/** Envía la carta de solicitud de la ficha (/…/request). */
async function sendRequest(page: Page, email: string) {
  await page.goto("/ana/know-your-energy/request");
  await page.locator('input[name="name"]').fill("Prueba Límites");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="privacy"]').check();
  await page.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
}

test.afterAll(async () => {
  await prisma.emailMessage.deleteMany({ where: { OR: [{ to: REQUESTER }, { replyTo: REQUESTER }] } });
  await prisma.order.deleteMany({ where: { buyerEmail: REQUESTER } });
  await prisma.$disconnect();
});

test.describe.serial("Login con contraseña", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.71" } });

  test("5 contraseñas erróneas y el 6.º intento se corta (con un email sin cuenta)", async ({ page }) => {
    const email = `nadie${stamp}@example.com`;
    // Cada intento en una página recién cargada: el mensaje que se ve es el de ese intento.
    for (let i = 1; i <= 6; i++) {
      await page.goto("/login");
      await page.fill("#email", email);
      await page.fill("#password", `incorrecta-${i}`);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      if (i <= 5) await expect(page.getByText("Email o contraseña incorrectos.")).toBeVisible();
    }
    await expect(page.getByText(/Demasiados intentos con este email/)).toBeVisible();
    await expect(page.getByText(/entra con un enlace mágico/)).toBeVisible();
  });
});

test.describe.serial("Enlace mágico", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.72" } });

  test("3 enlaces para el mismo email y el 4.º se corta", async ({ page }) => {
    for (let i = 1; i <= 4; i++) {
      await page.goto("/login");
      await page.getByRole("button", { name: "Enlace por email" }).click();
      await page.fill("#ml-email", `enlaces${stamp}@example.com`);
      await page.getByRole("button", { name: "Enviarme el enlace" }).click();
      if (i <= 3) await expect(page.getByText(/Te hemos enviado un enlace/)).toBeVisible();
    }
    await expect(page.getByText(/Ya te hemos enviado varios enlaces/)).toBeVisible();
    await expect(page.getByText(/Te hemos enviado un enlace/)).toHaveCount(0);
  });
});

test.describe.serial("Solicitudes", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.73" } });

  test("5 solicitudes con el mismo email y la 6.ª se corta, sin crear nada", async ({ page }) => {
    for (let i = 1; i <= 5; i++) {
      await sendRequest(page, REQUESTER);
      await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    }
    await sendRequest(page, REQUESTER);
    await expect(page.locator("p[role=alert]")).toContainText(/(vuelve a pedirlo|Prueba de nuevo) en \d+ (minutos?|horas?)/);
    await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toHaveCount(0);
    expect(await prisma.order.count({ where: { buyerEmail: REQUESTER } })).toBe(5);
    // Las claves de Turnstile no están configuradas: nunca hay captcha.
    expect(await page.locator("#cf-turnstile-script").count()).toBe(0);
  });
});

test.describe.serial("Horarios", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.75" } });

  test("si /api/slots responde 429, la solicitud lo dice sin romperse", async ({ page }) => {
    await page.route("**/api/slots**", (route) =>
      route.fulfill({ status: 429, headers: { "Retry-After": "30" }, contentType: "application/json", body: JSON.stringify({ error: "Demasiadas peticiones. Espera un momento." }) }),
    );
    await page.goto("/ana/one-on-one/request");
    await expect(page.getByText("No hemos podido cargar los horarios. Recarga la página en unos segundos.")).toBeVisible();
    await expect(page.getByText(/No hay huecos disponibles/)).toHaveCount(0);
    // El resto de la carta sigue ahí, y se puede pedir hablando la fecha por email.
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.getByRole("button", { name: /Enviar mi mensaje a/ })).toBeVisible();
    await expect(page.getByText("Prefiero que hablemos la fecha por email")).toBeVisible();
  });

  test("y la ruta real corta con 429 y Retry-After tras 60 peticiones en un minuto", async ({ request }) => {
    const statuses: number[] = [];
    let retryAfter: string | undefined;
    for (let i = 0; i < 61; i++) {
      const res = await request.get("/api/slots?productId=no-existe", { headers: { "x-forwarded-for": "203.0.113.76" } });
      statuses.push(res.status());
      retryAfter ??= res.headers()["retry-after"];
    }
    expect(statuses.slice(0, 60).every((s) => s === 404)).toBe(true);
    expect(statuses[60]).toBe(429);
    expect(Number(retryAfter)).toBeGreaterThan(0);
  });
});
