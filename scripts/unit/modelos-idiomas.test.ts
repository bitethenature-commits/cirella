/**
 * Los textos de las piezas de los modelos de los cursos (lo que sale al tocar una pieza) en alemán e inglés: cada
 * frase sale de una plantilla del diccionario con sus huecos traducidos (components/course/layers/common.ts →
 * pieceT). Ninguna pieza, con carta o sin ella, puede quedar en español.
 */
import { computeAll } from "../../lib/birth-profile";
import { tr } from "../../lib/i18n/dict";
import { LAYER_KEYS } from "../../lib/lesson-blocks";
import { systemPiece } from "../../components/course/system-layers";
import { eq, ok, test } from "./harness";

const place = { name: "Madrid", lat: 40.4168, lon: -3.7038, tz: "Europe/Madrid" };
const c = computeAll({ name: "Laura", date: "1990-03-21", time: "08:30", place });
const other = computeAll({ name: "Marta", date: "1985-07-12", time: "14:10", place: { ...place, name: "Sevilla", lat: 37.38, lon: -5.98 } });

// Palabras que solo salen en español (ni en alemán ni en inglés).
const SPANISH = /(^|[^\p{L}])(del|que|está|están|para|por|una|las|tus|cuando|hoy|cada|casa|signo|llave|puerta|Tu|Tus|Cada|Una)(?=[^\p{L}]|$)|\p{L}ción(?=[^\p{L}]|$)/u;

/** Los textos de todas las piezas en un idioma, tal y como se ven (pasan además por <Tr>). */
function texts(locale: "es" | "de" | "en") {
  const out: { where: string; text: string }[] = [];
  for (const [layer, keys] of Object.entries(LAYER_KEYS)) {
    for (const key of keys as string[]) {
      // Las claves con «:» son las notas de la dueña en el editor.
      if (key.includes(":") && !/^\d+:/.test(key) && !/^(venus|activation|pearl):/.test(key)) continue;
      for (const cc of [c, null]) {
        const ctx = { option: null as string | null, c: cc, focus: null, shift: 0, locale, others: cc ? [{ name: "Marta" }] : [], otherIndex: 0, other: cc ? other : null };
        let p: Record<string, unknown>;
        try {
          p = systemPiece(layer as never, key, ctx as never) as never;
        } catch {
          // Los dioses de las runas solo existen con su configuración («Por dios o diosa»).
          p = systemPiece(layer as never, key, { ...ctx, option: "gods" } as never) as never;
        }
        for (const f of ["name", "kicker", "meaning", "personal"]) {
          const v = p[f];
          if (typeof v === "string" && v) out.push({ where: `${layer} ${key} ${f}`, text: locale === "es" ? v : tr(locale, v) });
        }
      }
    }
  }
  return out;
}

for (const locale of ["de", "en"] as const) {
  test(`modelos de los cursos en ${locale === "de" ? "alemán" : "inglés"}: ninguna pieza en español`, () => {
    const all = texts(locale);
    ok(all.length > 5000, `${all.length} textos`);
    const spanish = all.filter((x) => SPANISH.test(x.text)).map((x) => `${x.where}: ${x.text.slice(0, 100)}`);
    eq(spanish.slice(0, 5), []);
  });
}

test("modelos de los cursos en español: las frases de siempre", () => {
  const all = texts("es");
  const by = (where: string) => all.find((x) => x.where === where)?.text ?? "";
  ok(by("astro-rulers 0 name") === "Aries, regido por Marte", by("astro-rulers 0 name"));
  ok(by("hd-gates 61 name") === "Puerta 61 · Misterio", by("hd-gates 61 name"));
  ok(by("gk-keys 1 name").startsWith("Llave 1 · "), by("gk-keys 1 name"));
  ok(/^Tu Luna natal está aquí, a \d+° de /.test(all.find((x) => x.where.startsWith("moon-signs") && x.where.endsWith("personal"))?.text ?? ""), "Luna natal");
});
