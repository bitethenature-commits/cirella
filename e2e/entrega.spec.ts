import { expect, test, type Page } from "@playwright/test";

/**
 * Entrega de una lectura (producto digital) desde el onboarding (lib/delivery.ts). Las lecturas se preparan siempre a
 * mano y se envían por email, y la web no cobra (lib/requests.ts): su ficha lo dice («Preparada personalmente para ti»,
 * «Escríbeme para pedirlo») elija lo que elija en el paso 8 «¿Cómo lo entregas?». Lo que cambia es el resumen y lo que
 * enseña la ficha:
 *   · «Lo añado más tarde»: «Entrega pendiente» en el resumen, y se publica igual (es un aviso, no bloquea);
 *   · «Subir el archivo ahora»: «1 archivo descargable» en el resumen y el archivo en la ficha;
 *   · «Lo preparo yo para cada clienta»: sus instrucciones en «Cómo lo recibes», y se pide con la carta de solicitud.
 */

let seq = 0;
function uniqueUser() {
  const stamp = `${Date.now().toString().slice(-6)}${seq++}`;
  return { username: `entrega${stamp}`, email: `entrega${stamp}@example.com` };
}

const TITLE = "Tirada de 3 cartas";
const SLUG = "tirada-de-3-cartas";
const INSTRUCTIONS = "Te envío la interpretación en PDF por email en 3 días";

/**
 * Alta de una creadora con un producto digital de 19 € hasta el resumen final (paso 10), con los
 * cobros conectados. En el paso 8 ejecuta `delivery`.
 */
async function onboard(page: Page, username: string, email: string, delivery: (page: Page) => Promise<void>) {
  await page.goto("/signup");
  await page.fill("#email", email);
  await page.fill("#password", "secreto123");
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await page.waitForURL("**/onboarding");

  const next = page.getByRole("button", { name: /Continuar|Lo haré más tarde/ });
  await page.getByPlaceholder("tunombre").fill(username);
  await expect(page.getByText("✓ Disponible")).toBeVisible();
  await page.getByLabel(/Acepto los Términos del servicio/).check();
  await next.click();
  await expect(page.getByText("Sube tu foto")).toBeVisible();
  await next.click();
  await page.getByPlaceholder("Cirella").fill("Vera Tarot");
  await next.click();
  await page.getByRole("button", { name: /Tarot y oráculos/ }).click();
  await next.click();
  await expect(page.getByText("Tus colores")).toBeVisible();
  await next.click();
  await page.getByPlaceholder("Lectura de Astrología").fill(TITLE);
  await page.getByPlaceholder("Qué recibe tu clienta").fill("Pasado, presente y futuro con su interpretación.");
  await page.getByPlaceholder("49").fill("19");
  await next.click();

  // 8. ¿Cómo lo entregas?
  await expect(page.getByRole("heading", { name: "¿Cómo lo entregas?" })).toBeVisible();
  await expect(next).toBeDisabled();
  await delivery(page);
  await next.click();

  // 9. Datos legales y cuenta de cobro (simulada); la vuelta de Stripe deja el asistente en el paso 10.
  await page.getByLabel("Nombre y apellidos").fill("Vera Tarot Gómez");
  await page.getByLabel("NIF / NIE / CIF").fill("12345678Z");
  await page.getByLabel("Dirección").fill("Calle Luna 3");
  await page.getByLabel("Código postal").fill("28004");
  await page.getByLabel("Ciudad").fill("Madrid");
  await page.getByRole("button", { name: "Conectar con Stripe" }).click();
  await page.waitForURL("**/test-payment/account**");
  await page.getByRole("button", { name: "Verificar al instante" }).click();
  await page.waitForURL("**/onboarding");
  await expect(page.getByRole("heading", { name: /Todo listo/ })).toBeVisible();
}

async function publish(page: Page) {
  await page.getByRole("button", { name: "Publicar mi página" }).click();
  await page.waitForURL("**/onboarding/lista");
  await expect(page.getByRole("heading", { name: "Tu página está lista" })).toBeVisible();
}

test.describe("Entrega de productos", () => {
  /** La ficha de la lectura, vista por otra visitante (sin la sesión de la creadora). */
  async function productPage(page: Page, username: string) {
    const buyer = await (await page.context().browser()!.newContext()).newPage();
    await buyer.goto(`/${username}/${SLUG}`);
    await expect(buyer.getByRole("heading", { name: TITLE }).first()).toBeVisible();
    await expect(buyer.getByText("Preparada personalmente para ti")).toBeVisible();
    await expect(buyer.getByText(/Sin pagar nada aquí/)).toBeVisible();
    await expect(buyer.getByText("Acceso inmediato tras el pago")).toHaveCount(0);
    return buyer;
  }

  test("«Lo añado más tarde»: «Entrega pendiente» en el resumen, y se publica igual", async ({ page }) => {
    const { username, email } = uniqueUser();
    await onboard(page, username, email, async (p) => {
      await p.getByRole("button", { name: "Lo añado más tarde" }).click();
    });
    await expect(page.getByText("Entrega pendiente")).toBeVisible();
    await publish(page);
    const buyer = await productPage(page, username);
    await buyer.context().close();
  });

  test("«Subir el archivo ahora»: «1 archivo descargable» y el archivo en la ficha", async ({ page }) => {
    const { username, email } = uniqueUser();
    await onboard(page, username, email, async (p) => {
      await p.getByRole("button", { name: /Subir el archivo ahora/ }).click();
      await p
        .locator('input[type=file][accept^=".pdf"]')
        .setInputFiles({ name: "tirada.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
      await expect(p.getByText("tirada.pdf")).toBeVisible();
    });
    await expect(page.getByText("1 archivo descargable")).toBeVisible();
    await publish(page);
    const buyer = await productPage(page, username);
    await expect(buyer.getByText("tirada.pdf")).toBeVisible();
    await buyer.context().close();
  });

  test("«Lo preparo yo para cada clienta»: sus instrucciones en la ficha y se pide con la carta", async ({ page }) => {
    const { username, email } = uniqueUser();
    await onboard(page, username, email, async (p) => {
      await p.getByRole("button", { name: /Lo preparo yo para cada clienta/ }).click();
      await p.getByLabel("¿Qué recibirá y cuándo?").fill(INSTRUCTIONS);
    });
    await expect(page.getByText("Entrega: lo preparas tú")).toBeVisible();
    await publish(page);

    const buyer = await productPage(page, username);
    await expect(buyer.getByRole("heading", { name: "Cómo lo recibes" })).toBeVisible();
    await expect(buyer.getByText(INSTRUCTIONS)).toBeVisible();
    // Se pide escribiéndole: la carta de solicitud, sin pago.
    await buyer.getByRole("link", { name: /Escríbeme para pedirlo/ }).first().click();
    await buyer.waitForURL(`**/${username}/${SLUG}/request`);
    await buyer.locator('input[name="name"]').fill("Irene Pide");
    await buyer.locator('input[name="email"]').fill(`irene-${username}@example.com`);
    await buyer.locator('input[name="privacy"]').check();
    await buyer.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
    await expect(buyer.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    await buyer.context().close();
  });
});
