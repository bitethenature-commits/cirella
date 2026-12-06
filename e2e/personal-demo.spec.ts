import { Prisma, PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/**
 * Modo personal: lo que se vio al grabar la demo (servidor del puerto 3101, mismo build y BD).
 *   · la web no cobra: lo «de pago» se pide con una solicitud (lib/requests.ts), así que ya no se esconde nada.
 *     Los botones, burbujas y bloques que llevan a un curso de pago se ven, y en el panel sale «Con solicitud»;
 *     guardar solo el título no le cambia el modo ni el precio;
 *   · la duración del curso en español, el código de descuento sin partirse al copiarlo y el login
 *     sin hablar de compras.
 * Los datos que crea los borra al terminar.
 */

const PERSONAL = process.env.E2E_PERSONAL_URL ?? "http://localhost:3101";
test.use({ baseURL: PERSONAL });

const prisma = new PrismaClient();
const stamp = `${Date.now()}`.slice(-7);
const TAG = `personal-demo-${stamp}`;
let paidId = "";

test.beforeAll(async () => {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  // Un curso «de pago», como los de la demo: en la web personal se pide con solicitud.
  const p = await prisma.product.create({
    data: { creatorId: ana.id, type: "COURSE", slug: TAG, title: `Curso de prueba ${stamp}`, priceCents: 4900, status: "PUBLISHED", accessMode: "PAID", sortOrder: 98 },
  });
  // Un curso solo se publica con alguna lección publicada.
  const mod = await prisma.courseModule.create({ data: { creatorId: ana.id, productId: p.id, title: "Módulo", sortOrder: 0 } });
  await prisma.lesson.create({ data: { creatorId: ana.id, productId: p.id, moduleId: mod.id, title: "Lección 1", kind: "TEXT", body: "Hola.", published: true } });
  await prisma.productFile.create({ data: { creatorId: ana.id, productId: p.id, name: "Guía en PDF", kind: "LINK", url: "https://example.com/lectura.pdf" } });
  paidId = p.id;
});

test.afterAll(async () => {
  if (paidId) {
    await prisma.lesson.deleteMany({ where: { productId: paidId } });
    await prisma.courseModule.deleteMany({ where: { productId: paidId } });
    await prisma.productFile.deleteMany({ where: { productId: paidId } });
    await prisma.product.deleteMany({ where: { id: paidId } });
  }
  await prisma.$disconnect();
});

async function ownerLogin(page: Page) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText("Cirella", { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

/** Publica en la página de Cirella una versión cambiada por `edit` y la restaura al terminar `run`. */
async function withPage(edit: (cfg: Record<string, unknown>) => void, run: () => Promise<void>) {
  const ana = await prisma.creator.findUniqueOrThrow({ where: { username: "ana" } });
  const before = ana.pagePublished;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cfg = structuredClone((before ?? ana.pageDraft) as any);
  edit(cfg);
  await prisma.creator.update({ where: { id: ana.id }, data: { pagePublished: cfg } });
  try {
    await run();
  } finally {
    await prisma.creator.update({ where: { id: ana.id }, data: { pagePublished: before === null ? Prisma.DbNull : (before as Prisma.InputJsonValue) } });
  }
}

test.describe.serial("Modo personal · detalles de la demo", () => {
  test("los botones principales y las burbujas a un curso de pago se ven (se pide con solicitud)", async ({ page }) => {
    // La demo no trae botones principales: se añaden aquí uno a un curso de pago y otro a una web de fuera.
    await withPage(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (cfg: any) => {
        cfg.links = [
          { id: "l1", label: `✨ Empieza aquí ${stamp}`, url: "/ana/know-your-energy", highlight: true },
          { id: "l2", label: `Podcast «Cielo interior» ${stamp}`, url: "https://open.spotify.com" },
        ];
        cfg.bubbles = [...(cfg.bubbles ?? []).slice(0, 2), { id: "b-curso", label: `Curso ${stamp}`, url: "/ana/know-your-energy", image: null }];
        cfg.sections = cfg.sections.map((x: { key: string; enabled: boolean }) => (x.key === "links" ? { ...x, enabled: true } : x));
      },
      async () => {
        await page.goto("/");
        await expect(page.getByRole("heading", { name: "Cirella", level: 1 })).toBeVisible();
        await expect(page.getByRole("link", { name: new RegExp(`Empieza aquí ${stamp}`) })).toBeVisible();
        await expect(page.getByText(`Curso ${stamp}`)).toBeVisible();
        await expect(page.getByRole("link", { name: new RegExp(`Podcast «Cielo interior» ${stamp}`) })).toBeVisible();
        // El botón lleva a su ficha, donde se pide.
        await page.getByRole("link", { name: new RegExp(`Empieza aquí ${stamp}`) }).click();
        await page.waitForURL("**/courses/know-your-energy");
        await expect(page.locator('a[href="/courses/know-your-energy/request"]').first()).toBeVisible();
      },
    );
  });

  test("un bloque de texto con botón a un curso de pago: se ven el texto y el botón", async ({ page }) => {
    const block = (id: string, buttonUrl: string) => ({ id, title: `Bloque ${id} ${stamp}`, body: "Texto del bloque.", buttonLabel: `Botón ${id}`, buttonUrl, enabled: true });
    await withPage(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (cfg: any) => {
        cfg.blocks = [...(cfg.blocks ?? []), block("curso", "/ana/know-your-energy"), block("mini", "/ana/natal-chart-in-3-steps")];
        if (!cfg.sections?.some((x: { key: string }) => x.key === "blocks")) cfg.sections = [...(cfg.sections ?? []), { key: "blocks", enabled: true }];
        else cfg.sections = cfg.sections.map((x: { key: string; enabled: boolean }) => (x.key === "blocks" ? { ...x, enabled: true } : x));
      },
      async () => {
        await page.goto("/");
        for (const id of ["curso", "mini"]) {
          await expect(page.getByText(`Bloque ${id} ${stamp}`)).toBeVisible();
          await expect(page.getByRole("link", { name: `Botón ${id}` })).toBeVisible();
        }
      },
    );
  });

  test("la duración de las lecciones se escribe en minutos", async ({ page }) => {
    await page.goto("/courses/natal-chart-in-3-steps");
    await expect(page.getByText("3 lecciones", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/10 minutos cada una/)).toBeVisible();
    await expect(page.getByText("0.5 h")).toHaveCount(0);
  });

  test("el login no habla de compras (el general y el de «Mi área»)", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText(/compr/i)).toHaveCount(0);
    for (const path of ["/area/login?next=%2Farea", "/area/login?next=%2Farea&motivo=completa", "/area/login?next=%2Farea&motivo=confirmar"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Entra a tu área" })).toBeVisible();
      await expect(page.getByText(/compr/i), path).toHaveCount(0);
    }
    await expect(page.getByText("Confirma tu email para ver tu contenido.")).toBeVisible();
  });

  test("panel: lo de pago sale «Con solicitud» y guardar solo el título no le cambia el modo ni el precio", async ({ page }) => {
    await ownerLogin(page);
    await page.goto(`/panel/productos/${paidId}`);
    const modes = page.getByRole("radiogroup", { name: "Cómo se consigue" });
    await expect(modes.getByRole("radio", { name: /Con solicitud/ })).toBeChecked();
    await expect(modes.getByText(/se cobraba en la web/)).toHaveCount(0);
    await expect(page.getByText("IVA incluido")).toHaveCount(0);

    await page.locator('input[name="title"]').fill(`Curso de prueba ${stamp} (editada)`);
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(page.getByText("Guardado y publicado en tu página")).toBeVisible();
    const saved = await prisma.product.findUniqueOrThrow({ where: { id: paidId } });
    expect(saved.title).toBe(`Curso de prueba ${stamp} (editada)`);
    expect(saved.accessMode).toBe("PAID");
    expect(saved.priceCents).toBe(4900);
  });

  test.describe("en el móvil", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("el código de descuento no se parte al pulsar «Copiar código»", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: PERSONAL });
      await page.goto("/");
      const card = page.getByRole("article", { name: "Código de descuento de Velas Alba" });
      await card.scrollIntoViewIfNeeded();
      const code = card.locator("code");
      const before = await code.boundingBox();
      await card.getByRole("button", { name: "Copiar código CIRELLA15" }).click();
      await expect(card.getByRole("button", { name: /Copiado/ })).toBeVisible();
      const after = await code.boundingBox();
      expect(after?.height).toBe(before?.height);
      expect(after?.width).toBe(before?.width);
      // Una sola línea de texto («CIRELLA15», no «CIRELLA1 / 5»).
      const lines = await code.evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
      });
      expect(lines).toBe(1);
    });
  });
});
