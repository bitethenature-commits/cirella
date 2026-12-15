"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Loader2, Mail, Send } from "lucide-react";
import { Tr, useT } from "@/lib/i18n/client";
import { sendAreaMessage, type AreaMessageState } from "./message-actions";

/**
 * «Escribir a…» del área: abre aquí mismo un cuadro para el mensaje (sin programa de correo). Le llega a la dueña
 * por email y le responde al email de la cuenta. `page`: desde dónde escribe (Soporte, el pedido, la sesión).
 */
export function AreaMessage({ creatorId, name, page, className = "btn btn-outline btn-sm" }: { creatorId: string; name: string; page: string; className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<AreaMessageState, FormData>(sendAreaMessage, undefined);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) area.current?.focus();
  }, [open]);

  if (state?.sent)
    return (
      <p role="status" className="flex w-full items-center gap-2 rounded-xl bg-sand px-4 py-3 text-sm">
        <Check className="h-4 w-4 shrink-0 text-gold" />
        <span><Tr s={"Mensaje enviado. Te responderá a tu email."} /></span>
      </p>
    );

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className={className}>
        <Mail className="h-4 w-4" />{" "}<Tr s={"Escribir a"} />{" "}{name}
      </button>
    );

  return (
    <form action={action} className="w-full space-y-3">
      <input type="hidden" name="creatorId" value={creatorId} />
      <input type="hidden" name="page" value={page} />
      <label className="block text-sm font-medium">
        <span><Tr s={"Tu mensaje para"} />{" "}{name}</span>
        <textarea ref={area} name="message" required minLength={5} maxLength={3000} rows={5} className="input mt-1.5 w-full" placeholder={t("Cuéntale tu duda…")} />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-rose">
          <Tr s={state.error} />
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className="btn btn-primary btn-sm">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{" "}<Tr s={pending ? "Enviando…" : "Enviar"} />
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} className="btn btn-ghost btn-sm">
          <Tr s={"Cancelar"} />
        </button>
      </div>
    </form>
  );
}
