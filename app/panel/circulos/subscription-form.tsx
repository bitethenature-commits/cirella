"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Flash } from "@/components/ui/flash";
import { Tr, useT } from "@/lib/i18n/client-panel";
import { saveCirclesMembership, type CirclesSubState } from "./actions";

export type CirclesSub = { title: string; summary: string; description: string; price: string; published: boolean };

/**
 * La suscripción de los círculos, arriba en Círculos de la Luna: título, textos, precio al mes y si sale en la web.
 * Se guarda aquí mismo (ya no tiene ficha aparte).
 */
export function SubscriptionForm({ sub }: { sub: CirclesSub }) {
  const t = useT();
  const [state, action, pending] = useActionState<CirclesSubState, FormData>(saveCirclesMembership, undefined);
  return (
    <form action={action} className="space-y-4" data-circles-sub>
      <Flash key={state?.at} ok={state?.ok} error={state?.error} />
      <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
        <div>
          <label className="field-label" htmlFor="sub-title"><Tr s={"Título"} /></label>
          <input id="sub-title" name="title" defaultValue={sub.title} className="input" required minLength={2} maxLength={100} />
        </div>
        <div>
          <label className="field-label" htmlFor="sub-price"><Tr s={"Precio al mes"} /></label>
          <div className="relative">
            <input id="sub-price" name="price" defaultValue={sub.price} inputMode="decimal" className="input pr-10" placeholder="33" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">€</span>
          </div>
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="sub-summary"><Tr s={"Descripción corta"} />{" "}<span className="font-normal text-muted"><Tr s={"(sale en su tarjeta)"} /></span></label>
        <textarea id="sub-summary" name="summary" defaultValue={sub.summary} className="input" rows={2} maxLength={240} />
      </div>
      <div>
        <label className="field-label" htmlFor="sub-description"><Tr s={"Texto de su página"} />{" "}<span className="font-normal text-muted"><Tr s={"(lo que se lee al abrirla: qué incluye, cómo funciona)"} /></span></label>
        <textarea id="sub-description" name="description" defaultValue={sub.description} className="input" rows={6} maxLength={5000} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[14rem] flex-1">
          <label className="field-label" htmlFor="sub-status"><Tr s={"¿Sale en tu web?"} /></label>
          <select id="sub-status" name="status" defaultValue={sub.published ? "PUBLISHED" : "DRAFT"} className="input">
            <option value="PUBLISHED">{t("Sí, publicada")}</option>
            <option value="DRAFT">{t("No, en borrador")}</option>
          </select>
        </div>
        <button className="btn btn-primary min-h-11 px-6" disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} <Tr s={pending ? "Guardando…" : "Guardar"} />
        </button>
      </div>
    </form>
  );
}
