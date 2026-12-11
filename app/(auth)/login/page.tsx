import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, safeNext } from "@/lib/auth";
import { isBuyerPath, sessionSatisfies } from "@/lib/auth-utils";
import { buyerLoginPath, type LoginMotivo } from "@/lib/buyer-access";
import { isDemoMode } from "@/lib/env";
import { homeFor } from "@/lib/home";
import { getSiteBrand } from "@/lib/site-brand";
import { ownerUsername } from "@/lib/site-mode";
import { DemoAccounts } from "@/components/auth/demo-accounts";
import { LoginForms } from "./login-forms";
import { Tr } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Entrar · {name}", { name: (await getSiteBrand()).name }) };
}

const ERRORS: Record<string, string> = {
  enlace: "El enlace ha caducado o ya se usó. Pide uno nuevo.",
  caducado: "Este enlace personal ha caducado. Pide uno nuevo y te llegará al momento.",
  bloqueada: "Tu cuenta está bloqueada. Escríbenos si crees que es un error.",
  codigo: "Ha pasado demasiado tiempo o ha habido demasiados intentos. Vuelve a entrar.",
  cerrado: "En esta web no se pueden crear páginas nuevas. Si ya tienes acceso a algún contenido, entra con tu email.",
};

const MOTIVOS: Record<string, string> = {
  completa: "Para ver todas tus compras, confirma que eres tú con un enlace a tu email.",
  confirmar: "Confirma tu email para continuar: te enviaremos un enlace.",
};

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; motivo?: string; modo?: string }> }) {
  const t = await getT();
  const sp = await searchParams;
  const next = safeNext(sp.next, "");
  // Modo clienta: el destino es el área de cliente. Si la ruta dice de qué creadora es, su login con marca.
  const buyer = !!next && isBuyerPath(next);
  const motivo = sp.motivo && Object.hasOwn(MOTIVOS, sp.motivo) ? (sp.motivo as LoginMotivo) : undefined;
  if (buyer && sp.modo !== "contrasena") {
    const branded = await buyerLoginPath(next, { motivo });
    if (!branded.startsWith("/login")) redirect(`${branded}${sp.error ? `&error=${encodeURIComponent(sp.error)}` : ""}`);
  }
  const s = await getSession();
  // Sin bucles: solo se salta el login si la sesión ya basta para el destino.
  if (s && !sp.error && !sp.motivo) {
    const dest = next || (await homeFor(s.user.id));
    if (sessionSatisfies({ verified: s.verified, scoped: !!s.orderId }, dest)) redirect(dest);
  }
  const demo = isDemoMode();
  const personal = !!ownerUsername();
  return (
    <>
      <h1 className="display text-[2.6rem]">{buyer ? t("Entra a tu área de cliente") : t("Hola de nuevo")}</h1>
      <p className="mt-2 text-sm text-muted">{buyer ? t("Te enviamos un enlace a tu email para entrar sin contraseña.") : t("Entra a tu panel o a tu área de cliente.")}</p>
      <div className="mt-8">
        <LoginForms
          next={next || undefined}
          demo={demo}
          personal={personal}
          initialError={sp.error ? ERRORS[sp.error] : undefined}
          notice={motivo ? (personal && motivo === "completa" ? "Para ver todo lo tuyo, confirma que eres tú con un enlace a tu email." : MOTIVOS[motivo]) : undefined}
          defaultMode={(buyer && sp.modo !== "contrasena") || sp.modo === "enlace" || motivo === "confirmar" ? "magic" : "password"}
          defaultEmail={motivo === "confirmar" && s ? s.user.email : undefined}
        />
      </div>
      {!buyer && !personal && (
        <p className="mt-6 text-center text-sm text-muted"><Tr s={"¿Aún no tienes página?"} />{" "}
          <Link href="/signup" className="font-semibold text-ink underline-offset-2 hover:underline"><Tr s={"Créala gratis"} /></Link>
        </p>
      )}
      {demo && <DemoAccounts personal={personal} next={next} />}
    </>
  );
}
