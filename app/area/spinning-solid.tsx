"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { defaultEmblem, type TierSolid } from "@/lib/tier-card";

/**
 * El sólido platónico de un nivel de membresía en tres dimensiones, girando como en el modelo de geometría
 * por partes (components/course/layers/geo.tsx): las aristas de delante más gruesas y brillantes que las
 * de detrás, y un punto en cada vértice. `solid`: cuál (sin él, el de su nivel: I tetraedro, II icosaedro, III y
 * más dodecaedro). Además de los cinco platónicos: la merkaba, el cuboctaedro, el dodecaedro estrellado y la esfera de luz.
 * Toma el color de donde se pone (`currentColor`). Si la alumna prefiere menos movimiento, se queda quieto.
 */
const PHI = (1 + Math.sqrt(5)) / 2;
type V3 = [number, number, number];
type Edge = [number, number];
/** Un sólido: sus vértices, sus aristas y si lleva un punto en cada vértice. */
type Shape = { v: V3[]; e: Edge[]; dots: boolean };

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Las aristas que miden lo que mide la más corta (`nth` = 1: la segunda medida, para las estrellas). */
function edgesAt(v: V3[], nth = 0): Edge[] {
  const lens: number[] = [];
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
    const d = dist(v[i], v[j]);
    if (!lens.some((l) => Math.abs(l - d) < 1e-6)) lens.push(d);
  }
  lens.sort((a, b) => a - b);
  const want = lens[nth];
  const out: Edge[] = [];
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (Math.abs(dist(v[i], v[j]) - want) < 1e-6) out.push([i, j]);
  return out;
}
const shape = (v: V3[], nth = 0): Shape => ({ v, e: edgesAt(v, nth), dots: true });

const TETRA: V3[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
const CUBE: V3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): V3 => [x, y, z])));
const ICOSA: V3[] = [-1, 1].flatMap((a) => [-1, 1].flatMap((b): V3[] => [[0, a, b * PHI], [a, b * PHI, 0], [b * PHI, 0, a]]));

/** La merkaba: dos tetraedros cruzados (cada uno con sus seis aristas). */
function merkaba(): Shape {
  const v: V3[] = [...TETRA, ...TETRA.map(([x, y, z]): V3 => [-x, -y, -z])];
  const e: Edge[] = [];
  for (const o of [0, 4]) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) e.push([o + i, o + j]);
  return { v, e, dots: true };
}

/** La esfera de luz: cuatro meridianos, el ecuador y dos paralelos, sin puntos. */
function sphere(): Shape {
  const v: V3[] = [];
  const e: Edge[] = [];
  const N = 28;
  const ring = (at: (t: number) => V3) => {
    const start = v.length;
    for (let i = 0; i < N; i++) v.push(at((i / N) * Math.PI * 2));
    for (let i = 0; i < N; i++) e.push([start + i, start + ((i + 1) % N)]);
  };
  for (const m of [0, 45, 90, 135]) {
    const p = (m * Math.PI) / 180;
    ring((t) => [Math.cos(t) * Math.cos(p), Math.sin(t), Math.cos(t) * Math.sin(p)]);
  }
  for (const lat of [-0.5, 0, 0.5]) {
    const r = Math.sqrt(1 - lat * lat);
    ring((t) => [r * Math.cos(t), lat, r * Math.sin(t)]);
  }
  return { v, e, dots: false };
}

const SHAPES: Record<TierSolid, Shape> = {
  tetra: shape(TETRA),
  cube: shape(CUBE),
  octa: shape([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]),
  icosa: shape(ICOSA),
  dodeca: shape([...CUBE, ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b): V3[] => [[0, a / PHI, b * PHI], [a / PHI, b * PHI, 0], [b * PHI, 0, a / PHI]]))]),
  merkaba: merkaba(),
  cubocta: shape([-1, 1].flatMap((a) => [-1, 1].flatMap((b): V3[] => [[a, b, 0], [a, 0, b], [0, a, b]]))),
  // El pequeño dodecaedro estrellado: los vértices del icosaedro unidos en estrellas de cinco puntas.
  stellated: shape(ICOSA, 1),
  sphere: sphere(),
};

export function SpinningSolid({ level, solid, className, style, speed = 0.45, offset = 0 }: { level: number; solid?: TierSolid; className?: string; style?: CSSProperties; speed?: number; offset?: number }) {
  const [a, setA] = useState(0.6 + offset);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      setA((x) => x + ((t - last) / 1000) * speed);
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed]);

  const base = defaultEmblem(level);
  const { v, e, dots } = SHAPES[solid ?? (base.kind === "solid" ? base.key : "tetra")];
  const r = Math.max(...v.map((p) => Math.hypot(...p)));
  // Gira sobre el eje vertical, inclinado y con un leve balanceo, como en el modelo.
  const tilt = 0.42 + Math.sin(a * 0.6) * 0.12;
  const S = 10.5;
  const pts = v.map(([x, y, z]) => {
    const x1 = x * Math.cos(a) + z * Math.sin(a);
    const z1 = -x * Math.sin(a) + z * Math.cos(a);
    const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt);
    const z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);
    return { x: 12 + (x1 / r) * S, y: 12 + (y2 / r) * S, z: (z2 / r + 1) / 2 };
  });
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" className={className} style={style} aria-hidden>
      {e.map(([i, j], n) => {
        const z = (pts[i].z + pts[j].z) / 2;
        return (
          <path
            key={n}
            d={`M${pts[i].x.toFixed(2)} ${pts[i].y.toFixed(2)}L${pts[j].x.toFixed(2)} ${pts[j].y.toFixed(2)}`}
            stroke="currentColor"
            strokeOpacity={0.3 + 0.7 * z}
            strokeWidth={0.55 + 0.6 * z}
            strokeLinecap="round"
          />
        );
      })}
      {dots && pts.map((p, i) => (
        <circle key={i} cx={p.x.toFixed(2)} cy={p.y.toFixed(2)} r={0.35 + 0.45 * p.z} fill="currentColor" fillOpacity={0.45 + 0.55 * p.z} />
      ))}
    </svg>
  );
}
