"use client";

import { ExternalLink, Moon } from "lucide-react";
import { useState } from "react";
import { SubmitButton } from "@/components/ui/submit-button";
import { COMING_SOON_MAX } from "@/lib/coming-soon";
import { Tr, useT } from "@/lib/i18n/client-panel";
import { saveComingSoon } from "./actions";

/**
 * Ajustes › Web en pausa: el interruptor de «Próximamente» (lib/coming-soon.ts) y su frase. Encendido, quien visita la
 * web ve el cartel; ella, con su sesión abierta, sigue viendo la web y su panel. «Ver el cartel» lo abre en otra pestaña.
 */
export function ComingSoonCard({ initial }: { initial: { on: boolean; text: string } }) {
  const t = useT();
  const [on, setOn] = useState(initial.on);
  const [text, setText] = useState(initial.text);
  return (
    <form id="pausa" action={saveComingSoon} className="card scroll-mt-20 space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><Moon className="h-4 w-4" />{" "}<Tr s={"Web en pausa"} /></h2>
        <p className="mt-1 text-sm text-muted"><Tr s={"Mientras la terminas, quien entre en tu web ve un cartel «Próximamente» con tu nombre y tu frase. Tú, con tu sesión abierta, sigues viendo tu web y tu panel como siempre."} /></p>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-paper px-4 py-3">
        <input type="checkbox" name="on" checked={on} onChange={(e) => setOn(e.target.checked)} className="h-5 w-5 accent-[#E8CF9C]" />
        <span className="text-sm font-semibold"><Tr s={"Mostrar «Próximamente» a los visitantes"} /></span>
      </label>
      <div>
        <label htmlFor="pausa-texto" className="field-label flex items-baseline justify-between gap-2">
          <Tr s={"Tu frase en el cartel"} />
          <span className="text-xs font-normal text-muted">{text.length}/{COMING_SOON_MAX}</span>
        </label>
        <textarea id="pausa-texto" name="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={COMING_SOON_MAX} rows={3} className="input min-h-[5.5rem] py-2.5" placeholder={t("Estoy preparando algo bonito para ti. Muy pronto, aquí.")} />
        <p className="field-hint"><Tr s={"Vacía: solo sale tu nombre y «Próximamente». El aviso legal sigue abierto para todos."} /></p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingLabel={t("Guardando…")}><Tr s={"Guardar"} /></SubmitButton>
        <a href="/proximamente" target="_blank" rel="noopener" className="btn btn-outline btn-sm"><Tr s={"Ver el cartel"} />{" "}<ExternalLink className="h-3.5 w-3.5" /></a>
      </div>
    </form>
  );
}
