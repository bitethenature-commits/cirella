import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { LOCALES } from "../lib/i18n/config";
import { tr } from "../lib/i18n/dict";

/**
 * Acceso a la cuenta y enlaces personales:
 *   · el enlace personal del email de acceso (al confirmar una solicitud: la web no cobra, lib/requests.ts) solo abre
 *     ese pedido, nunca otras compras de la misma cuenta;
 *   · el enlace mágico no lo gasta un GET (antivirus del correo) y solo vale una vez;
 *   · ese enlace abre la compra sin contraseña y caduca con la marca de la creadora;
 *   · login con la marca de la creadora, «Crea tu contraseña», «No he sido yo» / «Sí, he sido yo»;
 *   · cambiar la contraseña cierra las demás sesiones y un enlace de otra cuenta pregunta antes.
 * Cada prueba deja los datos de demostración como estaban.
 */

const prisma = new PrismaClient();
const stamp = Date.now().toString().slice(-6);

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function demoLogin(page: Page, label: string) {
  await page.goto("/login");
  await page.locator("form").filter({ has: page.getByText(label, { exact: true }) }).getByRole("button").click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"));
}

async function passwordLogin(page: Page, email: string, password = "demo1234") {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

/**
 * Enlace del botón (por su texto) del último email de esa plantilla enviado a `to` desde `since`. Las personas de la
 * demo sin idioma guardado reciben los emails en el de la web (alemán por defecto): vale el texto en cualquier idioma.
 */
async function lastEmailLink(to: string, template: string, label: string, since: Date) {
  const m = await prisma.emailMessage.findFirstOrThrow({ where: { to, template, createdAt: { gte: since } }, orderBy: { createdAt: "desc" } });
  const labels = [...new Set(LOCALES.map((l) => tr(l, label)))].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const href = m.html.match(new RegExp(`<a href="([^"]+)"[^>]*>(?:${labels.join("|")})</a>`))?.[1];
  if (!href) throw new Error(`El email ${template} a ${to} no tiene el botón «${label}»`);
  return { url: href.replace(/&amp;/g, "&"), html: m.html };
}

/**
 * Pide algo desde su ficha (la carta de /…/request) y Cirella lo confirma desde Personas (en otra sesión del
 * navegador): le llega el email de acceso con su enlace personal. Devuelve el pedido.
 */
async function requestAndConfirm(page: Page, browser: Browser, slug: string, name: string, email: string) {
  await page.goto(`/ana/${slug}/request`);
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="privacy"]').check();
  await page.getByRole("button", { name: /Enviar mi mensaje a/ }).click();
  await expect(page.getByRole("heading", { name: "Te escribiré pronto" })).toBeVisible();
  const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail: email, product: { slug } }, orderBy: { createdAt: "desc" } });
  const ana = await (await browser.newContext()).newPage();
  await demoLogin(ana, "Cirella");
  await ana.goto("/panel/clientes");
  await ana.locator(`article[data-request="${order.id}"]`).getByRole("button", { name: /Confirmar y dar/ }).click();
  await ana.getByRole("dialog", { name: "Confirmar" }).getByRole("button").last().click();
  await expect(ana.getByText(/^Confirmada/)).toBeVisible();
  await ana.context().close();
  return order;
}

test.describe.serial("Acceso a la cuenta", () => {
  let receiptLink = "";

  test("el enlace del email de acceso solo abre esa compra, aunque la cuenta ya existiera", async ({ page, browser }) => {
    // Carmen ya tiene cuenta, una reserva y una membresía, pero no este curso.
    const carmen = await prisma.user.findUniqueOrThrow({ where: { email: "carmen@example.com" } });
    const booking = await prisma.booking.findFirstOrThrow({ where: { userId: carmen.id, startAt: { not: null } } });
    const membership = await prisma.product.findFirstOrThrow({ where: { slug: "full-moon", creator: { username: "ana" } } });
    expect(await prisma.access.count({ where: { userId: carmen.id, product: { slug: "lunar-year" } } })).toBe(0);
    const since = new Date();

    const order = await requestAndConfirm(page, browser, "lunar-year", "Carmen Ruiz", "carmen@example.com");
    const { url } = await lastEmailLink("carmen@example.com", "ACCESS_GRANTED", "Empezar el curso", since);
    // Otro navegador, sin sesión: el enlace abre solo esa compra.
    const other = await (await browser.newContext()).newPage();
    try {
      await other.goto(url);
      // Un curso abre directamente el curso, en «solo esta compra».
      await other.waitForURL("**/area/courses/**");
      await expect(other.getByText("Estás viendo solo esta compra.")).toBeVisible();
      // Nada de lo que Carmen ya tenía: ni su reserva (con su videollamada), ni su membresía.
      await other.goto(`/area/sessions/${booking.id}`);
      await expect(other).toHaveURL(/\/ana\/login/);
      await expect(other.getByText(/Enlace de (la videollamada|Zoom)/)).toHaveCount(0);
      await other.goto(`/area/membership/${membership.id}`);
      await expect(other).toHaveURL(/\/ana\/login/);
    } finally {
      await other.context().close();
      // Carmen vuelve a como estaba: sin el curso ni la solicitud.
      await prisma.access.deleteMany({ where: { orderId: order.id } });
      await prisma.orderLink.deleteMany({ where: { orderId: order.id } });
      await prisma.session.deleteMany({ where: { orderId: order.id } });
      await prisma.order.delete({ where: { id: order.id } });
    }
  });

  test("el enlace mágico no lo gasta un GET: se entra con «Entrar» y solo una vez", async ({ page }) => {
    const since = new Date();
    await page.goto("/login");
    await page.getByRole("button", { name: "Enlace por email" }).click();
    await page.fill("#ml-email", "laura@example.com");
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByText(/Te hemos enviado un enlace/)).toBeVisible();
    const { url } = await lastEmailLink("laura@example.com", "MAGIC_LINK", "Entrar a mi cuenta", since);
    // Lo que haría el antivirus del correo: abrirlo sin pulsar nada.
    for (let i = 0; i < 2; i++) {
      const res = await page.request.get(url);
      expect(res.status()).toBe(200);
      expect(res.headers()["set-cookie"] ?? "").not.toContain("cirella_session");
    }
    await page.goto(url);
    await expect(page.getByRole("heading", { name: "Entra a tu cuenta" })).toBeVisible();
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    // Su área empieza en «Mis cursos» (/area lleva allí).
    await page.waitForURL("**/area/courses");
    await page.goto(url);
    await expect(page).toHaveURL(/\/login\?error=enlace/);
  });

  test("el enlace personal del email de acceso abre la compra sin contraseña y caduca con la marca", async ({ page, browser }) => {
    const email = `recibo${stamp}@example.com`;
    const since = new Date();
    await requestAndConfirm(page, browser, "gene-keys", "Rocío Recibo", email);
    const { url } = await lastEmailLink(email, "ACCESS_GRANTED", "Ver mi compra", since);
    receiptLink = url;

    const other = await (await browser.newContext()).newPage();
    await other.goto(url);
    await other.waitForURL("**/area/orders/**");
    await expect(other.getByText("Estás viendo solo esta compra.")).toBeVisible();
    await expect(other.getByRole("heading", { name: "Gene Keys" })).toBeVisible();
    await other.goto("/area/purchases");
    await expect(other).toHaveURL(/\/ana\/login/);
    await expect(other.getByText("Para ver todas tus compras")).toBeVisible();

    const order = await prisma.order.findFirstOrThrow({ where: { buyerEmail: email } });
    const links = await prisma.orderLink.findMany({ where: { orderId: order.id } });
    await prisma.orderLink.updateMany({ where: { orderId: order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    try {
      await other.goto(url);
      await expect(other).toHaveURL(/\/ana\/login/);
      await expect(other.getByText("Este enlace personal ha caducado")).toBeVisible();
    } finally {
      for (const l of links) await prisma.orderLink.update({ where: { id: l.id }, data: { expiresAt: l.expiresAt } });
      await other.context().close();
    }
  });

  test("login con la marca de la creadora: solo enlace por email y vuelta al mismo curso", async ({ page }) => {
    const course = await prisma.product.findFirstOrThrow({ where: { slug: "know-your-energy" } });
    await page.goto(`/area/courses/${course.id}`);
    await expect(page).toHaveURL(/\/ana\/login\?next=/);
    await expect(page.getByRole("heading", { name: "Entra a tu área" })).toBeVisible();
    await expect(page.getByText("Cirella").first()).toBeVisible();
    await expect(page.locator("input[type=password]")).toHaveCount(0);
    await expect(page.getByText("¿Aún no tienes página?")).toHaveCount(0);

    const since = new Date();
    await page.fill("#ml-email", "laura@example.com");
    await page.getByRole("button", { name: "Enviarme el enlace" }).click();
    await expect(page.getByText(/Te hemos enviado un enlace/)).toBeVisible();
    const { url, html } = await lastEmailLink("laura@example.com", "MAGIC_LINK", "Entrar a mi cuenta", since);
    expect(html).toContain("Cirella");
    await page.goto(url);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL(`**/area/courses/${course.id}`);
    await expect(page.getByRole("heading", { name: course.title })).toBeVisible();
  });

  test("registro con el email de una compradora: enlace → «Crea tu contraseña» → onboarding", async ({ page }) => {
    const carmen = await prisma.user.findUniqueOrThrow({ where: { email: "carmen@example.com" } });
    const since = new Date();
    try {
      await page.goto("/signup");
      await page.fill("#email", "carmen@example.com");
      await page.fill("#password", "intrusa1234");
      await page.getByRole("button", { name: "Crear mi cuenta" }).click();
      await expect(page.getByText(/Ya tienes una cuenta con este email/)).toBeVisible();
      await page.goto("/area");
      await expect(page).toHaveURL(/\/login/);

      const { url } = await lastEmailLink("carmen@example.com", "MAGIC_LINK", "Entrar a mi cuenta", since);
      await page.goto(url);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await page.waitForURL("**/password**");
      await expect(page.getByRole("heading", { name: "Crea tu contraseña" })).toBeVisible();
      await page.fill("#password", "carmen12345");
      await page.getByRole("button", { name: "Guardar contraseña" }).click();
      await page.waitForURL("**/onboarding");
    } finally {
      await prisma.user.update({ where: { id: carmen.id }, data: { passwordHash: carmen.passwordHash, emailVerifiedAt: carmen.emailVerifiedAt } });
    }
  });

  test("secuestro previo: «No he sido yo» cierra el acceso de quien registró el email", async ({ page, browser }) => {
    const email = `x${stamp}@example.com`;
    const since = new Date();
    await page.goto("/signup");
    await page.fill("#email", email);
    await page.fill("#password", "secreto123");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await page.waitForURL("**/onboarding");
    // Sin confirmar el email no hay área de cliente.
    await page.goto("/area");
    await expect(page).toHaveURL(/\/login.*motivo=confirmar/);

    const { url } = await lastEmailLink(email, "VERIFY_EMAIL", "Confirmar mi email", since);
    const owner = await (await browser.newContext()).newPage();
    await owner.goto(url);
    await expect(owner.getByRole("heading", { name: "¿Has creado tú esta cuenta?" })).toBeVisible();
    await owner.getByRole("button", { name: "No he sido yo" }).click();
    await owner.waitForURL("**/password?motivo=seguridad**");
    await expect(owner.getByText(/hemos borrado la contraseña anterior/)).toBeVisible();
    await owner.context().close();

    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/login/);
    await passwordLogin(page, email, "secreto123");
    // La contraseña borrada ya no entra. El mensaje es el genérico (no revela que la cuenta existe
    // sin contraseña) y la pista para entrar con un enlace está siempre en el formulario.
    await expect(page.getByText("Email o contraseña incorrectos.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pide un enlace para entrar" })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("alta normal: «Sí, he sido yo» sigue dentro y quita el aviso «Confirma tu email» del panel", async ({ page }) => {
    // Alta nueva: el onboarding no espera a la confirmación.
    const email = `y${stamp}@example.com`;
    let since = new Date();
    await page.goto("/signup");
    await page.fill("#email", email);
    await page.fill("#password", "secreto123");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await page.waitForURL("**/onboarding");
    let link = await lastEmailLink(email, "VERIFY_EMAIL", "Confirmar mi email", since);
    await page.goto(link.url);
    await page.getByRole("button", { name: "Sí, he sido yo" }).click();
    await page.waitForURL("**/onboarding");
    // Sigue dentro: /area la lleva a su área (empieza en «Mis cursos»), sin pasar por el login.
    await page.goto("/area");
    await expect(page).toHaveURL(/\/area\/courses$/);

    // Creadora sin confirmar: aviso en el panel y «Reenviarme el enlace».
    const ana = await prisma.user.findUniqueOrThrow({ where: { email: "ana@cirella.app" } });
    await prisma.user.update({ where: { id: ana.id }, data: { emailVerifiedAt: null } });
    try {
      await page.context().clearCookies({ name: /^(?!cirella_lang$)/ }); // todo menos el idioma (español)
      await demoLogin(page, "Cirella");
      await expect(page.getByText("Confirma tu email")).toBeVisible();
      since = new Date();
      await page.getByRole("button", { name: "Reenviarme el enlace" }).click();
      await expect(page.getByText(/Te hemos enviado el enlace/)).toBeVisible();
      link = await lastEmailLink("ana@cirella.app", "VERIFY_EMAIL", "Confirmar mi email", since);
      await page.goto(link.url);
      await page.getByRole("button", { name: "Sí, he sido yo" }).click();
      await page.waitForURL("**/panel");
      await expect(page.getByText("Confirma tu email")).toHaveCount(0);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).emailVerifiedAt).not.toBeNull();
    } finally {
      await prisma.user.update({ where: { id: ana.id }, data: { emailVerifiedAt: ana.emailVerifiedAt } });
    }
  });

  test("cambiar la contraseña cierra las demás sesiones", async ({ page, browser }) => {
    const laura = await prisma.user.findUniqueOrThrow({ where: { email: "laura@example.com" } });
    const other = await (await browser.newContext()).newPage();
    try {
      await passwordLogin(page, "laura@example.com");
      await page.waitForURL("**/area/courses");
      await passwordLogin(other, "laura@example.com");
      await other.waitForURL("**/area/courses");

      // La contraseña está en «Mi perfil»: su nombre, arriba a la izquierda del área, abre el menú.
      await page.goto("/area/settings");
      await page.locator('button[aria-controls="mi-perfil"]').click();
      await page.getByRole("dialog", { name: "Mi perfil" }).locator("summary", { hasText: "Cambiar contraseña" }).click();
      await page.getByLabel("Contraseña actual").fill("demo1234");
      await page.getByLabel("Contraseña nueva").fill("nueva12345");
      await page.getByRole("button", { name: "Cambiar contraseña" }).click();
      await expect(page.getByText("Contraseña cambiada. Hemos cerrado tus otras sesiones.")).toBeVisible();

      await other.goto("/area");
      await expect(other).toHaveURL(/\/login/);
      await page.goto("/area");
      await expect(page).toHaveURL(/\/area\/courses$/);
    } finally {
      await prisma.user.update({ where: { id: laura.id }, data: { passwordHash: laura.passwordHash ?? (await hash("demo1234", 10)) } });
      await other.context().close();
    }
  });

  test("un enlace personal de otra cuenta pregunta antes de cambiar de sesión", async ({ page }) => {
    expect(receiptLink).not.toBe("");
    await demoLogin(page, "Cirella");
    await page.goto(receiptLink);
    await page.waitForURL("**/auth/link/change**");
    await expect(page.getByRole("heading", { name: "Este enlace es de otra cuenta" })).toBeVisible();
    await page.getByRole("link", { name: /Seguir como Cirella/ }).click();
    await page.waitForURL("**/panel");

    await page.goto(receiptLink);
    await page.waitForURL("**/auth/link/change**");
    await page.getByRole("button", { name: "Salir y abrir el enlace" }).click();
    await page.waitForURL("**/area/orders/**");
    await expect(page.getByText("Estás viendo solo esta compra.")).toBeVisible();
  });
});
