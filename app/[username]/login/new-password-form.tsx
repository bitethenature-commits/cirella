"use client";
import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { Flash } from "@/components/ui/flash";
import { SubmitButton } from "@/components/ui/submit-button";
import { setPassword, type FormState } from "@/app/(auth)/actions";
import { Tr, useT } from "@/lib/i18n/client";

/**
 * «Pon tu contraseña nueva» con el diseño de su web (clases cp-*), tras abrir el enlace de «¿Has olvidado tu
 * contraseña?». `skip`: el texto de «Ahora no» (se escribe encima en el Canva).
 */
export function NewPasswordForm({ next, email, skip }: { next: string; email: string; skip: ReactNode }) {
  const t = useT();
  const [state, action] = useActionState<FormState, FormData>(setPassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <Flash error={state?.error} />
      <input type="hidden" name="next" value={next} />
      {/* Para que el gestor de contraseñas la guarde con el email correcto. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label className="mb-1.5 block text-xs font-medium" htmlFor="new-password"><Tr s={"Nueva contraseña"} /></label>
        <input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className="cp-input"
          style={{ fontSize: "1rem" }}
          placeholder={t("Mínimo 8 caracteres")}
        />
      </div>
      <SubmitButton className="cp-btn h-14 w-full text-base" pendingLabel={t("Guardando…")}><Tr s={"Guardar contraseña"} /></SubmitButton>
      <Link href={next} className="cp-muted block text-center text-sm underline-offset-4 hover:underline">{skip}</Link>
    </form>
  );
}
