import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { lauraSessionLabel } from "./demo-data";
import { freeTimes, pickDay } from "./slots";

/**
 * Reembolsar, cancelar y cambiar de fecha avisando a la clienta. La web ya no cobra (lib/requests.ts): lo que se
 * reembolsa son las compras pagadas de antes (las de la demo); las fechas nuevas se proponen en cualquier reserva.
 *   · Cirella cancela y reembolsa la sesión de Carmen (con confirmación; cancelar la ventana no hace nada);
 *   · Cirella confirma la solicitud de una sesión y luego le propone otra fecha, que ella ve en su cuenta;
 *   · Cirella devuelve una parte de una venta digital;
 *   · Laura desiste de su lectura dentro de los 14 días.
 * Depende solo del seed (npm run db:reset).
 */

const prisma = new PrismaClient();
const stamp = Date.now().toString().slice(-6);
const buyerName = `Olga Cambio${stamp}`;
const buyerEmail = `olga${stamp}@example.com`;

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** La ventana de confirmación de la propia página (components/ui/ask-confirm.ts): el botón de seguir o «Cancelar». */
const confirmDialog = (page: Page) => page.getByRole("dialog", { name: "Confirmar" });
const accept = (page: Page) => confirmDialog(page).getByRole("button").last().click();
const dismiss = (page: Page) => confirmDialog(page).getByRole("button", { name: "Cancelar" }).click();

/** Asuntos del buzón de demostración para un destinatario (lo abre la administradora). */
async function expectMail(page: Page, to: string, subject: string | RegExp) {
  await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
  await page.goto(`/login?next=${encodeURIComponent(`/dev/email?to=${to}`)}`);
  await page.locator("form").filter({ has: page.getByText("Superadmin", { exact: true }) }).getByRole("button").click();
  await page.waitForURL("**/dev/email**");
  await expect(page.getByText(subject).first()).toBeVisible();
}

test.describe.serial("Reembolsos y cambios", () => {
  test("cancelar y reembolsar la sesión de Carmen, con confirmación", async ({ page }) => {
    const booking = await prisma.booking.findFirstOrThrow({
      where: { customer: { email: "carmen@example.com" }, product: { slug: "one-on-one" }, status: "CONFIRMED" },
      orderBy: { startAt: "asc" },
    });
    await demoLogin(page, "Cirella");
    const detail = `/panel/solicitudes/reserva/${booking.id}`;
    await page.goto(detail);
    await expect(page.getByRole("heading", { name: "Carmen Ruiz" })).toBeVisible();

    // Si se cancela la ventana, no pasa nada.
    await page.getByRole("radio", { name: /Cancelar y reembolsar/ }).check();
    await page.getByRole("button", { name: /Cancelar y reembolsar \d/ }).click();
    await dismiss(page);
    await expect(page).toHaveURL(new RegExp(`${detail}$`));
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("CONFIRMED");

    // Aceptando, se cancela y se devuelve el dinero.
    await page.getByRole("textbox", { name: /Mensaje para Carmen/ }).fill("Me ha surgido un imprevisto, lo siento mucho.");
    await page.getByRole("button", { name: /Cancelar y reembolsar \d/ }).click();
    await accept(page);
    await page.waitForURL(`**${detail}?ok=reembolsada`);
    await expect(page.getByText("Sesión cancelada y reembolsada. Hemos avisado a la clienta.")).toBeVisible();
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("CANCELLED");
    expect(await prisma.refund.count({ where: { orderId: booking.orderId!, status: "SUCCEEDED" } })).toBe(1);

    await page.goto("/panel/ventas?rango=all&estado=reembolsados");
    await expect(page.getByRole("link", { name: /Sesión 1:1/ }).first()).toBeVisible();

    // Carmen no tiene idioma guardado: le llega en el de la web (alemán por defecto).
    await expectMail(page, "carmen@example.com", /Tu sesión «Sesión 1:1» se ha cancelado|Deine Session „Sesión 1:1“ wurde abgesagt/);
  });

  test("proponer otra fecha: tras confirmar su solicitud, ella vuelve a elegir y recibe el enlace", async ({ page, browser }) => {
    // Pide una sesión con día y hora.
    await page.goto("/ana/one-on-one/request");
    await pickDay(page, 4);
    await freeTimes(page).last().click();
    await page.locator('input[name="name"]').fill(buyerName);
    await page.locator('input[name="email"]').fill(buyerEmail);
    await page.locator('input[name="privacy"]').check();
    await page.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
    await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail } });

    // Cirella la confirma (en otra sesión del navegador) y luego propone otra fecha.
    const ana = await (await browser.newContext()).newPage();
    await demoLogin(ana, "Cirella");
    await ana.goto("/panel/clientes");
    await ana.locator(`article[data-request="${order.id}"]`).getByRole("button", { name: /Confirmar y dar la reserva/ }).click();
    await accept(ana);
    await expect(ana.getByText("Confirmada: la reserva está hecha y le hemos enviado el email con los detalles.")).toBeVisible();
    const booking = await prisma.booking.findFirstOrThrow({ where: { orderId: order.id } });
    expect(booking.status).toBe("CONFIRMED");

    await ana.goto(`/panel/solicitudes/reserva/${booking.id}`);
    await expect(ana.getByRole("radio", { name: /Proponer otra fecha/ })).toBeChecked();
    await ana.getByRole("textbox", { name: /Mensaje para Olga/ }).fill("¿Te viene bien otro día?");
    await ana.getByRole("button", { name: "Enviar propuesta" }).click();
    await accept(ana);
    await ana.waitForURL(`**/panel/solicitudes/reserva/${booking.id}?ok=propuesta`);
    await expect(ana.getByText("Hemos enviado a la clienta un enlace para elegir otra fecha.")).toBeVisible();
    await expectMail(ana, buyerEmail, "Cirella te propone cambiar la fecha de tu sesión");
    await ana.context().close();

    // Ella entra con el enlace del email y ve la propuesta y el calendario para elegir.
    const mail = await prisma.emailMessage.findFirstOrThrow({ where: { to: buyerEmail, subject: { contains: "te propone cambiar la fecha" } }, orderBy: { createdAt: "desc" } });
    const link = mail.html.match(/href="([^"]+\/auth\/link\?t=[^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
    expect(link, "el email lleva su enlace personal").toBeTruthy();
    await page.goto(link!);
    await page.goto(`/area/sessions/${booking.id}`);
    await expect(page.getByText("Cirella te propone cambiar la fecha")).toBeVisible();
    await expect(page.getByText("«¿Te viene bien otro día?»")).toBeVisible();
  });

  test("Ventas: reembolso parcial de una venta digital", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await page.goto("/panel/ventas?rango=all&estado=pagados");
    await page.getByRole("link", { name: /Gene Keys/ }).first().click();
    await page.waitForURL(/\/panel\/ventas\/[^/?]+$/);
    await page.getByRole("radio", { name: "Una parte" }).check();
    await page.getByLabel("Importe a devolver").fill("5");
    await expect(page.getByRole("checkbox", { name: /Retirar el acceso/ })).not.toBeChecked();
    await page.getByRole("button", { name: /Reembolsar 5,00\s€/ }).click();
    await accept(page);
    await expect(page.getByText(/Reembolso de 5,00\s€ completado/)).toBeVisible();
    const refunds = page.locator("section", { has: page.getByRole("heading", { name: "Reembolsos" }) });
    await expect(refunds.getByText("Completado")).toBeVisible();
    await expect(page.getByText("Reembolsado parcialmente").first()).toBeVisible();

    await page.goto("/panel/ventas?rango=all&estado=pagados");
    await expect(page.getByRole("link", { name: /Gene Keys/ }).first()).toContainText("Reembolsado parcialmente");
  });

  test("Desistir: Laura desiste de su lectura dentro de los 14 días", async ({ page }) => {
    await demoLogin(page, "Laura Martín");
    await page.goto("/area/purchases");
    const reading = page.locator(".card > div", { hasText: "Lectura de Human Design" });
    const course = page.locator(".card > div", { hasText: "Conócete a través de tu energía" });
    const guide = page.locator(".card > div", { hasText: "Gene Keys" });
    // Su lectura en directo es el día 15 desde la compra (la demo): aún está en sus 14 días.
    await expect(reading.getByRole("button", { name: "Desistir" })).toBeVisible();
    // El curso y la guía: renunció al desistimiento para tener acceso inmediato.
    await expect(course.getByRole("button", { name: "Desistir" })).toHaveCount(0);
    await expect(guide.getByRole("button", { name: "Desistir" })).toHaveCount(0);

    await reading.getByRole("button", { name: "Desistir" }).click();
    await accept(page);
    await page.waitForURL("**/area/purchases?ok=desistido");
    await expect(page.getByText(/Hemos tramitado tu desistimiento/)).toBeVisible();
    await expect(reading).toContainText("Reembolsado");
    await expect(reading.getByRole("button", { name: "Desistir" })).toHaveCount(0);

    await page.goto("/area/sessions");
    await expect(page.getByText(await lauraSessionLabel())).toHaveCount(0);

    // A Laura le llega en el idioma de la web (alemán por defecto); a Cirella, en el de su panel.
    await expectMail(page, "laura@example.com", /Hemos recibido tu desistimiento|Wir haben deinen Widerruf/);
    await page.goto(`/dev/email?to=ana@cirella.app`);
    await expect(page.getByText("Laura Martín ha desistido de «Lectura de Human Design»").first()).toBeVisible();
  });
});
