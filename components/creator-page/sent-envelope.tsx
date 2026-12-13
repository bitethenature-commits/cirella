import { useId } from "react";

/**
 * El sobre de «Mensaje enviado» (la solicitud de un producto y la carta de contacto): la carta entra en el sobre,
 * la solapa se cierra y aparece el sello de lacre con la estrella. Con los colores de su web (dorado y fondo); sin
 * animación si la persona la tiene quitada (globals.css, .cp-env).
 */
export function SentEnvelope({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  const g = (n: string) => `${n}-${id}`;
  return (
    <div className={`cp-env ${className}`} aria-hidden>
      <svg viewBox="0 0 220 168" className="block h-auto w-full overflow-visible">
        <defs>
          <clipPath id={g("body")}>
            <rect x="20" y="40" width="180" height="112" rx="11" />
          </clipPath>
          <linearGradient id={g("back")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="cp-env-s-back1" />
            <stop offset="1" className="cp-env-s-back2" />
          </linearGradient>
          <linearGradient id={g("side")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" className="cp-env-s-side1" />
            <stop offset="1" className="cp-env-s-side2" />
          </linearGradient>
          <linearGradient id={g("sideR")} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" className="cp-env-s-side1" />
            <stop offset="1" className="cp-env-s-side2" />
          </linearGradient>
          <linearGradient id={g("bottom")} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" className="cp-env-s-bottom1" />
            <stop offset="1" className="cp-env-s-bottom2" />
          </linearGradient>
          <linearGradient id={g("flap")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="cp-env-s-flap1" />
            <stop offset="1" className="cp-env-s-flap2" />
          </linearGradient>
          <linearGradient id={g("paper")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="cp-env-s-paper1" />
            <stop offset="1" className="cp-env-s-paper2" />
          </linearGradient>
          <radialGradient id={g("wax")} cx="0.38" cy="0.32" r="0.75">
            <stop offset="0" className="cp-env-s-wax1" />
            <stop offset="0.6" className="cp-env-s-wax2" />
            <stop offset="1" className="cp-env-s-wax3" />
          </radialGradient>
          <radialGradient id={g("shadow")} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#000" stopOpacity="0.35" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Sombra en el suelo */}
        <ellipse cx="110" cy="158" rx="92" ry="8" fill={`url(#${g("shadow")})`} />

        {/* La espalda del sobre (por dentro) */}
        <rect x="20" y="40" width="180" height="112" rx="11" fill={`url(#${g("back")})`} className="cp-env-edge" />

        {/* La solapa abierta, detrás de la carta mientras entra (después la cambia la que se cierra) */}
        <path d="M20 29 Q20 40 31 40 L189 40 Q200 40 200 29 L119 -30 Q110 -36 101 -30 Z" fill={`url(#${g("flap")})`} className="cp-env-fold cp-env-flap-open" />

        {/* La carta: entra desde arriba */}
        <g className="cp-env-letter">
          <rect x="36" y="50" width="148" height="92" rx="5" fill={`url(#${g("paper")})`} className="cp-env-paper-edge" />
          <path d="M110 60 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" className="cp-env-ink-gold" />
          <rect x="58" y="82" width="104" height="2.4" rx="1.2" className="cp-env-ink" />
          <rect x="58" y="92" width="88" height="2.4" rx="1.2" className="cp-env-ink" />
          <rect x="58" y="102" width="96" height="2.4" rx="1.2" className="cp-env-ink" />
        </g>

        {/* Las solapas de delante (izquierda, derecha y abajo) */}
        <g clipPath={`url(#${g("body")})`}>
          <path d="M20 40 L106 103 Q110 106 106 109 L20 160 Z" fill={`url(#${g("side")})`} className="cp-env-fold" />
          <path d="M200 40 L114 103 Q110 106 114 109 L200 160 Z" fill={`url(#${g("sideR")})`} className="cp-env-fold" />
          <path d="M14 160 L104 96 Q110 92 116 96 L206 160 Z" fill={`url(#${g("bottom")})`} className="cp-env-fold" />
        </g>
        <rect x="20" y="40" width="180" height="112" rx="11" fill="none" className="cp-env-edge" />

        {/* La solapa de arriba: se cierra sobre la carta */}
        <g className="cp-env-flap">
          <path d="M20 51 Q20 40 31 40 L189 40 Q200 40 200 51 L119 110 Q110 116 101 110 Z" fill={`url(#${g("flap")})`} className="cp-env-fold" />
          <path d="M36 46 L110 100 L184 46" fill="none" className="cp-env-flap-line" />
        </g>

        {/* El sello de lacre con la estrella */}
        <g className="cp-env-seal">
          <path
            d="M110 88 q3.2 -1.6 5 1.2 q3.6 -.4 4.4 2.9 q3.3 1.3 2.6 4.6 q2.4 2.6 .4 5.4 q.9 3.3 -2.1 4.9 q-.6 3.4 -4 3.8 q-2 2.8 -5.3 1.7 q-3.2 1.6 -5 -1.2 q-3.6 .4 -4.4 -2.9 q-3.3 -1.3 -2.6 -4.6 q-2.4 -2.6 -.4 -5.4 q-.9 -3.3 2.1 -4.9 q.6 -3.4 4 -3.8 q2 -2.8 5.3 -1.7 z"
            fill={`url(#${g("wax")})`}
            className="cp-env-wax-edge"
          />
          <circle cx="110" cy="100.4" r="8.6" fill="none" className="cp-env-wax-ring" />
          <path d="M110 94.2 l1.7 4.5 4.5 1.7 -4.5 1.7 -1.7 4.5 -1.7 -4.5 -4.5 -1.7 4.5 -1.7 z" className="cp-env-wax-star" />
        </g>
      </svg>
    </div>
  );
}
