// Sus textos (y los que monta en marcha) se traducen con el diccionario de los modelos: viaja con este código.
import "@/lib/i18n/dict-models";
/**
 * «Tu energía de hoy» («Mi energía», /area/energy): el cielo de hoy leído sobre un perfil ya
 * calculado (lib/birth-profile.ts → computeAll), en los cuatro sistemas, y una síntesis de los cuatro.
 * Puro (sin React, sin red): se calcula en el navegador.
 *
 *   · Astrología: tránsitos de hoy (Sol, Luna, Mercurio a Saturno; Urano, Neptuno y Plutón solo si
 *     están a menos de 1°) a los planetas natales y a los ángulos, con aspectos mayores y orbes
 *     estrechos; y la Luna de hoy: su signo y la casa natal que recorre (si se sabe la hora).
 *   · Diseño Humano: las puertas de hoy (Sol y Tierra con su línea, Luna) y lo que completan en la carta:
 *     canales que se definen hoy con una puerta suya, centros que se definen y puertas suyas que suenan.
 *   · Gene Keys: la llave del día (la puerta del Sol), con sombra, don y siddhi, y si coincide con una
 *     esfera de su perfil.
 *   · Luna: fase y signo de hoy, la relación con su Luna natal (signo y casa), días hasta su retorno
 *     lunar y hasta la próxima luna nueva y llena.
 *
 * Los textos salen de los significados de los datos de los modelos (components/models/data): describen
 * el clima del día y proponen un gesto, sin predicciones.
 */
import { ASPECT_BY_ID, BODY_INFO, HOUSES, SIGNS, signOf } from "../components/models/data/astrology";
import { KEY_BY_N, SPHERE_BY_ID } from "../components/models/data/gene-keys";
import { CENTRE_BY_ID, CHANNELS, GATE_BY_N, channelKey, type Channel, type CentreId } from "../components/models/data/human-design";
import { EIGHT_PHASES, MOON_IN_SIGN, PHASE_GUIDANCE, type MoonPhaseName } from "../components/models/data/moon";
import { lonDiff } from "./astro-calendar";
import type { ComputedProfile } from "./birth-profile";
import { activationsAt, gateStart } from "./human-design-calc";
import { lunarReturnsBetween, lunationsBetween, moonState } from "./lunar-sky";
import { bodyLongitude, bodySpeed, houseOf, type AspectId, type BodyId } from "./natal-chart";
import type { Locale } from "./i18n/config";
import { makeT, type TFn } from "./i18n/dict";

const DAY = 86_400_000;
const norm = (x: number) => ((x % 360) + 360) % 360;
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Los textos en el idioma de quien lo lee: cada frase es una plantilla del diccionario (lib/i18n/dict/models.ts) y
 * sus trozos (planetas, casas, puertas…) ya están traducidos. En alemán no se pasan a minúscula: los sustantivos
 * empiezan siempre por mayúscula.
 */
type Words = { t: TFn; lf: (s: string) => string; lower: (s: string) => string };
const words = (locale: Locale): Words => ({
  t: makeT(locale),
  lf: (s) => (locale === "de" ? s : lowerFirst(s)),
  lower: (s) => (locale === "de" ? s : s.toLowerCase()),
});

/* -------------------------------------------------------------------------- *
 *  Astrología
 * -------------------------------------------------------------------------- */

type TransitBody = Extract<BodyId, "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn" | "uranus" | "neptune" | "pluto">;
type NatalPoint = TransitBody | "asc" | "mc";

/** Orbe máximo de cada cuerpo en tránsito (estrechos: la Luna avanza 13° al día, los lentos casi nada). */
const TRANSIT_ORB: Record<TransitBody, number> = {
  moon: 4,
  sun: 2,
  mercury: 2,
  venus: 2,
  mars: 2,
  jupiter: 1.5,
  saturn: 1.5,
  uranus: 1,
  neptune: 1,
  pluto: 1,
};
const TRANSITING: TransitBody[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const NATAL_BODIES: TransitBody[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const SLOW_NATAL = new Set<NatalPoint>(["jupiter", "saturn", "uranus", "neptune", "pluto"]);
const MAJOR: AspectId[] = ["conjunction", "sextile", "square", "trine", "quincunx", "opposition"];

const ASPECT_TITLE: Record<AspectId, string> = {
  conjunction: "{body} sobre tu {point} natal",
  sextile: "{body} en sextil con tu {point} natal",
  square: "{body} en cuadratura con tu {point} natal",
  trine: "{body} en trígono con tu {point} natal",
  quincunx: "{body} en quincuncio con tu {point} natal",
  opposition: "{body} en oposición a tu {point} natal",
};

const ANGLE_TEXT: Record<"asc" | "mc", { name: string; theme: string }> = {
  asc: {
    name: "Ascendente",
    theme: "cómo empiezas las cosas y cómo te ven al llegar",
  },
  mc: { name: "Medio Cielo", theme: "tu vocación y lo que se ve de ti" },
};

const pointName = (p: NatalPoint) => (p === "asc" || p === "mc" ? ANGLE_TEXT[p].name : BODY_INFO[p].name);
const pointTheme = (p: NatalPoint) => (p === "asc" || p === "mc" ? ANGLE_TEXT[p].theme : BODY_INFO[p].theme);

export interface Transit {
  transit: TransitBody;
  natal: NatalPoint;
  aspect: AspectId;
  /** Grados que le faltan o le sobran para ser exacto. */
  orb: number;
  /** Se está formando (true) o deshaciendo. */
  applying: boolean;
  nature: "armónico" | "tenso" | "neutro";
  title: string;
  text: string;
  tip: string;
}

const TIP = {
  armónico: "Aprovéchalo con un gesto pequeño: lo que fluye también hay que usarlo.",
  tenso: "No hace falta resolverlo hoy: nota dónde aprieta y elige una respuesta en lugar de una reacción.",
  neutro: "Lo que toca se intensifica: dale un rato consciente.",
};

const VERB: Record<Transit["nature"], string> = {
  armónico: "{a} apoya hoy {b}.",
  tenso: "{a} roza hoy con {b}.",
  neutro: "{a} se mezcla hoy con {b}.",
};

function transitText(t: TransitBody, n: NatalPoint, aspect: AspectId, w: Words) {
  const a = ASPECT_BY_ID[aspect];
  const nature = a.nature === "armónico" ? "armónico" : a.nature === "tenso" ? "tenso" : "neutro";
  return {
    nature: nature as Transit["nature"],
    title: w.t(ASPECT_TITLE[aspect], { body: w.t(BODY_INFO[t].name), point: w.t(pointName(n)) }),
    text: `${w.t(VERB[nature], { a: upperFirst(w.t(BODY_INFO[t].theme)), b: w.t(pointTheme(n)) })} ${w.t(a.meaning)}`,
    tip: w.t(TIP[nature]),
  };
}

export interface AstroToday {
  transits: Transit[];
  moon: {
    lon: number;
    sign: string;
    signText: string;
    house: number | null;
    houseText: string | null;
  };
}

export function astroToday(c: ComputedProfile, now: Date, locale: Locale = "es"): AstroToday {
  const w = words(locale);
  const natal = new Map<NatalPoint, number>();
  for (const b of c.chart.bodies) if ((NATAL_BODIES as BodyId[]).includes(b.id)) natal.set(b.id as TransitBody, b.lon);
  if (c.chart.angles) {
    natal.set("asc", c.chart.angles.asc);
    natal.set("mc", c.chart.angles.mc);
  }
  const later = new Date(now.getTime() + 6 * 3_600_000);
  const transits: Transit[] = [];
  for (const t of TRANSITING) {
    const lon = bodyLongitude(t, now);
    const lonLater = bodyLongitude(t, later);
    for (const [n, nLon] of natal) {
      const sep = Math.abs(lonDiff(lon, nLon));
      const sepLater = Math.abs(lonDiff(lonLater, nLon));
      for (const aspect of MAJOR) {
        const angle = ASPECT_BY_ID[aspect].angle;
        const orb = Math.abs(sep - angle);
        // El quincuncio, con algo menos de orbe (es un aspecto menor y fino).
        if (orb > TRANSIT_ORB[t] * (aspect === "quincunx" ? 0.6 : 1)) continue;
        transits.push({
          transit: t,
          natal: n,
          aspect,
          orb,
          applying: Math.abs(sepLater - angle) < orb,
          ...transitText(t, n, aspect, w),
        });
      }
    }
  }
  // Primero lo más exacto (relativo a su orbe) y lo más personal: la Luna, que pasa en horas, y los
  // planetas natales lentos (generacionales) cuentan un poco menos.
  const weight = (x: Transit) => x.orb / TRANSIT_ORB[x.transit] + (x.transit === "moon" ? 0.15 : 0) + (SLOW_NATAL.has(x.natal) ? 0.35 : 0);
  transits.sort((x, y) => weight(x) - weight(y));

  const moonLon = bodyLongitude("moon", now);
  const sign = signOf(moonLon);
  const house = c.chart.houses ? houseOf(moonLon, c.chart.houses.cusps) : null;
  const h = house ? HOUSES[house - 1] : null;
  return {
    transits,
    moon: {
      lon: moonLon,
      sign: w.t(sign.name),
      signText: w.t(MOON_IN_SIGN[sign.n]),
      house,
      houseText: h
        ? w.t("Hoy la Luna recorre tu {house} ({keyword}): {meaning} Ahí pide atención lo que sientes.", { house: w.t(h.name), keyword: w.lower(w.t(h.keyword)), meaning: w.lf(w.t(h.meaning)) })
        : null,
    },
  };
}

/* -------------------------------------------------------------------------- *
 *  Diseño Humano
 * -------------------------------------------------------------------------- */

type DayBody = "sun" | "earth" | "moon";
const DAY_BODIES: DayBody[] = ["sun", "earth", "moon"];
const DAY_BODY_ES: Record<DayBody, string> = {
  sun: "el Sol",
  earth: "la Tierra",
  moon: "la Luna",
};

export interface HdChannelToday {
  channel: Channel;
  /** Puertas de la persona en este canal y las que pone el cielo de hoy (con quién). */
  natalGates: number[];
  transitGates: { gate: number; body: DayBody }[];
  centres: [CentreId, CentreId];
  text: string;
}

export interface HdToday {
  sun: { gate: number; line: number };
  earth: { gate: number; line: number };
  moon: { gate: number; line: number };
  /** Canales que se definen hoy con al menos una puerta de la persona. */
  channels: HdChannelToday[];
  /** Centros abiertos en su carta que hoy se definen por esos canales. */
  newCentres: { id: CentreId; name: string; text: string }[];
  /** Sol, Tierra o Luna de hoy en una puerta que ya tiene activada. */
  resonant: { gate: number; body: DayBody; name: string }[];
  gateText: (gate: number) => string;
  strategy: string;
  authority: string;
}

const gateLabel = (g: number, w: Words) => {
  const gate = GATE_BY_N.get(g);
  return gate ? `${g} (${w.t(gate.name)})` : String(g);
};

export function hdToday(c: ComputedProfile, now: Date, locale: Locale = "es"): HdToday {
  const w = words(locale);
  const and = ` ${w.t("y")} `;
  const hd = c.humanDesign;
  const transit = activationsAt(now);
  // Lo de hoy: el Sol y la Tierra (unos 6 días por puerta) y la Luna (medio día). Los planetas lentos
  // pasan meses en la misma puerta: son el fondo, no el día.
  const byGate = new Map<number, DayBody[]>();
  for (const b of DAY_BODIES) byGate.set(transit[b].gate, [...(byGate.get(transit[b].gate) ?? []), b]);
  const natalKeys = new Set(hd.definedChannels.map((ch) => channelKey(ch.a, ch.b)));

  const channels: HdChannelToday[] = [];
  for (const ch of CHANNELS) {
    if (natalKeys.has(channelKey(ch.a, ch.b))) continue;
    const has = (g: number) => hd.gates.has(g) || byGate.has(g);
    if (!has(ch.a) || !has(ch.b)) continue;
    const natalGates = [ch.a, ch.b].filter((g) => hd.gates.has(g));
    // Un canal hecho solo con el cielo lo tiene hoy todo el mundo: aquí solo los que tocan su carta.
    if (!natalGates.length) continue;
    const transitGates = [ch.a, ch.b].filter((g) => !hd.gates.has(g)).map((g) => ({ gate: g, body: byGate.get(g)![0] }));
    const centres: [CentreId, CentreId] = [GATE_BY_N.get(ch.a)!.centre, GATE_BY_N.get(ch.b)!.centre];
    const by = transitGates.map((t) => w.t("{body} en la puerta {gate}", { body: w.t(DAY_BODY_ES[t.body]), gate: gateLabel(t.gate, w) })).join(and);
    channels.push({
      channel: ch,
      natalGates,
      transitGates,
      centres,
      text: `${w.t("Hoy se define temporalmente el canal {ab} ({name}), entre {c1} y {c2}: {by} completa tu puerta {gates}.", {
        ab: `${ch.a}-${ch.b}`,
        name: w.t(ch.name),
        c1: w.t(CENTRE_BY_ID[centres[0]].name),
        c2: w.t(CENTRE_BY_ID[centres[1]].name),
        by,
        gates: natalGates.map((g) => gateLabel(g, w)).join(and),
      })} ${w.t(ch.gift)}`,
    });
  }

  const reached = new Set<CentreId>(hd.definedCentres);
  for (const ch of channels) for (const ce of ch.centres) reached.add(ce);
  const newCentres = [...reached]
    .filter((id) => !hd.definedCentres.has(id))
    .map((id) => {
      const ce = CENTRE_BY_ID[id];
      return {
        id,
        name: w.t(ce.name),
        text: w.t(ce.role),
      };
    });

  const resonant: HdToday["resonant"] = [];
  for (const body of DAY_BODIES) {
    const g = transit[body].gate;
    if (hd.gates.has(g)) resonant.push({ gate: g, body, name: w.t(GATE_BY_N.get(g)?.name ?? "") });
  }

  return {
    sun: { gate: transit.sun.gate, line: transit.sun.line },
    earth: { gate: transit.earth.gate, line: transit.earth.line },
    moon: { gate: transit.moon.gate, line: transit.moon.line },
    channels,
    newCentres,
    resonant,
    gateText: (g) => w.t(GATE_BY_N.get(g)?.theme ?? ""),
    strategy: w.t(hd.reading.strategy),
    authority: w.t(hd.reading.authority),
  };
}

/* -------------------------------------------------------------------------- *
 *  Gene Keys
 * -------------------------------------------------------------------------- */

export interface GkToday {
  key: number;
  line: number;
  shadow: string;
  gift: string;
  siddhi: string;
  earthKey: number;
  /** Días que le quedan al Sol en esta llave (aprox.). */
  daysLeft: number;
  /** Esferas de su perfil con esta misma llave. */
  spheres: { id: string; name: string; contemplation: string }[];
  text: string;
}

export function gkToday(c: ComputedProfile, now: Date, locale: Locale = "es"): GkToday {
  const w = words(locale);
  const t = activationsAt(now);
  const k = KEY_BY_N.get(t.sun.gate)!;
  const spheres = Object.entries(c.geneKeys.keys)
    .filter(([, n]) => n === k.n)
    .map(([id]) => ({
      id,
      name: w.t(SPHERE_BY_ID[id]?.name ?? id),
      contemplation: w.t(SPHERE_BY_ID[id]?.contemplation ?? ""),
    }));
  // Hasta el principio de la puerta siguiente en el mandala.
  const sunLon = bodyLongitude("sun", now);
  const start = gateStart(t.sun.gate);
  const left = 360 / 64 - norm(sunLon - start);
  const speed = Math.max(0.9, bodySpeed("sun", now));
  return {
    key: k.n,
    line: t.sun.line,
    shadow: w.t(k.shadow),
    gift: w.t(k.gift),
    siddhi: w.t(k.siddhi),
    earthKey: t.earth.gate,
    daysLeft: Math.max(0, Math.round(left / speed)),
    spheres,
    text: w.t(
      "Hoy el Sol pasa por la Llave {n} (línea {line}). Su sombra es {shadow}; su don, {gift}; su siddhi, {siddhi}. Es un clima compartido: fíjate en cuándo aparece la sombra y qué gesto la convierte en don.",
      { n: k.n, line: t.sun.line, shadow: w.lf(w.t(k.shadow)), gift: w.lf(w.t(k.gift)), siddhi: w.lf(w.t(k.siddhi)) },
    ),
  };
}

/* -------------------------------------------------------------------------- *
 *  Luna
 * -------------------------------------------------------------------------- */

export interface MoonToday {
  phase: MoonPhaseName;
  phaseIndex: number;
  illum: number;
  intent: string;
  practice: string;
  sign: string;
  signText: string;
  natalSign: string;
  /** Sin hora: el signo de la Luna natal puede no ser seguro. */
  natalSignUnsure: boolean;
  relation: string;
  house: number | null;
  houseText: string | null;
  returnAt: Date | null;
  daysToReturn: number | null;
  nextNew: Date | null;
  nextFull: Date | null;
  daysToNew: number | null;
  daysToFull: number | null;
}

const daysUntil = (d: Date | null, now: Date) => (d ? Math.max(0, Math.round((d.getTime() - now.getTime()) / DAY)) : null);

function signRelation(today: number, natal: number, w: Words): string {
  const d = (today - natal + 12) % 12;
  const v = { sign: w.t(SIGNS[natal].name) };
  if (d === 0) return w.t("La Luna está hoy en tu signo lunar, {sign}: días de sentirte más en casa contigo. Buen momento para darte lo que de verdad te nutre.", v);
  if (d === 6) return w.t("La Luna está hoy enfrente de tu Luna natal en {sign}: lo que necesitas puede chocar con lo que piden los demás. Date espacio antes de responder.", v);
  if (d === 3 || d === 9) return w.t("La Luna forma hoy una cuadratura con tu Luna natal en {sign}: algo de roce emocional, que también empuja a moverte. Cuídate con suavidad.", v);
  if (d === 4 || d === 8) return w.t("La Luna está hoy en armonía (trígono) con tu Luna natal en {sign}: las emociones fluyen con más facilidad. Aprovecha para lo que te cuesta.", v);
  if (d === 2 || d === 10) return w.t("La Luna hace hoy un sextil con tu Luna natal en {sign}: una pequeña oportunidad de sentirte bien si la buscas.", v);
  return w.t("Hoy la Luna va por un signo neutro respecto a tu Luna natal en {sign}: un clima emocional sin grandes empujones.", v);
}

export function moonToday(c: ComputedProfile, now: Date, locale: Locale = "es"): MoonToday {
  const w = words(locale);
  const s = moonState(now);
  const k = Math.floor(s.elong / 45) % 8;
  const phase = EIGHT_PHASES[k];
  const g = PHASE_GUIDANCE[phase];
  const sign = signOf(s.moonLon);
  const natalSign = signOf(c.natalMoon.moonLon);
  const range = c.natalMoon.range;
  const house = c.chart.houses ? houseOf(s.moonLon, c.chart.houses.cusps) : null;
  const h = house ? HOUSES[house - 1] : null;
  const ret = lunarReturnsBetween(c.natalMoon.moonLon, now, new Date(now.getTime() + 29 * DAY))[0] ?? null;
  const syz = lunationsBetween(now, new Date(now.getTime() + 31 * DAY), "syzygy", false);
  const nextNew = syz.find((l) => l.k === 0)?.at ?? null;
  const nextFull = syz.find((l) => l.k === 4)?.at ?? null;
  return {
    phase,
    phaseIndex: k,
    illum: s.illum,
    intent: w.t(g.intent),
    practice: w.t(g.practice),
    sign: w.t(sign.name),
    signText: w.t(MOON_IN_SIGN[sign.n]),
    natalSign: w.t(natalSign.name),
    natalSignUnsure: !!range && Math.floor(range.from / 30) !== Math.floor(range.to / 30),
    relation: signRelation(sign.n, natalSign.n, w),
    house,
    houseText: h
      ? w.t("En tu carta, la Luna de hoy pasa por la {house} ({keyword}): {meaning}", { house: w.t(h.name), keyword: w.lower(w.t(h.keyword)), meaning: w.lf(w.t(h.meaning)) })
      : null,
    returnAt: ret,
    daysToReturn: daysUntil(ret, now),
    nextNew,
    nextFull,
    daysToNew: daysUntil(nextNew, now),
    daysToFull: daysUntil(nextFull, now),
  };
}

/* -------------------------------------------------------------------------- *
 *  Todo junto y la síntesis
 * -------------------------------------------------------------------------- */

export interface EnergyToday {
  at: Date;
  /** El idioma de sus textos (y de la síntesis). */
  locale: Locale;
  astro: AstroToday;
  hd: HdToday;
  gk: GkToday;
  moon: MoonToday;
}

export function energyToday(c: ComputedProfile, now = new Date(), locale: Locale = "es"): EnergyToday {
  return {
    at: now,
    locale,
    astro: astroToday(c, now, locale),
    hd: hdToday(c, now, locale),
    gk: gkToday(c, now, locale),
    moon: moonToday(c, now, locale),
  };
}

export type EnergySystem = "astrology" | "human-design" | "gene-keys" | "moon";

export interface EnergySynthesis {
  lines: { system: EnergySystem; label: string; text: string }[];
  overall: string;
}

/** Una o dos líneas por sistema y una frase amable para el día (en el idioma de `e`). */
export function energySynthesis(e: EnergyToday): EnergySynthesis {
  const w = words(e.locale);
  const and = ` ${w.t("y")} `;
  const top = e.astro.transits[0];
  const astro = top
    ? w.t(top.orb < 1 ? "{title} (casi exacto): {text}." : "{title}: {text}.", { title: top.title, text: w.lf(top.text.split(". ")[0]) })
    : w.t("Sin aspectos exactos a tu carta: un día tranquilo de fondo, con la Luna en {sign}.", { sign: e.astro.moon.sign });
  const ch = e.hd.channels[0];
  const hd = ch
    ? w.t("Hoy se define temporalmente el canal {ab} ({name}). Vívelo como un préstamo: tu estrategia sigue siendo «{strategy}».", {
        ab: `${ch.channel.a}-${ch.channel.b}`,
        name: w.t(ch.channel.name),
        strategy: e.hd.strategy.replace(/\.$/, ""),
      })
    : e.hd.resonant[0]
      ? w.t("{body} en tu puerta {gate} ({name}): hoy suena más fuerte algo que ya es tuyo.", {
          body: upperFirst(w.t(DAY_BODY_ES[e.hd.resonant[0].body])),
          gate: e.hd.resonant[0].gate,
          name: e.hd.resonant[0].name,
        })
      : w.t("El Sol en la puerta {gate}.{line}: {theme}", { gate: e.hd.sun.gate, line: e.hd.sun.line, theme: w.lf(e.hd.gateText(e.hd.sun.gate)) });
  const gk = e.gk.spheres.length
    ? w.t("Llave {n}: de {shadow} a {gift}, en tu {spheres}.", { n: e.gk.key, shadow: w.lf(e.gk.shadow), gift: w.lf(e.gk.gift), spheres: e.gk.spheres.map((s) => s.name).join(` ${w.t("y tu")} `) })
    : w.t("Llave {n}: de {shadow} a {gift}.", { n: e.gk.key, shadow: w.lf(e.gk.shadow), gift: w.lf(e.gk.gift) });
  const moon = w.t("{phase} en {sign}: {intent}. {practice}", { phase: w.t(e.moon.phase), sign: e.moon.sign, intent: w.lower(e.moon.intent), practice: e.moon.practice });

  const tense = e.astro.transits.filter((t) => t.nature === "tenso").length;
  const soft = e.astro.transits.filter((t) => t.nature === "armónico").length;
  const waxing = e.moon.phaseIndex < 4;
  const base =
    tense > soft
      ? "Un día para ir a tu ritmo: no todo lo que se mueve pide respuesta hoy."
      : soft > tense
        ? "Un día amable para dar un paso pequeño en lo que te importa."
        : "Un día para escucharte y elegir con calma.";
  const overall = `${w.t(base)} ${w.t(waxing ? "La Luna crece: suma, empieza, riega lo sembrado." : "La Luna mengua: suelta, ordena, descansa.")}`;
  return {
    lines: [
      { system: "astrology", label: w.t("Astrología"), text: astro },
      { system: "human-design", label: w.t("Human Design"), text: hd },
      { system: "gene-keys", label: w.t("Gene Keys"), text: gk },
      { system: "moon", label: w.t("Luna"), text: moon },
    ],
    overall,
  };
}
