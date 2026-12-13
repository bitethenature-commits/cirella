"use client";

import { Tr } from "@/lib/i18n/client";

/**
 * La casilla de la newsletter en las cartas, las solicitudes, lo gratis y el registro: en una cajita con su dorado para
 * que se vea, pero SIN marcar de entrada (en la UE una casilla ya marcada no vale como permiso: RGPD y TJUE Planet49).
 * Lo que dice va con el texto que se guarda como prueba (newsletterConsentText en lib/newsletter-rules.ts). Se confirma
 * después por email (doble opt-in). Sin `checked`, la casilla va suelta (formularios sin estado).
 */
export function NewsletterOptIn({ name, checked, onChange }: { name: string; checked?: boolean; onChange?: (on: boolean) => void }) {
  const control = checked === undefined ? {} : { checked, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange?.(e.target.checked) };
  return (
    <label
      className="flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3.5 transition hover:brightness-110"
      style={{ borderColor: "color-mix(in oklab, var(--c-gold) 40%, transparent)", background: "color-mix(in oklab, var(--c-gold) 7%, transparent)" }}
    >
      <input type="checkbox" name="newsletter" {...control} className="mt-0.5 h-[1.15rem] w-[1.15rem] shrink-0 accent-[var(--c-accent)]" />
      <span className="space-y-0.5">
        <span className="block text-[0.88rem] font-medium leading-snug" style={{ color: "var(--c-text)" }}>
          <span aria-hidden style={{ color: "var(--c-gold)" }}>✦ </span>
          <Tr s={"Sí, quiero recibir por email las novedades de"} />{" "}<Tr s={name} />
        </span>
        <span className="block text-xs leading-relaxed" style={{ color: "var(--c-muted)" }}>
          <Tr s={"Novedades, lecturas y ofertas. Te das de baja cuando quieras con el enlace de cada email."} />
        </span>
      </span>
    </label>
  );
}
