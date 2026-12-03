import { expect, test, type Page } from "@playwright/test";

/**
 * Fiabilidad: un fallo del proveedor de email no rompe una solicitud (la web no cobra: lib/requests.ts), el envío queda a la vista
 * (panel de la creadora y /admin/envios) y se puede reintentar o descartar; las páginas de error
 * y de «no encontrado» de una creadora llevan su plantilla; /api/health responde.
 * El proveedor «log» simula un fallo transitorio con las direcciones +fallo.
 */

const stamp = Date.now().toString().slice(-6);
const buyerEmail = `paula+fallo${stamp}@example.com`;

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** Las ventanas de confirmación del panel son de la propia página (components/ui/ask-confirm.ts). */
async function accept(page: Page) {
  await page.getByRole("dialog", { name: "Confirmar" }).getByRole("button").last().click();
}

test.describe.serial("Fiabilidad", () => {
  test("una solicitud se guarda aunque el email «He recibido tu mensaje» falle", async ({ page }) => {
    await page.goto("/ana/know-your-energy/request");
    await page.locator('input[name="name"]').fill("Paula Fallo");
    await page.locator('input[name="email"]').fill(buyerEmail);
    await page.locator('input[name="privacy"]').check();
    await page.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
    await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
  });

  test("la creadora ve que el email se está reintentando", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await page.goto("/panel/automatizaciones");
    // Su registro de envíos: el «He recibido tu mensaje» de Paula.
    const rows = page.locator("div.px-4.py-3", { hasText: buyerEmail });
    await expect(rows.filter({ hasText: /Reintentando|No entregado/ })).toHaveCount(1);
  });

  test("/admin/envios: reintentar y descartar un envío fallido", async ({ page }) => {
    await demoLogin(page, "Superadmin");
    await page.goto("/admin/envios?ver=reintentando");
    await expect(page.getByRole("heading", { name: "Envíos fallidos" })).toBeVisible();
    const row = page.locator("li", { hasText: buyerEmail });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Intento 1 de 6");

    // Reintentar vuelve a empezar la cuenta: el proveedor vuelve a fallar → intento 1 de 6.
    await row.getByRole("button", { name: "Reintentar ahora" }).click();
    await expect(page.getByText("Reintento lanzado")).toBeVisible();
    await expect(page.locator("li", { hasText: buyerEmail })).toContainText("Intento 1 de 6");

    await page.locator("li", { hasText: buyerEmail }).getByRole("button", { name: "Descartar" }).click();
    await accept(page);
    await expect(page.getByText("Envío descartado")).toBeVisible();
    await expect(page.locator("li", { hasText: buyerEmail })).toHaveCount(0);
  });

  test("error con la plantilla de la creadora", async ({ page }) => {
    await page.goto("/ana/_prueba-error");
    await expect(page.getByRole("heading", { name: "Vaya, algo ha fallado al cargar esta página" })).toBeVisible();
    await expect(page.locator("header").getByText("Cirella")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
    await page.getByRole("link", { name: "Volver a la página de Cirella" }).click();
    // Con el español elegido, la página va en /es/ana.
    await page.waitForURL((u) => u.pathname.replace(/^\/es(?=\/|$)/, "") === "/ana");
  });

  test("404 con la marca de la creadora y 404 neutro", async ({ page }) => {
    const res = await page.goto("/ana/producto-que-no-existe");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Este contenido ya no está disponible" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver la página de Cirella" })).toBeVisible();

    await page.goto("/usuaria-inexistente-xyz");
    await expect(page.getByRole("heading", { name: "Esta página no existe… todavía" })).toBeVisible();
  });

  test("/api/health responde y /api/cron exige el secreto", async ({ request }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(health.headers()["cache-control"]).toContain("no-store");
    const body = await health.json();
    expect(body).toMatchObject({ ok: true, db: "ok", cron: { estado: "sin-configurar" } });

    const cron = await request.get("/api/cron");
    expect(cron.status()).toBe(401);
  });
});
