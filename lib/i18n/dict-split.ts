/**
 * Qué textos del diccionario viajan siempre al navegador y cuáles solo cuando hacen falta.
 *
 * Los diccionarios grandes de partes concretas (el panel, los emails y los modelos de los cursos) no van en el
 * JavaScript de la web pública: los carga el código de esas partes (lib/i18n/client-panel.tsx y
 * lib/i18n/client-models.tsx). Lo que de ellos se usa fuera de su parte, y las claves que están en más de un
 * diccionario, van copiados en lib/i18n/dict/shared.ts (con el valor que gana hoy), que sí viaja siempre.
 * `npm run i18n:shared` lo vuelve a generar; la prueba unitaria i18n-reparto avisa si se ha quedado atrás.
 *
 * Puro (sin BD ni Next): lo usan el generador y la prueba.
 */
import fs from "node:fs";
import path from "node:path";
import type { DictEntries } from "./dict/types";

/** Los diccionarios que no viajan siempre, con las carpetas de su parte (donde se cargan). */
export const PRIVATE_DICTS = {
  panel: ["app/panel/", "app/admin/", "components/panel/", "components/email-editor/", "lib/email/"],
  email: ["lib/email/"],
  models: ["components/models/", "components/course/"],
  // La portada de la plataforma: se traduce en el servidor (getT).
  landing: ["app/page.tsx", "components/marketing.tsx", "lib/plans.ts"],
} as const;
export type PrivateDict = keyof typeof PRIVATE_DICTS;

/** Los archivos de código de la web (sin los diccionarios). */
export function sourceFiles(root: string): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "node_modules" && !p.endsWith(path.join("lib", "i18n", "dict"))) walk(p);
      } else if (/\.(ts|tsx|mjs)$/.test(e.name)) out.push({ file: path.relative(root, p).split(path.sep).join("/"), text: fs.readFileSync(p, "utf8") });
    }
  };
  for (const d of ["app", "components", "lib"]) walk(path.join(root, d));
  return out;
}

/** ¿Está el archivo en la parte de ese diccionario (sus carpetas)? */
export const inHome = (file: string, name: PrivateDict) => (PRIVATE_DICTS[name] as readonly string[]).some((h) => file.startsWith(h));

/** Lo que importa un archivo sin esperar (no `import type` ni `import()`), ya resuelto a archivos de la web. */
function staticImports(file: string, text: string, known: Set<string>): string[] {
  const out: string[] = [];
  const re = /^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm;
  for (const m of text.matchAll(re)) {
    const spec = m[1];
    const base = spec.startsWith("@/") ? spec.slice(2) : spec.startsWith(".") ? path.posix.join(path.posix.dirname(file), spec) : null;
    if (!base) continue;
    const hit = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((e) => base + e).find((c) => known.has(c));
    if (hit) out.push(hit);
  }
  return out;
}

/**
 * ¿Es código que solo corre en el servidor? Lo que importa no viaja al navegador (se traduce allí, con todo el
 * diccionario). Las páginas y los componentes del servidor no cuentan: lo que pasan a <Tr> se traduce en el navegador.
 */
export function serverOnly(file: string, text: string): boolean {
  return (
    /^\s*["']use server["']/m.test(text) ||
    /^import ["']server-only["'];?$/m.test(text) ||
    /\/route\.tsx?$/.test(file) ||
    /^import .* from ["'](?:@\/lib\/db|\.\/db|\.\.\/db|@prisma\/client)["'];?$/m.test(text)
  );
}

/**
 * Los archivos de las partes privadas a los que llega el resto de la web importándolos sin esperar: viajan con la
 * web pública, así que sus textos tienen que ir en lo compartido y no pueden cargar el diccionario de su parte. No se
 * sigue lo que importa el código del servidor (serverOnly).
 */
export function reachedFromOutside(files: { file: string; text: string }[], name: PrivateDict): Set<string> {
  const known = new Set(files.map((f) => f.file));
  const byFile = new Map(files.map((f) => [f.file, f.text]));
  const reached = new Set<string>();
  const queue = files.filter((f) => !inHome(f.file, name) && !serverOnly(f.file, f.text)).map((f) => f.file);
  const seen = new Set(queue);
  while (queue.length) {
    const f = queue.pop()!;
    for (const dep of staticImports(f, byFile.get(f) ?? "", known)) {
      if (seen.has(dep) || serverOnly(dep, byFile.get(dep) ?? "")) continue;
      seen.add(dep);
      queue.push(dep);
      if (inHome(dep, name)) reached.add(dep);
    }
  }
  return reached;
}

/** ¿Aparece la clave escrita tal cual en el código (entre comillas o como texto de <Tr>)? */
function usedIn(text: string, key: string) {
  return text.includes(JSON.stringify(key)) || text.includes(`'${key}'`) || text.includes("`" + key + "`");
}

/**
 * Las claves de los diccionarios privados que tienen que viajar siempre: las que se usan fuera de su parte y las
 * que están en más de un diccionario (así el navegador da el mismo texto que el servidor, que los tiene todos).
 * `ordered` es la lista de diccionarios en el orden en que se juntan (el último gana).
 */
export function sharedEntries(
  ordered: { name: string; entries: DictEntries }[],
  files: { file: string; text: string }[],
): DictEntries {
  const owners = new Map<string, string[]>();
  for (const { name, entries } of ordered) for (const k of Object.keys(entries)) owners.set(k, [...(owners.get(k) ?? []), name]);
  const effective: DictEntries = Object.assign({}, ...ordered.map((d) => d.entries));
  const keep = new Set<string>();
  for (const { name, entries } of ordered) {
    if (!(name in PRIVATE_DICTS)) continue;
    const reached = reachedFromOutside(files, name as PrivateDict);
    const outside = files.filter((f) => !inHome(f.file, name as PrivateDict) || reached.has(f.file));
    for (const k of Object.keys(entries)) {
      if ((owners.get(k)?.length ?? 0) > 1 || outside.some((f) => usedIn(f.text, k))) keep.add(k);
    }
  }
  return Object.fromEntries([...keep].sort().map((k) => [k, effective[k]]));
}

/** El archivo lib/i18n/dict/shared.ts con esas entradas. */
export function sharedFile(entries: DictEntries): string {
  const lines = Object.entries(entries).map(([k, v]) => `  ${JSON.stringify(k)}: { de: ${JSON.stringify(v.de)}, en: ${JSON.stringify(v.en)} },`);
  return `// Generado por \`npm run i18n:shared\` (lib/i18n/dict-split.ts): no se edita a mano.
// Textos de los diccionarios del panel, los emails y los modelos que hacen falta también fuera de su parte (o que
// están en más de un diccionario), con el valor que gana. Viajan siempre al navegador.
import type { DictEntries } from "./types";

export const SHARED: DictEntries = {
${lines.join("\n")}
};
`;
}
