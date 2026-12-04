import type { TierMoon } from "@/lib/tier-card";

/**
 * Las lunas que puede llevar una membresía como icono (lib/tier-card.ts → TIER_MOONS): las cuatro fases, la triple
 * luna, la luna con estrellas y la luna llena con la flor de la vida dentro. Las hace girar
 * TierEmblemIcon (tier-portal.tsx); aquí solo brillan y sus estrellas parpadean (globals.css → .tp-emblem-star). Toman el color de donde se ponen (`currentColor`).
 * Sin hooks: vale en el servidor y en el panel. Lienzo de 24 × 24; la parte iluminada, del lado derecho en la creciente.
 */

/** La parte iluminada de una luna de radio `r` en (`cx`, 12): `right` = creciente (luz a la derecha). */
function crescent(cx: number, r: number, inner: number, right: boolean) {
  const top = 12 - r;
  const bottom = 12 + r;
  return right
    ? `M${cx} ${top}A${r} ${r} 0 0 1 ${cx} ${bottom}A${inner} ${r} 0 0 0 ${cx} ${top}Z`
    : `M${cx} ${top}A${r} ${r} 0 0 0 ${cx} ${bottom}A${inner} ${r} 0 0 1 ${cx} ${top}Z`;
}

/** Una estrella de cuatro puntas en (x, y). */
function star(x: number, y: number, s: number) {
  return `M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`;
}

const LIT = { fill: "currentColor", fillOpacity: 0.32, stroke: "currentColor", strokeWidth: 0.8, strokeLinejoin: "round" as const };
/** El resto de la luna, la parte que no está iluminada: solo su borde, muy suave. */
const SHADE = { fill: "none", stroke: "currentColor", strokeOpacity: 0.3, strokeWidth: 0.6 };

function Craters() {
  return (
    <g fill="none" stroke="currentColor" strokeOpacity={0.45} strokeWidth={0.5}>
      <circle cx={9.4} cy={9.6} r={1.7} />
      <circle cx={14.6} cy={14.2} r={2.2} />
      <circle cx={14.2} cy={8.4} r={0.9} />
      <circle cx={8.8} cy={15} r={0.8} />
    </g>
  );
}

export function TierMoonIcon({ moon, className }: { moon: TierMoon; className?: string }) {
  let body;
  switch (moon) {
    case "new":
      body = (
        <>
          <circle cx={12} cy={12} r={9} fill="currentColor" fillOpacity={0.08} stroke="currentColor" strokeWidth={0.8} />
          <circle cx={12} cy={12} r={7} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={0.5} strokeDasharray="0.6 1.4" />
        </>
      );
      break;
    case "full":
      body = (
        <>
          <circle cx={12} cy={12} r={9} {...LIT} />
          <Craters />
        </>
      );
      break;
    case "waxing":
    case "waning":
      body = (
        <>
          <circle cx={12} cy={12} r={9} {...SHADE} />
          <path d={crescent(12, 9, 4.6, moon === "waxing")} {...LIT} />
        </>
      );
      break;
    case "triple":
      // Creciente, llena y menguante: las dos lunas de los lados, de espaldas a la del centro.
      body = (
        <>
          <path d={crescent(3.4, 4.2, 2.2, true)} {...LIT} />
          <circle cx={12} cy={12} r={3.6} {...LIT} />
          <path d={crescent(20.6, 4.2, 2.2, false)} {...LIT} />
        </>
      );
      break;
    case "stars":
      body = (
        <>
          <path d={crescent(10, 8.4, 3.6, false)} {...LIT} />
          <path className="tp-emblem-star" d={star(17.4, 6.4, 2.1)} fill="currentColor" />
          <path className="tp-emblem-star" style={{ animationDelay: "-1.4s" }} d={star(19.6, 13.4, 1.3)} fill="currentColor" />
          <path className="tp-emblem-star" style={{ animationDelay: "-2.6s" }} d={star(15.6, 18.6, 1.6)} fill="currentColor" />
        </>
      );
      break;
    case "flower": {
      // La luna llena con la flor (siete círculos, como la semilla de la vida) dentro.
      const r = 2.9;
      const petals = Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return { x: Math.round((12 + r * Math.sin(a)) * 100) / 100, y: Math.round((12 - r * Math.cos(a)) * 100) / 100 };
      });
      body = (
        <>
          <circle cx={12} cy={12} r={9.4} {...LIT} fillOpacity={0.18} />
          <g fill="none" stroke="currentColor" strokeWidth={0.5}>
            <circle cx={12} cy={12} r={r} />
            {petals.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={r} />
            ))}
            <circle cx={12} cy={12} r={r * 2} strokeOpacity={0.7} />
          </g>
        </>
      );
      break;
    }
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={`plat-glow overflow-visible ${className ?? ""}`} aria-hidden>
      {body}
    </svg>
  );
}
