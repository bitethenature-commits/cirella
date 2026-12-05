"use client";
import Link from "next/link";
import type { CreatorBranding } from "@/components/creator-page/branding-context";
import { CreatorShell } from "@/components/creator-page/creator-shell";
import { SiteText } from "@/components/creator-page/site-text";
import { Tr } from "@/lib/i18n/client";

export const AFTER_PAYMENT = "Si acababas de pagar, tu compra está a salvo: en unos minutos recibirás un email con tu acceso.";

/**
 * La página de error de la web de una creadora, con su plantilla y su diseño de «error» (Mi página › Otras páginas ›
 * Página de error, donde sus textos se escriben encima). La usan app/[username]/error.tsx (cuando algo falla de
 * verdad) y su vista para la dueña (app/[username]/%5Fvista-error), que la enseña sin que falle nada.
 */
export function CreatorErrorPage({
  branding,
  personal,
  signupsOnly,
  afterPayment = false,
  digest,
  onRetry,
}: {
  branding: NonNullable<CreatorBranding>;
  personal: boolean;
  signupsOnly: boolean;
  afterPayment?: boolean;
  digest?: string;
  onRetry?: () => void;
}) {
  const { username, config, allowCustom } = branding;
  return (
    <CreatorShell page="error" username={username} config={config} allowCustom={allowCustom} back={false} personal={personal} signupsOnly={signupsOnly}>
      <main className="relative mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="cp-display text-3xl"><SiteText texts={config.texts} k="pg.error.title" /></h1>
        <p className="cp-muted mt-3"><SiteText texts={config.texts} k="pg.error.text" /></p>
        {afterPayment && <p className="cp-muted mt-3"><Tr s={AFTER_PAYMENT} /></p>}
        <button type="button" className="cp-btn mt-8" onClick={onRetry}><SiteText texts={config.texts} k="pg.error.retry" /></button>
        <Link href={personal ? "/" : `/${username}`} className="mt-4 block text-sm underline"><SiteText texts={config.texts} k="pg.error.back" vars={{ nombre: config.displayName }} /></Link>
        {digest && <p className="cp-muted mt-8 text-xs"><Tr s={"Código del error:"} />{" "}<Tr s={digest} /></p>}
      </main>
    </CreatorShell>
  );
}
