"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useState } from "react";
import { SentEnvelope } from "./sent-envelope";
import { sendCancellation, sendWithdrawal, type LegalRequestState } from "./legal-request-actions";
import { Tr, useT } from "@/lib/i18n/client";
import { BotCheck } from "@/components/bot-check";

const label = "cp-faint text-[0.7rem] uppercase tracking-[0.18em]";

/**
 * El formulario de «Desistir del contrato» o de «Cancelar membresía» (legal-request-actions.ts): sus datos, qué
 * contrato y el botón de confirmar. Al enviarlo, el acuse aquí mismo (y por email) con la fecha y la hora.
 */
export function LegalRequestForm({ kind, username, legalHref }: { kind: "withdrawal" | "cancel"; username: string; legalHref: string }) {
  const t = useT();
  const withdrawal = kind === "withdrawal";
  const [state, action, pending] = useActionState<LegalRequestState, FormData>(withdrawal ? sendWithdrawal : sendCancellation, undefined);
  const [cancelKind, setCancelKind] = useState<"ordinaria" | "extraordinaria">("ordinaria");

  if (state?.sent)
    return (
      <div className="cp-letter mx-auto mt-8 max-w-lg px-6 py-10 text-center" role="status" data-legal-sent>
        <SentEnvelope className="!w-[9.5rem]" />
        <p className="cp-display mt-7 text-[1.8rem] leading-tight">{withdrawal ? t("Hemos recibido tu desistimiento") : t("Hemos recibido tu cancelación")}</p>
        {state.sent.at && (
          <p className="cp-muted mx-auto mt-3 max-w-sm leading-relaxed">
            <Tr s={"Enviado el"} />{" "}<strong style={{ color: "var(--c-text)" }}>{state.sent.at}</strong>.
          </p>
        )}
        <p className="cp-muted mx-auto mt-3 max-w-sm leading-relaxed">
          <Tr s={"Te hemos enviado una copia con la fecha y la hora a"} />{" "}<strong style={{ color: "var(--c-text)" }}>{state.sent.email}</strong>.
        </p>
        <p className="cp-faint mt-5 text-xs"><Tr s={"Si no te llega en unos minutos, mira en la carpeta de spam."} /></p>
      </div>
    );

  return (
    <form action={action} className="mx-auto mt-8 max-w-lg space-y-4 text-left">
      <input type="hidden" name="username" value={username} />
      {/* Solo para robots: escondido para las personas. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-px w-px opacity-0" />
      <section className="cp-letter space-y-6 px-5 py-7 sm:px-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={label}><Tr s={"Tu nombre"} /></span>
            <input name="name" required minLength={2} maxLength={80} autoComplete="name" className="cp-letter-field" />
          </label>
          <label className="block">
            <span className={label}><Tr s={"Tu email"} /></span>
            <input name="email" type="email" required autoComplete="email" className="cp-letter-field" />
          </label>
        </div>
        {withdrawal ? (
          <>
            <label className="block">
              <span className={label}><Tr s={"De qué contrato desistes"} /></span>
              <input name="contract" required minLength={3} maxLength={300} className="cp-letter-field" placeholder={t("Por ejemplo: curso «Gene Keys», lectura de Human Design…")} />
            </label>
            <label className="block">
              <span className={label}><Tr s={"Cuándo lo pediste o pagaste (opcional)"} /></span>
              <input name="orderedAt" maxLength={60} className="cp-letter-field" placeholder={t("Por ejemplo: 3 de diciembre de 2026")} />
            </label>
            <label className="block">
              <span className={label}><Tr s={"Algo más (opcional)"} /></span>
              <textarea name="message" rows={3} maxLength={2000} className="cp-letter-text mt-2" />
            </label>
          </>
        ) : (
          <>
            <fieldset>
              <legend className={label}><Tr s={"Tipo de cancelación"} /></legend>
              <div className="mt-3 space-y-2">
                {(
                  [
                    ["ordinaria", "Normal: al final del periodo ya pagado"],
                    ["extraordinaria", "Inmediata, por un motivo importante"],
                  ] as const
                ).map(([value, text]) => (
                  <label key={value} className="flex cursor-pointer items-start gap-2.5 text-sm">
                    <input type="radio" name="kind" value={value} checked={cancelKind === value} onChange={() => setCancelKind(value)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--c-accent)]" />
                    <Tr s={text} />
                  </label>
                ))}
              </div>
            </fieldset>
            {cancelKind === "extraordinaria" && (
              <label className="block">
                <span className={label}><Tr s={"Motivo"} /></span>
                <textarea name="reason" required rows={3} maxLength={2000} className="cp-letter-text mt-2" />
              </label>
            )}
            <label className="block">
              <span className={label}><Tr s={"Qué membresía (opcional)"} /></span>
              <input name="contract" maxLength={300} className="cp-letter-field" placeholder={t("Si tienes más de una")} />
            </label>
          </>
        )}
      </section>
      <p className="cp-muted px-1 text-xs leading-relaxed">
        {withdrawal ? <Tr s={"Al confirmar, nos llega tu desistimiento con la fecha y la hora, y te enviamos una copia por email."} /> : <Tr s={"Al confirmar, tu membresía se cancela al final del periodo ya pagado (o te respondemos si es inmediata) y te enviamos una copia por email con la fecha y la hora."} />}{" "}
        <a href={legalHref} className="underline underline-offset-2" style={{ color: "var(--c-text)" }}><Tr s={"Condiciones"} /></a>
      </p>
      {state?.error && (
        <p role="alert" className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: "#e8b4ab", background: "color-mix(in oklab, #e05a47 12%, transparent)" }}>
          <Tr s={state.error} />
        </p>
      )}
      <BotCheck />
      <button type="submit" disabled={pending} className="cp-btn h-14 w-full text-base disabled:opacity-60">
        {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
        {withdrawal ? <Tr s={"Confirmar el desistimiento"} /> : <Tr s={"Cancelar ahora"} />}
      </button>
    </form>
  );
}
