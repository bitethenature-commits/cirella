import { ShieldCheck } from "lucide-react";
import { PERSONAL_WAIVER_TEXT } from "@/lib/legal";
import type { PendingWaiver } from "@/lib/personal-waiver";
import { Tr } from "@/lib/i18n/client";
import { acceptWaiver } from "./actions";

/**
 * «Antes de empezar»: algo que la dueña le dio a mano como pagado en otra web y que aún no ha confirmado. Hasta que
 * marca la casilla, su área enseña solo esto (app/area/layout.tsx); después, lo de siempre y una copia por email.
 * De uno en uno: si tiene varios, al confirmar sale el siguiente.
 */
export function WaiverGate({ pending, legalHref }: { pending: PendingWaiver; legalHref: string }) {
  return (
    <section className="card mx-auto max-w-xl space-y-4 p-6 sm:p-8" aria-labelledby="waiver-title">
      <ShieldCheck className="h-7 w-7 text-gold" aria-hidden />
      <h1 id="waiver-title" className="font-display text-2xl leading-tight"><Tr s={"Antes de empezar"} /></h1>
      <p className="text-sm text-muted">
        <Tr s={"Para abrir «{title}», confirma lo siguiente. Te enviaremos una copia por email."} vars={{ title: pending.productTitle }} />
      </p>
      <form action={acceptWaiver} className="space-y-4">
        <input type="hidden" name="orderId" value={pending.orderId} />
        <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed">
          <input type="checkbox" name="confirm" required className="mt-1 h-4 w-4 shrink-0 accent-ink" />
          <span>
            <Tr s={PERSONAL_WAIVER_TEXT[pending.kind]} />{" "}
            <a href={`${legalHref}#condiciones`} target="_blank" rel="noopener" className="underline underline-offset-2"><Tr s={"Condiciones"} /></a>
          </span>
        </label>
        <button type="submit" className="btn btn-primary"><Tr s={"Confirmar y entrar"} /></button>
      </form>
    </section>
  );
}
