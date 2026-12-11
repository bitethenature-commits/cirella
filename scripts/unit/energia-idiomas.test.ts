/**
 * «Tu energía de hoy» (lib/energy-today.ts) en el idioma de quien la lee: cada frase sale de una plantilla del
 * diccionario, con sus trozos traducidos. En español, las frases de siempre.
 */
import { computeAll } from "../../lib/birth-profile";
import { energySynthesis, energyToday } from "../../lib/energy-today";
import { eq, ok, test } from "./harness";

const profile = { name: "Laura", date: "1990-03-21", time: "08:30", place: { name: "Madrid", lat: 40.4168, lon: -3.7038, tz: "Europe/Madrid" } };
const at = new Date("2026-11-30T10:00:00Z");
const c = computeAll(profile);

/** Todos los textos que enseña «Mi energía». */
function texts(locale: "es" | "de" | "en") {
  const e = energyToday(c, at, locale);
  const s = energySynthesis(e);
  return [
    ...s.lines.map((l) => `${l.label}: ${l.text}`),
    s.overall,
    ...e.astro.transits.flatMap((t) => [t.title, t.text, t.tip]),
    e.astro.moon.signText,
    e.astro.moon.houseText ?? "",
    ...e.hd.channels.map((ch) => ch.text),
    ...e.hd.newCentres.flatMap((x) => [x.name, x.text]),
    e.gk.text,
    e.moon.relation,
    e.moon.houseText ?? "",
    e.moon.intent,
    e.moon.practice,
  ];
}

// Palabras que solo salen en las frases en español (no en nombres propios como «Gene Keys»).
const SPANISH = /\b(hoy|tu|puerta|Llave|sombra|clima|recorre|Luna|signo|casa|canal)\b/;

test("en español, las frases de siempre", () => {
  const s = energySynthesis(energyToday(c, at, "es"));
  eq(s.lines.map((l) => l.label), ["Astrología", "Human Design", "Gene Keys", "Luna"]);
  ok(s.lines[2].text.startsWith("Llave 9: de inercia a determinación"), s.lines[2].text);
  ok(energyToday(c, at, "es").gk.text.startsWith("Hoy el Sol pasa por la Llave 9 (línea"), "Gene Keys");
});

for (const locale of ["de", "en"] as const) {
  test(`en ${locale === "de" ? "alemán" : "inglés"}: ninguna frase en español`, () => {
    const spanish = texts(locale).filter((t) => SPANISH.test(t));
    eq(spanish.slice(0, 3), []);
  });
}

test("en alemán, sin pasar a minúscula los sustantivos", () => {
  const e = energyToday(c, at, "de");
  ok(e.gk.text.includes("Sein Schatten ist Trägheit"), e.gk.text);
  ok(energySynthesis(e).lines[2].text.startsWith("Schlüssel 9: von Trägheit zu Entschlossenheit"), energySynthesis(e).lines[2].text);
});

test("el modelo «Día» de los cursos, en alemán e inglés; en español, como siempre", async () => {
  const { dayPiece } = await import("../../components/course/layers/day");
  const piece = (locale: "es" | "de" | "en", key = "d0") => dayPiece("day-week", key, { option: null, c, focus: null, shift: 0, locale });
  const es = piece("es");
  ok(es.name.startsWith("Hoy · "), es.name);
  ok(es.meaning.startsWith("🌙 Luna: "), es.meaning);
  ok(es.kicker.includes(" · Llave "), es.kicker);
  for (const locale of ["de", "en"] as const) {
    for (const key of ["d0", "d1", "d3"]) {
      const p = piece(locale, key);
      const all = [p.name, p.kicker, p.meaning, p.personal ?? ""];
      eq(all.filter((x) => SPANISH.test(x) || /\b(Hoy|Mañana|Ayer|lunes|martes|miércoles|jueves|viernes|sábado|domingo)\b/.test(x)).map((x) => x.slice(0, 120)), [], `${locale} ${key}`);
    }
  }
  ok(piece("de").name.startsWith("Heute · "), piece("de").name);
});
