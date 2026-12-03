import { expect, test, type Page } from "@playwright/test";

/**
 * Modo personal (SITE_MODE=personal, OWNER_USERNAME=ana): la web de una sola dueña.
 * Usa el segundo servidor de playwright.config.ts (puerto 3101, mismo build, misma BD de demo):
 *   · la raíz es la página de Cirella (con su título, favicon e imagen para redes); /ana redirige a «/» y su página legal es /legal;
 *   · las demás creadoras no existen (404) y no se puede crear una página;
 *   · la marca es la de Cirella: sin «Powered by» ni lo de la plataforma a la vista;
 *   · las páginas legales de la plataforma llevan a la de Cirella (aviso legal y privacidad);
 *   · el panel sin planes ni cobros, con el menú de su web;
 *   · la administración reducida a envíos y ajustes.
 * No cambia datos de la demo.
 */

const PERSONAL = `http://localhost:${process.env.E2E_PERSONAL_PORT ?? 3101}`;
test.use({ baseURL: PERSONAL });

/** Texto visible de la página (sin scripts ni elementos ocultos). */
async function visibleText(page: Page) {
  return page.locator("body").innerText();
}

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

test.describe.serial("Modo personal", () => {
  test("la raíz es la página de Cirella, con su SEO y sin la plataforma", async ({ page }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Cirella", level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(/Cirella/);
    // La raíz en español (/es: la cookie de idioma de las pruebas).
    const root = new RegExp(`^${PERSONAL}/es\/?$`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", root);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", root);
    await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute("content", /\/ana\/opengraph-image/);
    await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", /\/ana\/icon/);
    expect(await visibleText(page)).not.toContain("Powered by");
    // El pie lleva a su página legal, no a la de la plataforma.
    await expect(page.getByRole("link", { name: "Aviso legal" })).toHaveAttribute("href", /^\/legal#aviso$/);
  });

  test("/ana redirige a la raíz conservando la query, y su página legal es /legal", async ({ page }) => {
    await page.goto("/ana?utm_source=instagram");
    expect(page.url()).toBe(`${PERSONAL}/es?utm_source=instagram`);
    await expect(page.getByRole("heading", { name: "Cirella", level: 1 })).toBeVisible();
    // Sus productos siguen en /ana/…; su página legal está en /legal (/ana/legal redirige).
    await page.goto("/ana/legal");
    expect(page.url()).toBe(`${PERSONAL}/es/legal`);
  });

  test("las demás creadoras no existen", async ({ page }) => {
    for (const path of ["/sofia", "/maria", "/maria/legal"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
      await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
    }
    // La imagen para redes: la de Cirella existe; la de otra creadora, no (nada de una tarjeta «Cirella»).
    const og = await page.request.get("/ana/opengraph-image");
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toContain("image/png");
    expect((await page.request.get("/maria/opengraph-image")).status()).toBe(404);
  });

  test("el favicon de las páginas de la web (login, panel…) es el de Cirella", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", /\/ana\/icon/);
    await expect(page.locator('link[rel="icon"][href*="icon.svg"]')).toHaveCount(0);
  });

  test("registro cerrado y login con la marca de Cirella", async ({ page }) => {
    await page.goto("/signup?ref=CIRELLA");
    await page.waitForURL("**/login");
    await expect(page).toHaveTitle("Entrar · Cirella");
    await expect(page.getByRole("link", { name: "Cirella inicio" })).toBeVisible();
    await expect(page.getByText("¿Aún no tienes página?")).toHaveCount(0);
    await expect(page.getByText("Plataforma")).toHaveCount(0);
  });

  test("las páginas legales de la plataforma llevan a la de Cirella, sin condiciones de venta", async ({ page }) => {
    await page.goto("/terms");
    await page.waitForURL("**/legal**");
    await page.goto("/privacy");
    await page.waitForURL("**/legal**");
    await expect(page.getByRole("heading", { name: "Aviso legal y privacidad", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Privacidad", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Otras webs", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Condiciones de venta" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Cambios y reembolsos" })).toHaveCount(0);
    expect(await visibleText(page)).not.toContain("Stripe");
  });

  test("el asistente de alta está cerrado para una clienta con sesión", async ({ page }) => {
    await demoLogin(page, "Laura Martín");
    await page.goto("/onboarding");
    await page.waitForURL("**/login?error=cerrado");
    await expect(page.getByText("En esta web no se pueden crear páginas nuevas")).toBeVisible();
    // El área de clienta lleva de vuelta a la web de Cirella.
    await page.goto("/area");
    await expect(page.getByRole("link", { name: "Volver a la web" })).toHaveAttribute("href", "/");
  });

  test("panel de la dueña: sin planes ni cobros, con el menú de su web", async ({ page }) => {
    await demoLogin(page, "Cirella");
    await page.waitForURL("**/panel");
    await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
    const home = page.locator("main");
    await expect(home.getByText("Inscripciones", { exact: true }).first()).toBeVisible();
    await expect(home.getByText("Activa tus cobros")).toHaveCount(0);
    await expect(home.getByText("Ingresos")).toHaveCount(0);

    // El menú: su web, lo que ofrece y las personas. Nada de planes, ventas ni compras como clienta.
    const nav = (name: string) => page.getByRole("navigation", { name });
    await expect(nav("Inicio y tu web").getByRole("link", { name: "Actualidades" })).toHaveAttribute("href", "/panel/actualidades");
    await expect(page.getByRole("link", { name: "Diseñar" })).toHaveAttribute("href", "/panel/pagina");
    for (const [name, href] of [["Membresía", "/panel/comunidad"], ["Círculos", "/panel/circulos"], ["Cursos", "/panel/cursos"], ["Sesiones", "/panel/sesiones"], ["Portal", "/panel/portal"]])
      await expect(nav("Lo que ofreces").getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
    await expect(nav("Personas").getByRole("link", { name: "Personas" })).toHaveAttribute("href", "/panel/clientes");
    await expect(nav("Personas").getByRole("link", { name: "Newsletter" })).toHaveAttribute("href", "/panel/newsletter");
    for (const name of ["Plan", "Ventas", "Mis compras como clienta"]) await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);

    // Lo de planes y cobros no existe aquí.
    await page.goto("/panel/plan");
    await page.waitForURL((u) => u.pathname === "/panel");
    await page.goto("/panel/ajustes/cobros");
    await page.waitForURL((u) => u.pathname === "/panel/ajustes");
    await expect(page.getByRole("heading", { name: "Invita a otras creadoras" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Cobros" })).toHaveCount(0);
    await expect(page.locator("#compartir").getByText(PERSONAL.replace(/^https?:\/\//, ""), { exact: true })).toBeVisible();
  });

  test("administración reducida a envíos y ajustes", async ({ page }) => {
    await demoLogin(page, "Administración");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Administración" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Envíos fallidos" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Creadoras" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Planes" })).toHaveCount(0);
    for (const path of ["/admin/creadoras", "/admin/planes", "/admin/impuestos", "/admin/reportes/dac7"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
    }
    await page.goto("/admin/ajustes");
    await expect(page.getByRole("heading", { name: "Ajustes de la web" })).toBeVisible();
    await expect(page.getByText("Programa de referidos")).toHaveCount(0);
  });
});
