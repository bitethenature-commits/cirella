/**
 * El reparto del diccionario (lib/i18n/dict-split.ts): la web pública no se lleva los textos del panel, los emails ni
 * los modelos, y aun así traduce igual que el servidor.
 */
import fs from "node:fs";
import path from "node:path";
import { tr } from "../../lib/i18n/dict";
import { FULL, ORDERED } from "../../lib/i18n/dict-all";
import { inHome, PRIVATE_DICTS, reachedFromOutside, sharedEntries, sourceFiles } from "../../lib/i18n/dict-split";
import { SHARED } from "../../lib/i18n/dict/shared";
import { eq, ok, test } from "./harness";

const root = path.resolve(__dirname, "../..");

test("lib/i18n/dict/shared.ts está al día (si no: npm run i18n:shared)", () => {
  const want = sharedEntries(ORDERED, sourceFiles(root));
  const missing = Object.keys(want).filter((k) => !(k in SHARED));
  const stale = Object.keys(SHARED).filter((k) => !(k in want));
  const changed = Object.keys(want).filter((k) => k in SHARED && JSON.stringify(want[k]) !== JSON.stringify(SHARED[k]));
  eq({ missing: missing.slice(0, 5), stale: stale.slice(0, 5), changed: changed.slice(0, 5) }, { missing: [], stale: [], changed: [] });
});

test("el diccionario del navegador no importa el panel, los emails ni los modelos", () => {
  const src = fs.readFileSync(path.join(root, "lib/i18n/dict.ts"), "utf8");
  for (const name of Object.keys(PRIVATE_DICTS)) ok(!new RegExp(`^import .*"\\./dict/${name}"`, "m").test(src), name);
  // Solo en el servidor (typeof window), donde Next lo deja fuera del navegador.
  ok(/if \(typeof window === "undefined"\) \{[\s\S]*require\("\.\/dict-all"\)/.test(src));
});

test("en el servidor traduce todo como antes (el último diccionario gana)", () => {
  let n = 0;
  for (const [k, v] of Object.entries(FULL)) {
    if (tr("de", k) !== v.de || tr("en", k) !== v.en) throw new Error(`«${k}» no da su traducción`);
    n++;
  }
  ok(n > 5000, `${n} textos`);
  eq(tr("es", "Guardar mi panel"), "Guardar mi panel");
});

test("el panel y los modelos usan sus propios Tr/useT, salvo lo que la web pública importa (eso, el de siempre)", () => {
  const files = sourceFiles(root);
  for (const [name, client] of [["panel", "client-panel"], ["models", "client-models"]] as const) {
    const reached = reachedFromOutside(files, name);
    const home = files.filter((f) => inHome(f.file, name));
    // Lo que viaja con la web pública no puede cargar el diccionario de su parte (se lo llevaría la web).
    eq(home.filter((f) => reached.has(f.file) && f.text.includes(`i18n/${client}"`)).map((f) => f.file), [], name);
    // El resto de la parte carga sus textos con su propio Tr/useT.
    eq(home.filter((f) => !reached.has(f.file) && f.text.includes('from "@/lib/i18n/client"')).map((f) => f.file), [], name);
  }
});
