import type { GeometryFigure } from "./page-blocks";

/** Las figuras que solo salen como icono de una membresía (además de las cinco de siempre). */
export const EXTRA_FIGURES = ["seed", "sriyantra", "hexagram", "spiral"] as const;
export type ExtraFigure = (typeof EXTRA_FIGURES)[number];
export const EXTRA_FIGURE_LABEL: Record<ExtraFigure, string> = { seed: "Semilla de la vida", sriyantra: "Sri Yantra", hexagram: "Estrella de seis puntas", spiral: "Espiral dorada" };
export type SacredFigure = GeometryFigure | ExtraFigure;

/**
 * Las figuras de geometría sagrada (flor de la vida, cubo de Metatrón, vesica piscis, toro y eneagrama) en un
 * lienzo de 200 × 200: sus trazos. Las dibuja components/models/sacred-geometry.tsx (el bloque «Geometría
 * sagrada», que se traza al aparecer) y, como imagen de fondo, las tarjetas y los paneles dorados (figureUrl).
 * Puro: sirve en el servidor y en el navegador.
 */

const r2 = (n: number) => Math.round(n * 100) / 100;
const polar = (cx: number, cy: number, r: number, deg: number) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: r2(cx + r * Math.cos(rad)), y: r2(cy + r * Math.sin(rad)) };
};
const circlePath = (cx: number, cy: number, r: number) => `M ${r2(cx - r)} ${r2(cy)} a ${r2(r)} ${r2(r)} 0 1 0 ${r2(r * 2)} 0 a ${r2(r)} ${r2(r)} 0 1 0 ${r2(-r * 2)} 0`;

export function figurePaths(figure: SacredFigure): string[] {
  const cx = 100;
  const cy = 100;
  switch (figure) {
    /** Flor de la vida: un centro y dos anillos de seis. */
    case "flower": {
      const r = 26;
      const out = [circlePath(cx, cy, r)];
      for (let i = 0; i < 6; i++) {
        const p = polar(cx, cy, r, i * 60);
        out.push(circlePath(p.x, p.y, r));
      }
      for (let i = 0; i < 6; i++) {
        const p = polar(cx, cy, r * 2, i * 60);
        out.push(circlePath(p.x, p.y, r));
        const q = polar(cx, cy, r * Math.sqrt(3), i * 60 + 30);
        out.push(circlePath(q.x, q.y, r));
      }
      out.push(circlePath(cx, cy, r * 3));
      return out;
    }
    /** Cubo de Metatrón: trece centros, todos unidos entre sí. */
    case "metatron": {
      const r = 22;
      const pts = [{ x: cx, y: cy }];
      for (let i = 0; i < 6; i++) pts.push(polar(cx, cy, r * 1.6, i * 60));
      for (let i = 0; i < 6; i++) pts.push(polar(cx, cy, r * 3.2, i * 60));
      const out: string[] = pts.map((p) => circlePath(p.x, p.y, 6));
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) out.push(`M ${pts[i].x} ${pts[i].y} L ${pts[j].x} ${pts[j].y}`);
      return out;
    }
    /** Vesica piscis: la figura más antigua de dos que se vuelven una. */
    case "vesica": {
      const r = 42;
      return [circlePath(cx - r / 2, cy, r), circlePath(cx + r / 2, cy, r), circlePath(cx, cy, r * 1.6)];
    }
    /** Toro: elipses anidadas, un campo visto en sección. */
    case "torus": {
      const out: string[] = [];
      for (let i = 1; i <= 9; i++) {
        const rx = 12 + i * 8;
        const ry = 4 + i * 7.5;
        out.push(`M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`);
      }
      out.push(circlePath(cx, cy, 84));
      return out;
    }
    /** Eneagrama: nueve puntos (el 9 arriba), el recorrido 1-4-2-8-5-7 y el triángulo 3-6-9. */
    case "enneagram": {
      const r = 74;
      const pts = Array.from({ length: 9 }, (_, i) => polar(cx, cy, r, i * 40));
      const seq = (arr: number[]) => arr.map((p, i) => `${i === 0 ? "M" : "L"} ${pts[p].x} ${pts[p].y}`).join(" ") + " Z";
      return [circlePath(cx, cy, r), seq([1, 4, 2, 8, 5, 7]), seq([0, 3, 6])];
    }
    /** Semilla de la vida: siete círculos (uno en el centro y seis alrededor) dentro de uno grande. */
    case "seed": {
      const r = 34;
      const out = [circlePath(cx, cy, r)];
      for (let i = 0; i < 6; i++) {
        const p = polar(cx, cy, r, i * 60);
        out.push(circlePath(p.x, p.y, r));
      }
      out.push(circlePath(cx, cy, r * 2));
      return out;
    }
    /** Sri Yantra (dibujado más sencillo): cuatro triángulos hacia arriba y cinco hacia abajo, el punto del centro y su círculo. */
    case "sriyantra": {
      const tri = (top: number, bottom: number, up: boolean) => {
        const w = r2((bottom - top) * 0.58);
        return up ? `M ${cx} ${top} L ${cx + w} ${bottom} L ${cx - w} ${bottom} Z` : `M ${cx - w} ${top} L ${cx + w} ${top} L ${cx} ${bottom} Z`;
      };
      const ups: [number, number][] = [[30, 148], [50, 134], [68, 120], [84, 110]];
      const downs: [number, number][] = [[52, 170], [64, 152], [76, 136], [88, 122], [96, 112]];
      return [circlePath(cx, cy, 90), ...ups.map(([t, b]) => tri(t, b, true)), ...downs.map(([t, b]) => tri(t, b, false)), circlePath(cx, 104, 2.5)];
    }
    /** Estrella de seis puntas: dos triángulos cruzados dentro de un círculo, y otro círculo en su centro. */
    case "hexagram": {
      const r = 84;
      const tri = (start: number) => [0, 120, 240].map((d, i) => { const p = polar(cx, cy, r, start + d); return `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`; }).join(" ") + " Z";
      return [circlePath(cx, cy, r), tri(0), tri(60), circlePath(cx, cy, 42)];
    }
    /** Espiral dorada: crece la proporción áurea en cada cuarto de vuelta, dentro de su círculo. */
    case "spiral": {
      const phi = (1 + Math.sqrt(5)) / 2;
      const turns = 5 * Math.PI;
      const pts: string[] = [];
      for (let i = 0; i <= 160; i++) {
        const t = (i / 160) * turns;
        const r = 80 * Math.pow(phi, -(turns - t) / (Math.PI / 2));
        pts.push(`${i === 0 ? "M" : "L"} ${r2(cx + r * Math.cos(t))} ${r2(cy + r * Math.sin(t))}`);
      }
      return [pts.join(" "), circlePath(cx, cy, 88)];
    }
  }
}

/** La figura como imagen de fondo (url(...) para CSS), en trazo fino de ese color y con esa intensidad (0–100). */
export function figureUrl(figure: GeometryFigure, color: string, strength: number): string {
  const o = Math.max(0, Math.min(100, strength)) / 100;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 208 208"><g fill="none" stroke="${color}" stroke-opacity="${r2(o)}" stroke-width="0.7" stroke-linecap="round"><path d="${figurePaths(figure).join(" ")}"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Dónde va la figura de fondo: grande en una de las cuatro esquinas (saliéndose un poco) o entera en el centro.
 * «corner» es la de abajo a la derecha (la de siempre, así lo guardado sigue igual).
 */
export const FIGURE_POS_KEYS = ["cornerTL", "cornerTR", "cornerBL", "corner", "center"] as const;
export type FigurePos = (typeof FIGURE_POS_KEYS)[number];
export const FIGURE_POS: Record<FigurePos, string> = {
  cornerTL: "Arriba a la izquierda",
  cornerTR: "Arriba a la derecha",
  cornerBL: "Abajo a la izquierda",
  corner: "Abajo a la derecha",
  center: "En el centro",
};
const FIGURE_AT: Record<Exclude<FigurePos, "center">, string> = {
  cornerTL: "left -4.5rem top -4.5rem",
  cornerTR: "right -4.5rem top -4.5rem",
  cornerBL: "left -4.5rem bottom -4.5rem",
  corner: "right -4.5rem bottom -4.5rem",
};
export function figurePlacement(pos: FigurePos): { position: string; size: string } {
  return pos === "center" ? { position: "50% 50%", size: "contain" } : { position: FIGURE_AT[pos] ?? FIGURE_AT.corner, size: "19rem 19rem" };
}
