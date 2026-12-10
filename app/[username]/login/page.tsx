import { loginPath } from "@/lib/public-paths";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoAccounts } from "@/components/auth/demo-accounts";
import { MagicLinkForm } from "@/components/auth/magic-link-form";
import { CreatorShell } from "@/components/creator-page/creator-shell";
import { SiteText } from "@/components/creator-page/site-text";
import { Flash } from "@/components/ui/flash";
import { getSession, safeNext } from "@/lib/auth";
import { isDemoMode } from "@/lib/env";
import { getPublicCreator } from "@/lib/public";
import { turnstileSiteKey } from "@/lib/turnstile";
import { NewPasswordForm } from "./new-password-form";
import { PasswordLoginForm } from "./password-login-form";
import { StudentSignupForm } from "./student-signup-form";
import { Tr } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Entra a tu área"), robots: { index: false } };
}

const ERRORS: Record<string, string> = {
  enlace: "Ese enlace ya se usó o ha caducado. Pide uno nuevo.",
  caducado: "Este enlace personal ha caducado. Pide uno nuevo y te llegará al momento.",
};

const MOTIVOS: Record<string, string> = {
  completa: "Para ver todas tus compras, confirma que eres tú con un enlace a tu email.",
  confirmar: "Confirma tu email para ver tus compras.",
};

/** Web personal: aquí no se compra nada (la gente se apunta o recibe el acceso). */
const MOTIVOS_PERSONAL: Record<string, string> = {
  completa: "Para ver todo lo tuyo, confirma que eres tú con un enlace a tu email.",
  confirmar: "Confirma tu email para ver tu contenido.",
};

/**
 * Login de las compradoras con la marca de la creadora: solo enlace por email, sin contraseñas ni
 * «crea tu página». Llegan aquí desde su página («Entrar» / «Mi área»), desde un enlace caducado o
 * cuando una ruta de /area les pide entrar. En la web personal, una segunda pestaña «Crear mi
 * cuenta» (?modo=alta): son enlaces, así funciona sin JavaScript y con «Atrás». Con su diseño también
 * «Entrar con contraseña» (?modo=contrasena), «¿Has olvidado tu contraseña?» (?modo=olvido) y, al abrir el enlace
 * que llega, «Pon tu contraseña nueva» (?modo=nueva, con la sesión ya verificada por ese enlace).
 */
export default async function CreatorLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ next?: string; error?: string; motivo?: string; modo?: string; "diseno-vivo"?: string }>;
}) {
  const { username } = await params;
  const sp = await searchParams;
  const next = safeNext(sp.next, "/area");
  const data = await getPublicCreator(username);
  if (!data) redirect(`/login?next=${encodeURIComponent(next)}`);
  const s = await getSession();
  // Dentro de Mi página (la vista en vivo, «diseno-vivo») la dueña ya ha entrado: se queda para cambiar sus textos.
  const renew = sp.modo === "nueva";
  if (s?.verified && !s.orderId && !sp.error && !sp.motivo && !renew && sp["diseno-vivo"] === undefined) redirect(next);
  const error = sp.error && Object.hasOwn(ERRORS, sp.error) ? ERRORS[sp.error] : null;
  const motivos = data.personal ? MOTIVOS_PERSONAL : MOTIVOS;
  const notice = sp.motivo && Object.hasOwn(motivos, sp.motivo) ? motivos[sp.motivo] : null;
  const signup = data.personal && sp.modo === "alta";
  const password = sp.modo === "contrasena";
  const forgot = sp.modo === "olvido";
  const q = (modo?: string) => `${loginPath(data.creator.username)}?next=${encodeURIComponent(next)}${modo ? `&modo=${modo}` : ""}`;
  // La contraseña nueva solo con la sesión que abre el enlace del email; sin ella, a pedir otro.
  if (renew && (!s?.verified || s.orderId)) redirect(q("olvido"));

  return (
    <CreatorShell page="entrar" username={data.creator.username} config={data.config} allowCustom={data.allowCustom} personal={data.personal} signupsOnly={data.signupsOnly} showAccount={false} showNewsletter={false}>
      <main className="mx-auto max-w-md px-5 pb-20 pt-12">
        {data.personal && !renew && (
          <nav aria-label={(await getT())("Entrar o crear cuenta")} className="cp-card mb-8 grid grid-cols-2 p-1 text-sm" style={{ borderRadius: 999 }}>
            {[
              { href: q(), k: "pg.login.tab" as const, active: !signup },
              { href: q("alta"), k: "pg.signup.tab" as const, active: signup },
            ].map((t) => (
              <Link
                key={t.k}
                href={t.href}
                aria-current={t.active ? "page" : undefined}
                className={`flex min-h-11 items-center justify-center rounded-full font-medium transition ${t.active ? "cp-btn" : "cp-muted"}`}
              >
                <SiteText texts={data.config.texts} k={t.k} />
              </Link>
            ))}
          </nav>
        )}
        {signup ? (
          <>
            <h1 className="cp-display text-[2.6rem] leading-tight"><SiteText texts={data.config.texts} k="pg.signup.title" /></h1>
            <p className="cp-muted mt-3 text-[1.02rem]"><SiteText texts={data.config.texts} k="pg.signup.text" vars={{ nombre: data.config.displayName }} /></p>
            <div className="cp-card mt-8 p-5">
              <StudentSignupForm username={data.creator.username} ownerName={data.config.displayName} turnstileSiteKey={turnstileSiteKey()} demo={isDemoMode()} />
            </div>
            <Link href={q()} className="cp-muted mt-6 inline-block text-sm underline-offset-4 hover:underline"><SiteText texts={data.config.texts} k="pg.signup.login" /></Link>
          </>
        ) : renew && s ? (
          <>
            <h1 className="cp-display text-[2.6rem] leading-tight"><SiteText texts={data.config.texts} k="pg.newPassword.title" /></h1>
            <p className="cp-muted mt-3 text-[1.02rem]"><SiteText texts={data.config.texts} k="pg.newPassword.text" /></p>
            <div className="cp-card mt-8 p-5">
              <NewPasswordForm next={next} email={s.user.email} skip={<SiteText texts={data.config.texts} k="pg.newPassword.skip" />} />
            </div>
          </>
        ) : password ? (
          <>
            <h1 className="cp-display text-[2.6rem] leading-tight"><SiteText texts={data.config.texts} k="pg.password.title" /></h1>
            <p className="cp-muted mt-3 text-[1.02rem]"><SiteText texts={data.config.texts} k="pg.password.text" vars={{ nombre: data.config.displayName }} /></p>
            <div className="cp-card mt-8 p-5">
              <Flash error={error} ok={null} />
              <PasswordLoginForm next={next} />
            </div>
            <div className="mt-6 flex flex-col items-start gap-2 text-sm">
              <Link href={q("olvido")} className="cp-muted underline-offset-4 hover:underline"><SiteText texts={data.config.texts} k="pg.password.forgot" /></Link>
              <Link href={q()} className="cp-muted underline-offset-4 hover:underline"><SiteText texts={data.config.texts} k="pg.password.magic" /></Link>
            </div>
          </>
        ) : forgot ? (
          <>
            <h1 className="cp-display text-[2.6rem] leading-tight"><SiteText texts={data.config.texts} k="pg.reset.title" /></h1>
            <p className="cp-muted mt-3 text-[1.02rem]"><SiteText texts={data.config.texts} k="pg.reset.text" /></p>
            <div className="cp-card mt-8 p-5">
              <MagicLinkForm variant="creator" creatorUsername={data.creator.username} next={next} demo={isDemoMode()} purpose="reset" />
            </div>
            <div className="mt-6 flex flex-col items-start gap-2 text-sm">
              <Link href={q("contrasena")} className="cp-muted underline-offset-4 hover:underline"><SiteText texts={data.config.texts} k="pg.reset.back" /></Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="cp-display text-[2.6rem] leading-tight"><SiteText texts={data.config.texts} k="pg.login.title" /></h1>
            {data.personal ? (
              <p className="cp-muted mt-3 text-[1.02rem]"><SiteText texts={data.config.texts} k="pg.login.text" vars={{ nombre: data.config.displayName }} /></p>
            ) : (
              <p className="cp-muted mt-3 text-[1.02rem]"><Tr s={"Te enviamos un enlace a tu email para ver"} />{" "}<Tr s={"lo que compraste a"} /> {data.config.displayName}<Tr s={". Sin contraseñas."} /></p>
            )}
            <div className="cp-card mt-8 p-5">
              <Flash error={error} ok={error ? null : notice} />
              <MagicLinkForm
                variant="creator"
                creatorUsername={data.creator.username}
                next={next}
                demo={isDemoMode()}
                defaultEmail={sp.motivo === "confirmar" && s && !s.orderId ? s.user.email : undefined}
              />
            </div>
            <div className="mt-6 flex flex-col items-start gap-2 text-sm">
              <Link href={q("contrasena")} className="cp-muted underline-offset-4 hover:underline"><SiteText texts={data.config.texts} k="pg.login.password" /></Link>
              {data.personal && (
                <Link href={q("alta")} className="cp-muted underline-offset-4 hover:underline"><SiteText texts={data.config.texts} k="account.signup" /></Link>
              )}
            </div>
            {/* Demo: entrar con un clic (nunca dentro de Mi página, donde la dueña cambia sus textos). */}
            {isDemoMode() && sp["diseno-vivo"] === undefined && <DemoAccounts personal={data.personal} next={sp.next ? next : ""} />}
          </>
        )}
      </main>
    </CreatorShell>
  );
}
