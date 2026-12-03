import { expect, test, type Page } from "@playwright/test";

/**
 * Desistimiento (lib/withdrawal.ts) en el navegador. La web ya no cobra (lib/requests.ts): lo que queda es lo de las
 * compras pagadas de antes (las de la demo): en «Mis canales» de Laura, sin «Desistir» en lo digital y con «Desistir»
 * en su sesión en plazo. (La regla del día 15 de las sesiones la prueban las unitarias: scripts/unit/desistimiento.test.ts;
 * el estudio de la sesión ya no enseña ese campo.) Depende solo del seed (npm run db:reset) y no cambia nada.
 */

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

test.describe.serial("Desistimiento", () => {
  test("«Mis canales» de Laura: «Desistir» solo en su sesión en plazo", async ({ page }) => {
    await demoLogin(page, "Laura Martín");
    await page.goto("/area/purchases");
    const row = (title: string) => page.locator(".card > div", { hasText: title });
    await expect(row("Lectura de Human Design").getByRole("button", { name: "Desistir" })).toBeVisible();
    await expect(row("Lectura de Human Design")).toContainText(/Puedes desistir hasta el \d+ de \p{L}+ \(incluido\)/u);
    // Solo un «Desistir» en toda la página: ni lo digital ni la comunidad que le regaló Cirella.
    await expect(page.getByRole("button", { name: "Desistir" })).toHaveCount(1);
    for (const title of ["Gene Keys", "Conócete a través de tu energía"]) {
      await expect(row(title).first()).toBeVisible();
      await expect(row(title).getByRole("button", { name: "Desistir" })).toHaveCount(0);
    }
  });

});
