"use client";
import { useActionState } from "react";
import { Flash } from "@/components/ui/flash";
import { SubmitButton } from "@/components/ui/submit-button";
import { signIn, type FormState } from "@/app/(auth)/actions";
import { Tr, useT } from "@/lib/i18n/client";

/**
 * «Entrar con contraseña» con el diseño de su web (clases cp-*): email y contraseña. Con la verificación en dos
 * pasos, signIn lleva después a pedir el código; sin el email confirmado, a pedir un enlace.
 */
export function PasswordLoginForm({ next }: { next: string }) {
  const t = useT();
  const [state, action] = useActionState<FormState, FormData>(signIn, undefined);
  return (
    <form action={action} className="space-y-4">
      <Flash error={state?.error} />
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="mb-1.5 block text-xs font-medium" htmlFor="pw-email"><Tr s={"Tu email"} /></label>
        <input
          id="pw-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          required
          className="cp-input"
          style={{ fontSize: "1rem" }}
          placeholder={t("tu@email.com")}
          defaultValue={state?.email}
        />
      </div>
      <div>
        <label className="mb-1.5 block text-xs font-medium" htmlFor="pw-password"><Tr s={"Contraseña"} /></label>
        <input id="pw-password" name="password" type="password" autoComplete="current-password" required className="cp-input" style={{ fontSize: "1rem" }} />
      </div>
      <SubmitButton className="cp-btn h-14 w-full text-base" pendingLabel={t("Entrando…")}><Tr s={"Entrar"} /></SubmitButton>
    </form>
  );
}
