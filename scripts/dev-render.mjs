// La copia de la web de Render en este ordenador (npm run dev:render → http://localhost:3001), al lado de la de
// los ejemplos (la de siempre, en el puerto 3000). Usa su propia base de datos (cirella_render), su carpeta de
// archivos (storage-render) y su carpeta de compilación (.next-render): las dos webs no se mezclan.
// Se llena con C:\Users\Luis\Desktop\_x\traer-de-render.ps1. Los emails no salen: solo se apuntan (log).
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// El puerto: 3001 (o el que le den al abrirla desde el panel de vista previa).
const port = process.env.PORT || "3001";
const db = "postgresql://cirella:cirella@localhost:5432/cirella_render";
const env = {
  ...process.env,
  DATABASE_URL: db,
  DIRECT_URL: db,
  APP_URL: `http://localhost:${port}`,
  SITE_MODE: "personal",
  OWNER_USERNAME: "cirella",
  PAYMENT_PROVIDER: "none",
  DEMO_MODE: "false",
  EMAIL_PROVIDER: "log",
  STORAGE_DRIVER: "local",
  STORAGE_DIR: "./storage-render",
  NEXT_DIST_DIR: ".next-render",
};
const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "-p", port], { env, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
