import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/**
 * El aspecto de la newsletter y el «Diseño de mi panel» en la web personal (puerto 3101):
 *   · la dueña empieza una newsletter con la plantilla «Noche y oro», la ve en «Cómo le llega» y se manda una
 *     prueba con ese mismo aspecto;
 *   · en Ajustes › Diseño de mi panel cambia el color de las pestañas, sube «Newsletter» y oculta «Ofertas»:
 *     al recargar sigue así, y «Panel de siempre» lo deja como venía.
 * Deja los datos de demostración como estaban.
 */

const PERSONAL = process.env.E2E_PERSONAL_URL ?? "http://localhost:3101";
test.use({ baseURL: PERSONAL });

const prisma = new PrismaClient();
const TAG = `visual-e2e-${`${Date.now()}`.slice(-7)}`;

test.afterAll(async () => {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  const campaigns = await prisma.campaign.findMany({ where: { creatorId: ana.id, subject: { contains: TAG } }, select: { id: true } });
  await prisma.emailMessage.deleteMany({ where: { OR: [{ campaignId: { in: campaigns.map((c) => c.id) } }, { template: "NEWSLETTER_TEST", subject: { contains: TAG } }] } });
  await prisma.campaign.deleteMany({ where: { id: { in: campaigns.map((c) => c.id) } } });
  await prisma.$executeRaw`UPDATE "Creator" SET "panelPrefs" = NULL WHERE id = ${ana.id}`;
  await prisma.$disconnect();
});

async function loginAna(page: Page) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText("Cirella", { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** Un campo del editor por su nombre (el que se ve: la vista previa puede llevar otro igual). */
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true }).filter({ visible: true }).first();

test.describe.serial("Aspecto de la newsletter y panel a su gusto", () => {
  test("newsletter con la plantilla «Noche y oro»: vista previa y prueba con el mismo aspecto", async ({ page }) => {
    await loginAna(page);
    await page.goto("/panel/newsletter");
    await page.getByRole("button", { name: "Noche y oro" }).click();
    await page.waitForURL(/\/panel\/newsletter\/c[a-z0-9]+$/);
    const campaignId = new URL(page.url()).pathname.split("/").pop()!;
    await field(page, "Asunto").fill(`Luna llena ${TAG}`);
    await field(page, "Texto").fill(`Esta luna te invito a soltar. ==Lo que ya no es tuyo== se va. ${TAG}`);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect.poll(async () => (await prisma.campaign.findUnique({ where: { id: campaignId } }))?.subject).toBe(`Luna llena ${TAG}`);

    await page.getByRole("tab", { name: "Cómo le llega" }).click();
    const frame = page.frameLocator("iframe").first();
    await expect(frame.getByText(/Esta luna te invito a soltar/)).toBeVisible();
    await page.getByRole("tab", { name: "Escribir encima" }).click();

    await page.getByRole("button", { name: "Enviarme una prueba" }).click();
    await expect(page.getByText(/Prueba enviada a ana@cirella.app/)).toBeVisible();
    const mail = await prisma.emailMessage.findFirstOrThrow({ where: { template: "NEWSLETTER_TEST", subject: { contains: TAG } } });
    expect(mail.html).toContain("Esta luna te invito a soltar");
    // El aspecto de la plantilla viaja en el email: su color de fondo (guardado en la newsletter) va en el HTML.
    const campaign = await prisma.campaign.findUniqueOrThrow({ where: { id: campaignId } });
    const bg = JSON.stringify(campaign.design).match(/"bg":"(#[0-9a-fA-F]{6})"/)?.[1];
    expect(bg, "la plantilla tiene un color de fondo").toBeTruthy();
    expect(mail.html.toLowerCase()).toContain(bg!.toLowerCase());
  });

  test("Diseño de mi panel: color de las pestañas, Newsletter más arriba y Ofertas oculta; «Panel de siempre» lo deshace", async ({ page }) => {
    await loginAna(page);
    await page.goto("/panel/ajustes");
    const look = page.getByTestId("panel-look");
    await look.getByRole("textbox", { name: "Pestañas del menú (los bordes del panel) (código)" }).fill("#E3EADF");
    // Newsletter va debajo de Personas (su borde, abajo a la izquierda): una vez arriba la pone primera.
    // Al bajar hasta ellos en una página tan larga Playwright no los ve quietos a tiempo: se pulsan directamente.
    await page.getByRole("button", { name: "Subir Newsletter" }).dispatchEvent("click");
    await page.getByRole("button", { name: "Ocultar Ofertas" }).dispatchEvent("click");
    await page.getByRole("button", { name: "Guardar mi panel" }).dispatchEvent("click");
    await expect.poll(async () => JSON.stringify((await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } })).panelPrefs ?? null)).toContain("#E3EADF");

    await page.reload();
    const people = page.getByRole("navigation", { name: "Personas" });
    await expect(people.getByRole("link").first()).toHaveAttribute("href", "/panel/newsletter");
    await expect(page.getByRole("link", { name: "Ofertas", exact: true })).toHaveCount(0);
    // La sección oculta sigue funcionando si se entra directamente.
    expect((await page.goto("/panel/ofertas"))?.status()).toBe(200);

    // «Panel de siempre»: el de antes.
    await page.goto("/panel/ajustes");
    await page.getByRole("button", { name: "Panel de siempre" }).dispatchEvent("click");
    const confirm = page.getByRole("dialog", { name: "Confirmar" });
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button").last().click();
    await expect.poll(async () => JSON.stringify((await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } })).panelPrefs ?? null)).not.toContain("#E3EADF");
    await page.reload();
    await expect(page.getByRole("link", { name: "Ofertas", exact: true })).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Personas" }).getByRole("link").first()).toHaveAttribute("href", "/panel/clientes");
  });
});
