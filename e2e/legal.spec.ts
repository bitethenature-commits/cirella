import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/**
 * Cumplimiento legal. La web no cobra (lib/requests.ts): lo que se pide va por una carta de solicitud.
 *   · solicitud: quién trata los datos, la casilla de privacidad obligatoria y la de novedades sin marcar;
 *   · quién vende en la ficha de una sesión y su política de cambios en la página legal;
 *   · pie con los enlaces legales, página legal de la creadora y páginas legales de la plataforma;
 *   · métricas sin cookies ni almacenamiento en el navegador;
 *   · datos legales y textos editables en el panel;
 *   · novedades por email: la creadora lo ve y la compradora lo retira desde su cuenta.
 * Cada prueba deja los datos de demostración como estaban.
 */

const prisma = new PrismaClient();
const stamp = Date.now().toString().slice(-6);
const buyerName = "Nora Novedades";
const buyerEmail = `nora${stamp}@example.com`;

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

test.describe.serial("Cumplimiento legal", () => {
  test("solicitud: quién trata los datos, privacidad obligatoria y novedades sin marcar", async ({ page, browser }) => {
    await page.goto("/ana/gene-keys/request");
    const privacy = page.locator('input[name="privacy"]');
    const news = page.locator('input[name="newsletter"]');
    // La casilla nombra a quien trata los datos (su nombre legal) y enlaza a su privacidad.
    await expect(page.getByText(/Acepto que Cirella use mis datos para responder a este mensaje/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Privacidad", exact: true }).first()).toHaveAttribute("href", "/ana/legal#privacidad");
    await expect(privacy).not.toBeChecked();
    await expect(news).not.toBeChecked();
    await page.locator('input[name="name"]').fill(buyerName);
    await page.locator('input[name="email"]').fill(buyerEmail);
    // Sin la casilla de privacidad no se puede enviar.
    const send = page.getByRole("button", { name: /Enviar mi mensaje a/ });
    await expect(send).toBeDisabled();
    await expect(page.getByText("Marca la casilla de privacidad para poder enviarlo.")).toBeVisible();
    await privacy.check();
    await news.check();
    await send.click();
    await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail } });
    expect(order.status).toBe("REQUESTED");
    expect(order.marketingOptIn).toBe(true);

    // Cirella la confirma: queda como clienta, con las novedades aceptadas (las usa la última prueba).
    const ana = await (await browser.newContext()).newPage();
    await demoLogin(ana, "Cirella");
    await ana.goto("/panel/clientes");
    await ana.locator(`article[data-request="${order.id}"]`).getByRole("button", { name: /Confirmar y dar/ }).click();
    await ana.getByRole("dialog", { name: "Confirmar" }).getByRole("button").last().click();
    await expect(ana.getByText(/^Confirmada/)).toBeVisible();
    await ana.context().close();
    expect((await prisma.customer.findFirstOrThrow({ where: { email: buyerEmail } })).marketingOptIn).toBe(true);
  });

  test("sesiones: quién vende en la ficha y la política de cambios en su página legal", async ({ page }) => {
    await page.goto("/ana/one-on-one");
    await expect(page.getByText("Titular de la web y de las ventas:")).toBeVisible();
    // La política de cambios ya no va en la ficha: en «Cambios y reembolsos» (y en el email de la reserva).
    await page.goto("/ana/legal#reembolsos");
    await expect(page.getByText(/Cambios gratis hasta 24 h antes desde tu área de cliente/)).toBeVisible();
  });

  test("pie legal en la página de la creadora y página legal completa", async ({ page }) => {
    await page.goto("/ana");
    const footer = page.getByRole("navigation", { name: "Información legal" });
    for (const name of ["Aviso legal", "Condiciones", "Privacidad", "Cookies"]) await expect(footer.getByRole("link", { name })).toBeVisible();
    await footer.getByRole("link", { name: "Aviso legal" }).click();
    // En español la dirección pasa a /es/ana/legal y hoy pierde el #aviso por el camino (los enlaces van sin el idioma).
    await expect(page).toHaveURL(/\/ana\/legal(#aviso)?$/);
    for (const name of ["Aviso legal", "Condiciones de venta", "Cambios y reembolsos", "Privacidad", "Cookies"])
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Formulario de desistimiento" })).toBeVisible();
    await expect(page.getByText("12345678Z").first()).toBeVisible();
    await expect(page.getByText(/Responsable/).first()).toBeVisible();
  });

  test("páginas legales de la plataforma, pie de la portada y registro", async ({ page }) => {
    for (const [path, h1] of [["/terms", "Términos del servicio para creadoras"], ["/privacy", "Política de privacidad"], ["/legal-notice", "Aviso legal"]]) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: h1 })).toBeVisible();
    }
    await page.goto("/terms#encargo");
    await expect(page.locator("#encargo")).toHaveText("Encargo de tratamiento (art. 28 RGPD)");
    await page.goto("/legal-notice");
    await expect(page.getByText("Cirella Demo S.L.")).toBeVisible();

    await page.goto("/");
    const footer = page.locator("footer").last();
    for (const name of ["Términos", "Privacidad", "Aviso legal"]) await expect(footer.getByRole("link", { name })).toBeVisible();
    await page.goto("/signup");
    await expect(page.getByRole("link", { name: "Términos del servicio" })).toHaveAttribute("href", "/terms");
    await expect(page.getByRole("link", { name: "Política de privacidad" })).toHaveAttribute("href", "/privacy");
  });

  test("las visitas se miden sin cookies ni nada guardado en el navegador", async ({ browser }) => {
    const context = await browser.newContext();
    // Una cookie de visitante de versiones anteriores se borra en la primera visita.
    await context.addCookies([{ name: "cv_id", value: "00000000-0000-0000-0000-000000000000", domain: "localhost", path: "/" }]);
    const page = await context.newPage();
    const tracked = page.waitForResponse((r) => r.url().endsWith("/api/track") && r.request().method() === "POST");
    await page.goto("/ana");
    expect((await tracked).status()).toBe(204);
    expect((await context.cookies()).map((c) => c.name)).not.toContain("cv_id");
    expect(await page.evaluate(() => sessionStorage.length + localStorage.length)).toBe(0);
    await context.close();
  });

  test("panel: datos legales con NIF validado y textos editables con «Restaurar plantilla»", async ({ page }) => {
    const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
    try {
      await demoLogin(page, "Cirella");
      await page.goto("/panel/ajustes/legal");
      await expect(page.getByRole("heading", { name: "Datos legales" })).toBeVisible();
      await expect(page.getByText("Completos", { exact: true })).toBeVisible();
      await page.getByLabel("NIF / NIE / CIF").fill("12345678A");
      await page.getByRole("button", { name: "Guardar datos legales" }).click();
      await expect(page.getByText(/la letra no coincide/)).toBeVisible();
      await page.getByLabel("NIF / NIE / CIF").fill("12345678Z");
      await page.getByRole("button", { name: "Guardar datos legales" }).click();
      await expect(page.getByText("Datos legales guardados")).toBeVisible();

      await page.locator("summary", { hasText: "Condiciones de venta" }).click();
      const terms = page.getByLabel("Condiciones de venta", { exact: true });
      await terms.fill(`${await terms.inputValue()}\n\n## 9. Cláusula de prueba\nTexto de prueba ${stamp}.`);
      await page.getByRole("button", { name: "Guardar textos" }).first().click();
      await expect(page.getByText("Textos guardados")).toBeVisible();
      await page.goto("/ana/legal");
      await expect(page.getByText("9. Cláusula de prueba")).toBeVisible();

      await page.goto("/panel/ajustes/legal");
      await page.locator("summary", { hasText: "Condiciones de venta" }).click();
      await page.getByRole("button", { name: "Restaurar plantilla" }).click();
      await expect(page.getByText("Plantilla restaurada")).toBeVisible();
      await page.goto("/ana/legal");
      await expect(page.getByText("9. Cláusula de prueba")).toHaveCount(0);
    } finally {
      await prisma.creator.update({ where: { id: ana.id }, data: { legalTaxId: ana.legalTaxId, legalTerms: ana.legalTerms } });
    }
  });

  test("novedades por email: la creadora lo ve y la compradora lo retira desde su cuenta", async ({ page, browser }) => {
    await demoLogin(page, "Cirella");
    // En su ficha de Personas se ve que acepta novedades.
    const customer = await prisma.customer.findFirstOrThrow({ where: { email: buyerEmail } });
    await page.goto(`/panel/clientes/${customer.id}`);
    await expect(page.getByText(/Acepta novedades por email/)).toBeVisible();

    // La compradora entra con un enlace por email (su cuenta no tiene contraseña).
    const buyer = await (await browser.newContext()).newPage();
    const since = new Date();
    await buyer.goto("/login");
    await buyer.getByRole("button", { name: "Enlace por email" }).click();
    await buyer.fill("#ml-email", buyerEmail);
    await buyer.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(buyer.getByText(/Te hemos enviado un enlace/)).toBeVisible();
    const mail = await prisma.emailMessage.findFirstOrThrow({ where: { to: buyerEmail, template: "MAGIC_LINK", createdAt: { gte: since } }, orderBy: { createdAt: "desc" } });
    const url = mail.html.match(/<a href="([^"]+)"[^>]*>Entrar a mi cuenta<\/a>/)![1].replace(/&amp;/g, "&");
    await buyer.goto(url);
    await buyer.getByRole("button", { name: "Entrar", exact: true }).click();
    await buyer.waitForURL("**/area/courses");

    await buyer.goto("/area/settings");
    const card = buyer.getByRole("region", { name: "Novedades por email" });
    await expect(card.getByText("Cirella")).toBeVisible();
    await card.getByRole("button", { name: "Dejar de recibir" }).click();
    await expect(card.getByText("No recibes novedades de ninguna creadora.")).toBeVisible();
    await buyer.context().close();

    const after = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
    expect(after.marketingOptIn).toBe(false);
    expect(after.marketingOptInAt).toBeNull();
    await page.reload();
    await expect(page.getByText(/Acepta novedades por email/)).toHaveCount(0);
  });
});
