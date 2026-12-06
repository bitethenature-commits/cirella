import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Flash } from "@/components/ui/flash";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { getSiteBrand } from "@/lib/site-brand";
import { PasswordForm } from "./password-form";
import { Tr } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Crea tu contraseña · {name}", { name: (await getSiteBrand()).name }), robots: { index: false } };
}

export default async function CreatePasswordPage({ searchParams }: { searchParams: Promise<{ next?: string; motivo?: string }> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user?.sessionVerified) redirect("/login?motivo=confirmar");
  const next = safeNext(sp.next, "");
  // Desde «¿Has olvidado tu contraseña?» (o si ya tiene una): poner una nueva.
  const renew = sp.motivo === "olvido" || !!user.passwordHash;
  return (
    <>
      <h1 className="display text-[2.6rem]"><Tr s={renew ? "Pon tu contraseña nueva" : "Crea tu contraseña"} /></h1>
      <p className="mt-2 text-sm text-muted"><Tr s={renew ? "La anterior dejará de valer y cerraremos las demás sesiones abiertas. También puedes seguir entrando con un enlace por email." : "Así podrás entrar con tu email y contraseña. También puedes seguir entrando con un enlace por email."} /></p>
      <div className="mt-8">
        {sp.motivo === "seguridad" && (
          <Flash error="Por seguridad hemos borrado la contraseña anterior de esta cuenta: se creó antes de confirmar el email. Crea una nueva." />
        )}
        <PasswordForm next={next} email={user.email} />
      </div>
    </>
  );
}
