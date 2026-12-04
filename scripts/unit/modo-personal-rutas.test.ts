import { panelNav, PLATFORM_NAV_FLAGS, PANEL_NAV } from "../../app/panel/nav-items";
import { PERSONAL_THIRD_PARTY_TEXT, currentPersonalPrivacy, parseLegalText, renderPersonalPrivacy } from "../../lib/legal-templates";
import { isPublicUsernameAllowed, ownerRootRedirect, personalOwnerFromEnv } from "../../lib/personal-routing";
import { parseSetupArgs, PERSONAL_PLAN, readFlags } from "../../lib/personal-setup";
import { planFeatures } from "../../lib/plans";
import { resolveSiteBrand } from "../../lib/site-brand";
import { resolveOwnerUsername, resolveSiteMode } from "../../lib/site-mode";
import { PRODUCT_TYPES } from "../../lib/types";
import { eq, test } from "./harness";

// ── Modo y dueña desde el entorno (middleware): la misma regla que lib/site-mode
for (const [mode, owner] of [
  [undefined, "ana"],
  ["platform", "ana"],
  ["personal", "ana"],
  ["personal", " @Ana "],
  ["personal", ""],
  [" personal ", "ana"],
  ["Personal", "ana"],
] as const)
  test(`personalOwnerFromEnv(${JSON.stringify(mode)}, ${JSON.stringify(owner)}) = resolveOwnerUsername(resolveSiteMode(…))`, () =>
    eq(personalOwnerFromEnv(mode, owner), resolveOwnerUsername(resolveSiteMode(mode), owner)));

// ── /<dueña> → «/»; lo demás no se toca
for (const [path, owner, want] of [
  ["/ana", "ana", "/"],
  ["/Ana", "ana", "/"],
  ["/ana/", "ana", "/"],
  ["/%41na", "ana", "/"],
  ["/ana", null, null],
  ["/", "ana", null],
  ["/maria", "ana", null],
  ["/ana/curso", "ana", null],
  ["/ana/legal", "ana", null],
  ["/ana/icon", "ana", null],
  ["/panel", "ana", null],
  ["/%E0%A4%A", "ana", null],
] as const)
  test(`ownerRootRedirect(${path}, ${owner}) → ${want}`, () => eq(ownerRootRedirect(path, owner), want));

for (const [username, owner, want] of [
  ["ana", "ana", true],
  ["ANA", "ana", true],
  ["maria", "ana", false],
  ["maria", null, true],
  ["%E0%A4%A", "ana", false],
] as const)
  test(`isPublicUsernameAllowed(${username}, ${owner}) → ${want}`, () => eq(isPublicUsernameAllowed(username, owner), want));

// ── Menú del panel
const hrefs = (items: { href: string }[]) => items.map((i) => i.href);
const labels = (items: { label: string }[]) => items.map((i) => i.label);

test("menú de la plataforma: el de siempre", () => {
  eq(panelNav(PLATFORM_NAV_FLAGS), PANEL_NAV);
});

test("menú personal: sin Plan ni Publicaciones; los códigos van en Mi página y las solicitudes en Personas", () => {
  const items = panelNav({ personal: true, showBookings: true });
  for (const gone of ["/panel/plan", "/panel/publicaciones", "/panel/codigos", "/panel/solicitudes", "/panel/productos"]) eq(hrefs(items).includes(gone), false, gone);
  for (const here of ["/panel/pagina", "/panel/actualidades", "/panel/clientes"]) eq(hrefs(items).includes(here), true, here);
  eq(items.find((i) => i.href === "/panel/comunidad")?.label, "Membresía");
});

test("menú personal: «Ventas» solo si la web cobra, justo después de Personas", () => {
  eq(hrefs(panelNav({ personal: true, showBookings: true })).includes("/panel/ventas"), false);
  const h = hrefs(panelNav({ personal: true, showBookings: true, sales: true }));
  eq(h[h.indexOf("/panel/clientes") + 1], "/panel/ventas");
  eq(hrefs(PANEL_NAV).includes("/panel/cursos"), false, "en la plataforma no hay estudio de cursos en el menú");
});

test("menú personal sin sesiones con reserva aquí: sin Reservas", () => {
  eq(hrefs(panelNav({ personal: true, showBookings: false })).includes("/panel/solicitudes"), false);
});

// ── Marca
const base = { platformName: "Cirella", supportEmail: "hola@cirella.app" };
const owner = { username: "ana", displayName: "Cirella", avatarUrl: "/media/a.webp", email: "ana@cirella.app" };

test("marca en la plataforma: el nombre de la plataforma", () =>
  eq(resolveSiteBrand({ ...base, personal: false, owner: null }), { personal: false, name: "Cirella", avatarUrl: null, ownerUsername: null, supportEmail: "hola@cirella.app" }));

test("marca en modo personal: el nombre y la foto de la página de la dueña", () =>
  eq(resolveSiteBrand({ ...base, personal: true, owner }), { personal: true, name: "Cirella", avatarUrl: "/media/a.webp", ownerUsername: "ana", supportEmail: "ana@cirella.app" }));

test("marca en modo personal con el nombre vacío: el usuario", () => eq(resolveSiteBrand({ ...base, personal: true, owner: { ...owner, displayName: "  " } }).name, "ana"));

test("marca en modo personal sin la cuenta creada todavía: la de la plataforma", () => eq(resolveSiteBrand({ ...base, personal: true, owner: null }).name, "Cirella"));

// ── Textos legales en modo personal
test("privacidad personal: sin plataforma ni Stripe, con los pagos fuera y los derechos", () => {
  // La dueña no se llama como la plataforma: así se ve que el texto no nombra a «Cirella».
  const text = renderPersonalPrivacy({ displayName: "Ana Luna" });
  eq(/Cirella|Stripe/.test(text), false);
  eq(text.includes("Pagos fuera de esta web"), true);
  eq(text.includes("www.aepd.es"), true);
  eq(parseLegalText(text).filter((b) => b.kind === "heading").length, 6);
});

test("privacidad personal: manda el texto propio de la dueña", () => {
  eq(currentPersonalPrivacy({ displayName: "Cirella", legalPrivacy: "## Mío\nTexto" }), "## Mío\nTexto");
  eq(currentPersonalPrivacy({ displayName: "Cirella", legalPrivacy: null }), renderPersonalPrivacy({ displayName: "Cirella" }));
});

test("aviso de otras webs: habla de afiliación y de dónde se compra", () => {
  eq(PERSONAL_THIRD_PARTY_TEXT.includes("afiliación"), true);
  eq(PERSONAL_THIRD_PARTY_TEXT.includes("Productos de pago"), true);
});

// ── npm run personal:setup
const personalEnv = { SITE_MODE: "personal", OWNER_USERNAME: "ana" };

test("readFlags: --clave valor y --clave=valor", () =>
  eq(readFlags(["--email", "a@b.es", "--name=Cirella", "--password", "x y z", "--suelto"]), { email: "a@b.es", name: "Cirella", password: "x y z", suelto: "" }));

test("personal:setup: datos correctos", () =>
  eq(parseSetupArgs(["--email", " Ana@Example.com ", "--name", "Cirella"], personalEnv), {
    ok: true,
    args: { email: "ana@example.com", username: "ana", name: "Cirella", password: null },
  }));

test("personal:setup: se niega en modo plataforma", () => {
  const r = parseSetupArgs(["--email", "a@b.es"], { SITE_MODE: "platform", OWNER_USERNAME: "ana" });
  eq(r.ok, false);
  eq(!r.ok && r.errors[0].startsWith("Este comando solo funciona en modo personal"), true);
});

test("personal:setup: --username distinto de OWNER_USERNAME", () => {
  const r = parseSetupArgs(["--email", "a@b.es", "--username", "maria"], personalEnv);
  eq(!r.ok && r.errors.some((e) => e.includes("no coincide con OWNER_USERNAME")), true);
});

test("personal:setup: sin email, usuario reservado y contraseña corta, todo a la vez", () => {
  const r = parseSetupArgs(["--password", "corta"], { SITE_MODE: "personal", OWNER_USERNAME: "admin" });
  eq(r.ok ? 0 : r.errors.length, 3);
});

test("plan «Personal»: gratis, comisión 0, sin límite, oculto y con todas las funciones", () => {
  eq([PERSONAL_PLAN.priceMonthlyCents, PERSONAL_PLAN.commissionBps, PERSONAL_PLAN.maxProducts, PERSONAL_PLAN.active], [0, 0, null, false]);
  eq(planFeatures({ features: PERSONAL_PLAN.features }), {
    productTypes: [...PRODUCT_TYPES],
    customDesign: true,
    removeBranding: true,
    analytics: "advanced",
    customerArea: true,
    automations: true,
  });
});
