import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
/** Segundo servidor, en modo personal (la web de Cirella): lo usan las pruebas e2e/personal*.spec.ts y otras. */
const PERSONAL_PORT = Number(process.env.E2E_PERSONAL_PORT ?? 3101);

// `next start` valida la configuración al arrancar (instrumentation.ts): entorno de pruebas con
// demo, emails en el buzón y archivos en disco.
const testEnv = {
  APP_ENV: "test",
  DEMO_MODE: "true",
  EMAIL_PROVIDER: "log",
  STORAGE_DRIVER: "local",
};

/**
 * Pruebas de extremo a extremo.
 *   npm run build:e2e && npm run db:reset && npm run test:e2e
 * Las pruebas leen la BD con Prisma: DATABASE_URL tiene que estar en el entorno (p. ej. `set -a; . ./.env.example;
 * set +a` antes), y el build de la plataforma se hace con un .env sin SITE_MODE=personal.
 * Usa una BD de demo recién sembrada y arranca dos `next start`. El modo del sitio queda fijado al compilar
 * (NEXT_PUBLIC_SITE_MODE, next.config.ts), así que hay dos builds: .next para la plataforma (puerto 3100, la de
 * casi todas las pruebas) y .next-personal para la web personal (3101); npm run build:e2e hace los dos.
 * La web no cobra (lib/requests.ts): lo que se pide va por solicitud, sin pasarela.
 * ffmpeg tiene que estar en el PATH al sembrar (npm run db:reset): hace los vídeos y audios de la demo que usan
 * e2e/paginas.spec.ts y otras (sin él, las lecciones de vídeo se quedan sin archivo).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["iPhone 13"],
    browserName: "chromium",
    // Las horas del calendario se enseñan en la zona del navegador: la de Cirella, como en la demo.
    timezoneId: "Europe/Madrid",
    trace: "retain-on-failure",
    // La web va en alemán por defecto (lib/i18n/config.ts) y las pruebas leen los textos en español: como
    // una visitante que eligió «Español» (cookie de idioma). El panel ya va en español por defecto.
    storageState: {
      cookies: [{ name: "cirella_lang", value: "es", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" }],
      origins: [],
    },
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : undefined,
  },
  webServer: [
    {
      command: `npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: true,
      timeout: 120_000,
      env: { ...testEnv, APP_URL: `http://localhost:${PORT}`, SITE_MODE: "platform", PAYMENT_PROVIDER: "simulated" },
    },
    {
      // Modo personal: la web de una sola dueña (Cirella, de la demo).
      command: `npx next start -p ${PERSONAL_PORT}`,
      url: `http://localhost:${PERSONAL_PORT}`,
      reuseExistingServer: true,
      timeout: 120_000,
      env: { ...testEnv, NEXT_DIST_DIR: ".next-personal", APP_URL: `http://localhost:${PERSONAL_PORT}`, SITE_MODE: "personal", OWNER_USERNAME: "ana", PAYMENT_PROVIDER: "none" },
    },
  ],
});
