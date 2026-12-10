"use client";
import { Check, X } from "lucide-react";
import { useRef, useState } from "react";
import { blockMember, renewMember } from "./actions";
import { Tr, useT } from "@/lib/i18n/client-panel";

/**
 * El tick verde (ha pagado: renovar) y la X (no ha pagado: bloquear) de Miembros. Al tocarlos sale una ventana para
 * confirmar con la casilla «Enviarle un email»: marcada en el tick, sin marcar en la X. Así, si te equivocas y lo
 * deshaces, no le llega un email cada vez.
 */
export function MemberAction({ kind, accessId, nivel, back, name }: { kind: "renew" | "block"; accessId: string; nivel: string; back: string; name: string }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const renew = kind === "renew";
  const [email, setEmail] = useState(renew);
  return (
    <form ref={form} action={renew ? renewMember : blockMember}>
      <input type="hidden" name="accessId" value={accessId} />
      <input type="hidden" name="nivel" value={nivel} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="email" value={email ? "1" : ""} />
      <button
        type="button"
        onClick={() => {
          setEmail(renew);
          dialog.current?.showModal();
        }}
        className={`grid h-10 w-10 place-items-center rounded-full text-white transition hover:brightness-110 ${renew ? "bg-[#2f8a55]" : "bg-[#c0473a]"}`}
        title={renew ? "Ha pagado: renovar" : "No ha pagado: bloquear"}
        aria-label={renew ? `${name} ha pagado: renovar` : `${name} no ha pagado: bloquear`}
      >
        {renew ? <Check className="h-5 w-5" strokeWidth={3} /> : <X className="h-5 w-5" strokeWidth={3} />}
      </button>
      <dialog
        ref={dialog}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-line bg-cream p-0 text-ink shadow-lift backdrop:bg-black/50"
        aria-label={renew ? "Renovar" : "Bloquear"}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="p-5 sm:p-6">
          <p className="text-[0.95rem] leading-relaxed">
            {renew ? t("¿{name} ha pagado? Se renueva otro periodo y vuelve a entrar.", { name }) : t("¿Bloquear la membresía de {name}? Dejará de entrar ahora mismo.", { name })}
          </p>
          <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-2.5 text-sm">
            <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <Tr s={"Enviarle un email"} />
              <span className="block text-xs text-muted">
                <Tr s={renew ? "«Tu membresía está renovada», con la fecha hasta la que tiene acceso." : "«Tu acceso ha terminado», el de Automatizaciones."} />
              </span>
            </span>
          </label>
          <p className="mt-3 text-xs text-muted"><Tr s={"Si te equivocas, en su fila sale «Deshacer»: vuelve como estaba y no le llega nada."} /></p>
          <div className="mt-5 flex justify-end gap-2.5">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => dialog.current?.close()}><Tr s={"Cancelar"} /></button>
            <button
              type="button"
              className={`btn btn-sm ${renew ? "btn-primary" : "btn-danger"}`}
              onClick={() => {
                dialog.current?.close();
                form.current?.requestSubmit();
              }}
            >
              <Tr s={renew ? "Renovar" : "Bloquear"} />
            </button>
          </div>
        </div>
      </dialog>
    </form>
  );
}
