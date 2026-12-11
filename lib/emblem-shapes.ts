import type { SacredFigure } from "./sacred-figures";
import type { TierMoon } from "./tier-card";

/**
 * Las figuras sagradas y las lunas de los iconos de las membresías hechas cuerpos de verdad en tres dimensiones (las
 * hace girar components/creator-page/emblem-spin.tsx, como los sólidos): el cubo de Metatrón con sus trece puntos, el
 * toro como un donut de líneas, la semilla y la flor de la vida como esferas de círculos, el Sri Yantra como el Meru
 * (triángulos en pisos), la espiral como un remolino, la estrella y el eneagrama con grosor, la vesica como dos esferas
 * que se cruzan. Las lunas son esferas con sus cráteres; la luz no gira con ellas, así se ve siempre su fase.
 * Coordenadas de pantalla: x a la derecha, y hacia abajo, z hacia quien mira. Puro.
 */

export type V3 = [number, number, number];
export type Edge = [number, number];
/** Un cuerpo: sus puntos, sus líneas, los puntos que llevan un punto de luz y los que son estrellas que brillan. */
export type Body = {
  v: V3[];
  e: Edge[];
  dots: number[];
  /** Estos puntos se dibujan como estrellitas (las que dan vueltas a la luna). */
  sparkles?: boolean;
  /** Dónde va en el lienzo de 24 × 24 y cuánto mide su radio. */
  cx: number;
  cy: number;
  size: number;
  /** El radio del cuerpo en sus coordenadas (sin él, el del punto más lejano). */
  norm?: number;
  /** El grosor de sus líneas (1, el de los sólidos). */
  width?: number;
  /** De dónde le llega la luz (solo las lunas): lo que queda a oscuras se ve muy suave. */
  light?: V3;
};
/** Lo que no gira debajo de una luna: su borde y la parte iluminada. */
export type MoonFace = { cx: number; cy: number; r: number; lit: "none" | "full" | "right" | "left"; inner: number };
export type EmblemScene = { bodies: Body[]; faces: MoonFace[] };

const PHI = (1 + Math.sqrt(5)) / 2;
const norm3 = (p: V3): V3 => {
  const l = Math.hypot(...p);
  return [p[0] / l, p[1] / l, p[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

class Build {
  v: V3[] = [];
  e: Edge[] = [];
  dots: number[] = [];
  point(p: V3, dot = false) {
    this.v.push(p);
    if (dot) this.dots.push(this.v.length - 1);
    return this.v.length - 1;
  }
  /** Una línea quebrada por esos puntos (cerrada: vuelve al primero). */
  poly(pts: V3[], closed: boolean) {
    const start = this.v.length;
    pts.forEach((p) => this.v.push(p));
    for (let i = 0; i < pts.length - 1; i++) this.e.push([start + i, start + i + 1]);
    if (closed) this.e.push([start + pts.length - 1, start]);
    return start;
  }
  /** Un círculo de centro `c` y radio `r` en el plano de `u` y `w`. */
  ring(c: V3, u: V3, w: V3, r: number, n = 28) {
    return this.poly(Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return add(add(c, u, r * Math.cos(t)), w, r * Math.sin(t)); }), true);
  }
  /** Un círculo sobre una esfera de radio 1: centrado en la dirección `d`, a `rho` radianes de ella. */
  capRing(d: V3, rho: number, n = 22) {
    const dn = norm3(d);
    const helper: V3 = Math.abs(dn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm3(cross(dn, helper));
    const w = cross(dn, u);
    return this.ring([dn[0] * Math.cos(rho), dn[1] * Math.cos(rho), dn[2] * Math.cos(rho)], u, w, Math.sin(rho), n);
  }
  line(a: number, b: number) {
    this.e.push([a, b]);
  }
  body(extra: Omit<Body, "v" | "e" | "dots">): Body {
    return { v: this.v, e: this.e, dots: this.dots, ...extra };
  }
}

const X: V3 = [1, 0, 0];
const Y: V3 = [0, 1, 0];
const Z: V3 = [0, 0, 1];
const O: V3 = [0, 0, 0];
const ICOSA: V3[] = [-1, 1].flatMap((a) => [-1, 1].flatMap((b): V3[] => [[0, a, b * PHI], [a, b * PHI, 0], [b * PHI, 0, a]])).map(norm3);
const centered = (b: Build, extra: Partial<Body> = {}) => b.body({ cx: 12, cy: 12, size: 10.5, ...extra });

/** Una figura plana con grosor: la misma delante y detrás, unidas en sus puntos (`join`). */
function thick(draw: (b: Build, z: number) => number[], depth: number, dotsToo: boolean) {
  const b = new Build();
  const front = draw(b, depth);
  const back = draw(b, -depth);
  front.forEach((f, i) => b.line(f, back[i]));
  if (dotsToo) b.dots.push(...front, ...back);
  return b;
}

function figure(key: SacredFigure): Body {
  switch (key) {
    case "enneagram":
      return centered(
        thick((b, z) => {
          b.ring([0, 0, z], X, Y, 1, 36);
          const pts = Array.from({ length: 9 }, (_, i): V3 => [Math.sin((i * 2 * Math.PI) / 9), -Math.cos((i * 2 * Math.PI) / 9), z]);
          const idx = pts.map((p) => b.point(p));
          for (const seq of [[1, 4, 2, 8, 5, 7], [0, 3, 6]]) seq.forEach((p, i) => b.line(idx[p], idx[seq[(i + 1) % seq.length]]));
          return idx;
        }, 0.2, true),
        { width: 0.85 },
      );
    case "metatron": {
      const b = new Build();
      const pts: V3[] = [O, ...[-1, 1].flatMap((a) => [-1, 1].flatMap((c): V3[] => [[a, c, 0], [a, 0, c], [0, a, c]])).map(norm3)];
      const idx = pts.map((p) => b.point(p, true));
      for (let i = 0; i < idx.length; i++) for (let j = i + 1; j < idx.length; j++) b.line(idx[i], idx[j]);
      return centered(b, { width: 0.6 });
    }
    case "flower": {
      const b = new Build();
      ICOSA.forEach((d) => b.capRing(d, 0.62, 16));
      return centered(b, { width: 0.7 });
    }
    case "seed": {
      const b = new Build();
      for (let k = 0; k < 6; k++) {
        const p = (k * Math.PI) / 3;
        const d: V3 = [Math.cos(p), 0, Math.sin(p)];
        b.ring([d[0] * 0.5, 0, d[2] * 0.5], d, Y, 0.5, 22);
      }
      b.ring(O, X, Z, 1, 40);
      return centered(b, { width: 0.8 });
    }
    case "vesica": {
      const b = new Build();
      for (const s of [-0.5, 0.5]) {
        b.ring([s, 0, 0], X, Y, 1, 28);
        b.ring([s, 0, 0], X, Z, 1, 28);
        b.ring([s, 0, 0], Y, Z, 1, 20);
      }
      return centered(b, { width: 0.7 });
    }
    case "torus": {
      const b = new Build();
      const R = 0.66;
      const r = 0.34;
      for (let k = 0; k < 14; k++) {
        const p = (k * 2 * Math.PI) / 14;
        const d: V3 = [Math.cos(p), 0, Math.sin(p)];
        b.ring([d[0] * R, 0, d[2] * R], d, Y, r, 12);
      }
      for (const t of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) b.ring([0, r * Math.sin(t), 0], X, Z, R + r * Math.cos(t), 30);
      return centered(b, { width: 0.75 });
    }
    case "sriyantra": {
      // El Meru: nueve triángulos en pisos, del más grande abajo al más pequeño arriba, uno sí y otro no al revés.
      const b = new Build();
      for (let i = 0; i < 9; i++) {
        const y = 0.72 - i * 0.17;
        const s = 1 - i * 0.1;
        const rot = i % 2 ? Math.PI : 0;
        b.poly([0, 1, 2].map((k): V3 => { const t = rot + (k * 2 * Math.PI) / 3; return [s * Math.sin(t), y, s * Math.cos(t)]; }), true);
      }
      b.ring([0, 0.84, 0], X, Z, 1.06, 40);
      b.point([0, -0.82, 0], true);
      return centered(b, { width: 0.85 });
    }
    case "hexagram":
      return centered(
        thick((b, z) => {
          const pts = Array.from({ length: 12 }, (_, k): V3 => { const t = (k * Math.PI) / 6; const r = k % 2 ? 1 / Math.sqrt(3) : 1; return [r * Math.sin(t), -r * Math.cos(t), z]; });
          const start = b.poly(pts, true);
          b.ring([0, 0, z], X, Y, 0.42, 24);
          return pts.map((_, k) => start + k);
        }, 0.22, false),
        { width: 0.9 },
      );
    case "spiral": {
      // Un remolino: la espiral dorada que sube hacia su centro, sobre su círculo.
      const b = new Build();
      const T = 4 * Math.PI;
      const pts: V3[] = [];
      for (let i = 0; i <= 140; i++) {
        const t = (i / 140) * T;
        const r = Math.pow(PHI, -(T - t) / (Math.PI / 2));
        pts.push([r * Math.cos(t), 0.55 - 1.35 * (1 - r), r * Math.sin(t)]);
      }
      const start = b.poly(pts, false);
      b.dots.push(start);
      b.ring([0, 0.55, 0], X, Z, 1, 40);
      return centered(b, { width: 0.95 });
    }
  }
}

// ── Lunas ──

/** Una esfera de luna: tres meridianos, el ecuador y sus cráteres (radio 1). */
function moonSphere(craters: boolean, flower: boolean) {
  const b = new Build();
  for (const m of [0, 60, 120]) {
    const p = (m * Math.PI) / 180;
    b.ring(O, [Math.cos(p), 0, Math.sin(p)], Y, 1, 24);
  }
  b.ring(O, X, Z, 1, 24);
  if (craters)
    for (const [d, rho] of [[[0.3, -0.5, 0.8], 0.3], [[-0.5, 0.25, 0.83], 0.22], [[0.6, 0.45, 0.66], 0.18], [[-0.35, -0.6, -0.72], 0.28], [[0.75, -0.1, -0.65], 0.24], [[-0.8, 0.4, -0.45], 0.2]] as [V3, number][])
      b.capRing(d, rho, 10);
  if (flower) ICOSA.forEach((d) => b.capRing(d, 0.62, 14));
  return b;
}

const LIGHT: Record<"new" | "waxing" | "full" | "waning", V3> = {
  new: [0, 0, -1],
  waxing: [0.75, 0, -0.66],
  full: [0, 0, 1],
  waning: [-0.75, 0, -0.66],
};
const LIT: Record<"new" | "waxing" | "full" | "waning", MoonFace["lit"]> = { new: "none", waxing: "right", full: "full", waning: "left" };

function phase(p: "new" | "waxing" | "full" | "waning", cx: number, size: number, width: number): { body: Body; face: MoonFace } {
  return {
    body: moonSphere(true, false).body({ cx, cy: 12, size, norm: 1, width, light: LIGHT[p] }),
    face: { cx, cy: 12, r: size, lit: LIT[p], inner: Math.round(size * 0.66 * 100) / 100 },
  };
}

function moon(key: TierMoon): EmblemScene {
  switch (key) {
    case "new":
    case "waxing":
    case "full":
    case "waning": {
      const m = phase(key, 12, 9.6, 0.8);
      return { bodies: [m.body], faces: [m.face] };
    }
    case "triple": {
      const ms = [phase("waxing", 4.1, 3.7, 0.5), phase("full", 12, 3.7, 0.5), phase("waning", 19.9, 3.7, 0.5)];
      return { bodies: ms.map((m) => m.body), faces: ms.map((m) => m.face) };
    }
    case "stars": {
      const m = phase("waxing", 12, 6.6, 0.7);
      const s = new Build();
      for (const t of [0.35, 2.45, 4.4]) s.point([1.5 * Math.cos(t), -0.3 * Math.sin(t), 1.5 * Math.sin(t)], true);
      return { bodies: [m.body, s.body({ cx: 12, cy: 12, size: 6.6, norm: 1, sparkles: true })], faces: [m.face] };
    }
    case "flower":
      return {
        bodies: [moonSphere(false, true).body({ cx: 12, cy: 12, size: 9.6, norm: 1, width: 0.7, light: [0, 0, 1] })],
        faces: [{ cx: 12, cy: 12, r: 9.6, lit: "full", inner: 0 }],
      };
  }
}

const cache = new Map<string, EmblemScene>();
/** La escena de una figura sagrada o de una luna (se calcula una vez). */
export function emblemScene(kind: "figure" | "moon", key: string): EmblemScene {
  const id = `${kind}:${key}`;
  let s = cache.get(id);
  if (!s) {
    s = kind === "figure" ? { bodies: [figure(key as SacredFigure)], faces: [] } : moon(key as TierMoon);
    cache.set(id, s);
  }
  return s;
}
