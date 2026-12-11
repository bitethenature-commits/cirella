"use client";

import { useEffect, useState } from "react";
import { emblemScene, type Body, type MoonFace } from "@/lib/emblem-shapes";

/**
 * Una figura sagrada o una luna de los iconos de las membresías girando en tres dimensiones, igual que los sólidos
 * (app/area/spinning-solid.tsx): sobre el eje vertical, inclinada y con un leve balanceo; las líneas de delante más
 * gruesas y brillantes que las de detrás. Los cuerpos están en lib/emblem-shapes.ts. En las lunas, la luz no gira:
 * la parte a oscuras se ve muy suave y la iluminada sigue en su sitio mientras la luna gira debajo.
 * Toma el color de donde se pone (`currentColor`). Si se prefiere menos movimiento, se queda quieta.
 */

const f2 = (n: number) => n.toFixed(2);

/** La parte iluminada (quieta) de una luna. */
function LitFace({ f }: { f: MoonFace }) {
  const top = f.cy - f.r;
  const bottom = f.cy + f.r;
  return (
    <>
      <circle cx={f.cx} cy={f.cy} r={f.r} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.5} />
      {f.lit === "full" && <circle cx={f.cx} cy={f.cy} r={f.r} fill="currentColor" fillOpacity={0.16} />}
      {(f.lit === "right" || f.lit === "left") && (
        <path
          d={
            f.lit === "right"
              ? `M${f.cx} ${top}A${f.r} ${f.r} 0 0 1 ${f.cx} ${bottom}A${f.inner} ${f.r} 0 0 0 ${f.cx} ${top}Z`
              : `M${f.cx} ${top}A${f.r} ${f.r} 0 0 0 ${f.cx} ${bottom}A${f.inner} ${f.r} 0 0 1 ${f.cx} ${top}Z`
          }
          fill="currentColor"
          fillOpacity={0.22}
        />
      )}
    </>
  );
}

function BodyLines({ b, a, tilt }: { b: Body; a: number; tilt: number }) {
  const r = b.norm ?? Math.max(...b.v.map((p) => Math.hypot(...p)));
  const w = b.width ?? 1;
  const pts = b.v.map(([x, y, z]) => {
    const x1 = x * Math.cos(a) + z * Math.sin(a);
    const z1 = -x * Math.sin(a) + z * Math.cos(a);
    const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt);
    const z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);
    // La luz: cuánto mira este punto hacia ella (las lunas son esferas de radio 1, así que el punto es su normal).
    let lit = 1;
    if (b.light) {
      const l = Math.hypot(x1, y2, z2) || 1;
      const d = (x1 * b.light[0] + y2 * b.light[1] + z2 * b.light[2]) / l;
      lit = 0.14 + 0.86 * Math.min(1, Math.max(0, (d + 0.1) / 0.4));
    }
    return { x: b.cx + (x1 / r) * b.size, y: b.cy + (y2 / r) * b.size, z: Math.min(1, Math.max(0, (z2 / r + 1) / 2)), lit };
  });
  return (
    <>
      {b.e.map(([i, j], n) => {
        const z = (pts[i].z + pts[j].z) / 2;
        const lit = (pts[i].lit + pts[j].lit) / 2;
        return (
          <path
            key={n}
            d={`M${f2(pts[i].x)} ${f2(pts[i].y)}L${f2(pts[j].x)} ${f2(pts[j].y)}`}
            stroke="currentColor"
            strokeOpacity={(0.25 + 0.75 * z) * lit}
            strokeWidth={(0.5 + 0.6 * z) * w}
            strokeLinecap="round"
          />
        );
      })}
      {b.dots.map((i) => {
        const p = pts[i];
        if (b.sparkles) {
          const s = 0.8 + 1.3 * p.z;
          return (
            <path
              key={`d${i}`}
              d={`M${f2(p.x)} ${f2(p.y - s)}Q${f2(p.x)} ${f2(p.y)} ${f2(p.x + s)} ${f2(p.y)}Q${f2(p.x)} ${f2(p.y)} ${f2(p.x)} ${f2(p.y + s)}Q${f2(p.x)} ${f2(p.y)} ${f2(p.x - s)} ${f2(p.y)}Q${f2(p.x)} ${f2(p.y)} ${f2(p.x)} ${f2(p.y - s)}Z`}
              fill="currentColor"
              fillOpacity={0.35 + 0.65 * p.z}
            />
          );
        }
        return <circle key={`d${i}`} cx={f2(p.x)} cy={f2(p.y)} r={f2((0.3 + 0.4 * p.z) * w)} fill="currentColor" fillOpacity={(0.45 + 0.55 * p.z) * p.lit} />;
      })}
    </>
  );
}

export function EmblemSpin({ kind, k, className, speed = 0.45, offset = 0 }: { kind: "figure" | "moon"; k: string; className?: string; speed?: number; offset?: number }) {
  const [a, setA] = useState(0.6 + offset);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    // Unas 30 veces por segundo basta (en el panel giran muchas a la vez).
    const tick = (t: number) => {
      if (t - last >= 32) {
        const dt = t - last;
        setA((x) => x + (dt / 1000) * speed);
        last = t;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed]);

  const scene = emblemScene(kind, k);
  const tilt = 0.42 + Math.sin(a * 0.6) * 0.12;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" className={className} overflow="visible" aria-hidden>
      {scene.faces.map((f, i) => (
        <LitFace key={i} f={f} />
      ))}
      {scene.bodies.map((b, i) => (
        <BodyLines key={i} b={b} a={a} tilt={tilt} />
      ))}
    </svg>
  );
}
