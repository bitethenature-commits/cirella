import Link from "next/link";
import { ArrowRight, CreditCard, Gift, KeyRound, Link2, Scale, Search, Share2, ShieldCheck } from "lucide-react";
import { LegalIdentityStatus } from "@/components/panel/legal-status";
import { CopyButton } from "@/components/ui/copy-button";
import { Flash } from "@/components/ui/flash";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { appHost, appUrl } from "@/lib/env";
import { paymentProviderKeys } from "@/lib/payments";
import { payoutView } from "@/lib/payouts";
import { REWARD_LABEL } from "@/lib/referrals";
import { getSettings } from "@/lib/settings";
import { isPersonalMode } from "@/lib/site-mode";
import { ShareButtons } from "@/app/onboarding/lista/share-buttons";
import { readPageConfig } from "@/lib/page-config";
import { readPanelPrefs } from "@/lib/panel-prefs";
import { frameSlot, panelNav, type FrameSlot } from "../nav-items";
import { panelNavFlags } from "../nav-flags";
import { Badge, PageHeader } from "../ui";
import { PanelLook } from "./panel-look";
import { changePassword, updateAccount } from "./actions";
import { SeoCard } from "./seo-card";
import { ComingSoonCard } from "./coming-soon-card";
import { readComingSoon } from "@/lib/coming-soon";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

/** Dónde va cada sección del menú en el panel (app/panel/frame.tsx). */
const EDGE_NAME: Record<FrameSlot, string> = { home: "Arriba a la izquierda", top: "Arriba a la izquierda", canva: "Botón «Diseñar», arriba a la derecha", left: "Izquierda", corner: "Abajo a la izquierda", settings: "Ajustes, abajo a la derecha" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const t = await getT();
  const { creator, user } = await requireCreator();
  const sp = await searchParams;
  // Modo personal: sin referidos ni cuenta de cobro de la plataforma; su página es la portada de la
  // web. Si cobra (Stripe/PayPal), sus métodos de pago.
  const personal = isPersonalMode();
  // Web personal: cobra con sus propias cuentas (Stripe y/o PayPal), sin Connect ni «Cobros».
  const methods = personal ? paymentProviderKeys() : [];
  const [referrals, settings] = await Promise.all([
    personal ? [] : prisma.referral.findMany({ where: { referrerId: creator.id }, include: { referred: { select: { displayName: true, username: true, published: true } } }, orderBy: { createdAt: "desc" } }),
    getSettings(),
  ]);
  const payout = payoutView(creator, { supportEmail: settings.supportEmail });
  const flags = await panelNavFlags(creator.id);
  const pageUrl = personal ? appUrl() : `${appUrl()}/${creator.username}`;
  // Lo que sale en Google si no escribe título ni descripción (app/[username]/public-page.tsx).
  const site = readPageConfig(creator.pagePublished ?? creator.pageDraft, creator.displayName);
  const refUrl = `${appUrl()}/?ref=${creator.referralCode}`;
  const rewardText =
    settings.referralRewardType === "FREE_MONTH"
      ? `${settings.referralRewardValue} mes${Number(settings.referralRewardValue) > 1 ? "es" : ""} gratis de tu plan`
      : settings.referralRewardType === "CREDIT"
        ? `${(Number(settings.referralRewardValue) / 100).toFixed(0)} € de crédito`
        : `${(Number(settings.referralRewardValue) / 100).toLocaleString("es-ES")} puntos menos de comisión durante ${settings.referralDiscountMonths} meses`;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("Ajustes")} />
      <Flash ok={sp.ok} error={sp.error} />

      <section id="compartir" className="card scroll-mt-20 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-semibold"><Share2 className="h-4 w-4" />{" "}<Tr s={"Comparte tu página"} /></h2>
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-paper py-1.5 pl-4 pr-1.5">
          <span className="truncate text-sm font-medium">{personal ? appHost() : `${appHost()}/${creator.username}`}</span>
          <CopyButton text={t(pageUrl)} className="btn btn-primary btn-sm shrink-0" />
        </div>
        <div className="mt-2 rounded-2xl bg-ink p-3 text-cream [&_a]:border-white/10 [&_button]:border-white/10">
          <ShareButtons url={pageUrl} name={creator.displayName} />
        </div>
      </section>

      {personal && <ComingSoonCard initial={readComingSoon(settings.comingSoon)} />}

      {!personal && (
        <section className="card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-semibold"><Gift className="h-4 w-4" />{" "}<Tr s={"Invita a otras creadoras"} /></h2>
          <p className="mt-1 text-sm text-muted"><Tr s={"Por cada creadora que publique su página con tu enlace recibes"} />{" "}<strong className="text-ink"><Tr s={rewardText} /></strong><Tr s={". Tu «Powered by» también lleva tu código."} /></p>
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-paper py-1.5 pl-4 pr-1.5">
            <span className="truncate text-sm font-medium">{refUrl.replace(/^https?:\/\//, "")}</span>
            <CopyButton text={t(refUrl)} label={t("Copiar")} className="btn btn-outline btn-sm shrink-0" />
          </div>
          <ul className="mt-4 divide-y divide-line text-sm">
            {referrals.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2.5">
                <span>{r.referred.displayName} <span className="text-muted">/{r.referred.username}</span></span>
                {r.status === "REWARDED" ? <Badge tone="success"><Tr s={REWARD_LABEL[r.rewardType ?? ""] ?? t("Recompensa")} />{" "}<Tr s={"conseguida"} /></Badge> : <Badge tone="warning"><Tr s={"Pendiente de publicar"} /></Badge>}
              </li>
            ))}
            {referrals.length === 0 && <li className="py-2.5 text-muted"><Tr s={"Aún no has invitado a nadie."} /></li>}
          </ul>
        </section>
      )}

      <PanelLook
        initial={readPanelPrefs(creator.panelPrefs)}
        web={readPageConfig(creator.pageDraft, creator.displayName)}
        nav={panelNav(flags).map((i) => ({ href: i.href, label: i.label, edge: EDGE_NAME[frameSlot(i)] }))}
      />

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-semibold"><Scale className="h-4 w-4" />{" "}<Tr s={"Datos legales y condiciones"} /></h2>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <LegalIdentityStatus creator={creator} />
            <p className="text-sm text-muted">
              {personal && !methods.length
                ? t("Tu nombre, NIF y dirección aparecen en tu aviso legal (obligatorio en una web con actividad profesional).")
                : t("Tu nombre, NIF y dirección aparecen en tu aviso legal y en cada compra.")}
            </p>
          </div>
          <Link href="/panel/ajustes/legal" className="btn btn-outline btn-sm"><Tr s={"Editar"} />{" "}<ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
      </section>


      {personal && methods.length > 0 && <PersonalPaymentsCard methods={methods} />}

      {!personal && (
        <section className="card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-semibold"><CreditCard className="h-4 w-4" />{" "}<Tr s={"Cobros"} /></h2>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <Badge tone={payout.tone}><Tr s={payout.label} /></Badge>
              <span className="text-muted">{payout.canSell ? t("Tus clientas ya pueden comprar.") : t("Nadie puede comprar hasta que se active.")}</span>
            </p>
            <Link href="/panel/ajustes/cobros" className="btn btn-outline btn-sm"><Tr s={"Gestionar cobros"} />{" "}<ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        </section>
      )}

      <form action={updateAccount} className="card space-y-4 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-semibold"><Link2 className="h-4 w-4" />{" "}<Tr s={"Enlace y contacto"} /></h2>
        {personal ? (
          // El usuario lo fija OWNER_USERNAME en la configuración de la web: cambiarlo aquí la dejaría sin página.
          <div>
            <p className="field-label"><Tr s={"Tu enlace"} /></p>
            <p className="rounded-xl border border-line bg-paper px-3 py-2.5 text-sm font-medium">{appHost()}</p>
            <input type="hidden" name="username" value={creator.username} />
            <p className="field-hint"><Tr s={"Tu página es la portada de tu web. Tus productos están en"} />{" "}{appHost()}/{creator.username}/…</p>
          </div>
        ) : (
          <div>
            <label className="field-label"><Tr s={"Nombre de usuario"} /></label>
            <div className="flex items-center rounded-xl border border-line bg-white pl-3 text-sm">
              <span className="text-muted">{appHost()}/</span>
              <input name="username" defaultValue={creator.username} className="h-11 min-w-0 flex-1 bg-transparent pr-3 outline-none" />
            </div>
            <p className="field-hint"><Tr s={"Si lo cambias, actualiza el enlace de tu bio: el antiguo dejará de funcionar."} /></p>
          </div>
        )}
        <div>
          <label className="field-label">{personal && !methods.length ? t("Email para avisos de inscripciones") : t("Email para avisos de ventas")}</label>
          <input name="contactEmail" type="email" defaultValue={creator.contactEmail ?? user.email} className="input" />
        </div>
        <SubmitButton pendingLabel={t("Guardando…")}><Tr s={"Guardar"} /></SubmitButton>
      </form>

      <SeoCard
        defaults={{ seoTitle: creator.seoTitle ?? "", seoDescription: creator.seoDescription ?? "", faviconUrl: creator.faviconUrl ?? "", ogImageUrl: creator.ogImageUrl ?? "" }}
        fallbackTitle={`${site.displayName}${site.tagline ? ` · ${site.tagline}` : ""}`}
        fallbackDescription={site.bio || site.headline || site.displayName}
        current={{
          // Los de siempre (su logo o los generados), con la versión para no ver los de antes guardados en el navegador.
          favicon: `/${creator.username}/icon?v=${encodeURIComponent(creator.faviconUrl ?? "")}`,
          og: `/${creator.username}/opengraph-image?v=${encodeURIComponent(creator.ogImageUrl ?? "")}`,
        }}
        host={personal ? appHost() : `${appHost()}/${creator.username}`}
        personal={personal}
      />

      <section id="seguridad" className="card scroll-mt-20 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" />{" "}<Tr s={"Seguridad"} /></h2>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted"><Tr s={"Verificación en dos pasos:"} />{" "}
          {user.totpEnabledAt ? <Badge tone="success"><Tr s={"Activada"} /></Badge> : <Badge tone="warning"><Tr s={"Sin activar"} /></Badge>}
        </p>
        <p className="mt-2 text-sm text-muted"><Tr s={"Un código de tu móvil además de la contraseña o del enlace: nadie entra en tu panel solo con tu contraseña o tu email."} /></p>
        <Link href="/panel/ajustes/seguridad" className="btn btn-outline mt-4">
          {user.totpEnabledAt ? t("Gestionar") : t("Activar")} <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      <form id="contrasena" action={changePassword} className="card scroll-mt-20 space-y-4 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4" />{" "}<Tr s={"Contraseña"} /></h2>
        <p className="text-sm text-muted"><Tr s={"Cuenta:"} />{" "}{user.email}
          {!user.passwordHash && t(" · Aún no tienes contraseña: entras con un enlace por email. Si quieres, crea una aquí.")}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {user.passwordHash && <input name="current" type="password" placeholder={t("Contraseña actual")} className="input" autoComplete="current-password" />}
          <input name="next" type="password" placeholder={user.passwordHash ? t("Nueva contraseña") : t("Tu contraseña (mínimo 8 caracteres)")} minLength={8} className="input" autoComplete="new-password" />
        </div>
        <SubmitButton className="btn btn-outline">{user.passwordHash ? t("Cambiar contraseña") : t("Crear contraseña")}</SubmitButton>
      </form>
    </div>
  );
}

const METHOD_INFO: Record<string, { name: string; detail: string; dashboard: string | null; webhook: string | null }> = {
  stripe: { name: "Tarjeta (Stripe)", detail: "Visa, Mastercard, Apple Pay y Google Pay", dashboard: "https://dashboard.stripe.com/", webhook: "/api/webhooks/stripe" },
  paypal: { name: "PayPal", detail: "Con la cuenta de PayPal de tus clientas", dashboard: "https://www.paypal.com/businesswallet/", webhook: "/api/webhooks/paypal" },
  simulated: { name: "Pagos simulados", detail: "Modo de pruebas: no se cobra dinero real", dashboard: null, webhook: null },
};

/**
 * Web personal que cobra: qué métodos de pago tiene activos (PAYMENT_PROVIDER) y la dirección de
 * los avisos de cada pasarela, que es lo que hay que pegar en Stripe y PayPal (docs/modo-personal.md).
 */
async function PersonalPaymentsCard({ methods }: { methods: string[] }) {
  const t = await getT();
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-semibold"><CreditCard className="h-4 w-4" />{" "}<Tr s={"Cobros en tu web"} /></h2>
      <p className="mt-1 text-sm text-muted"><Tr s={"Cobras con tus propias cuentas: el dinero llega directamente a ellas, sin comisión de la web. Las compras se entregan solas y los reembolsos se hacen desde cada venta."} /></p>
      <ul className="mt-4 divide-y divide-line text-sm">
        {methods.map((m) => {
          const info = METHOD_INFO[m] ?? { name: m, detail: "", dashboard: null, webhook: null };
          return (
            <li key={m} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{info.name}</span> <span className="text-muted">· <Tr s={info.detail} /></span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone="success"><Tr s={"Activo"} /></Badge>
                  {info.dashboard && (
                    <a href={info.dashboard} target="_blank" rel="noopener" className="btn btn-outline btn-sm"><Tr s={"Abrir"} />{" "}{m === "paypal" ? t("PayPal") : t("Stripe")}
                    </a>
                  )}
                </span>
              </div>
              {info.webhook && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper py-1.5 pl-3 pr-1.5">
                  <span className="min-w-0 truncate text-xs text-muted"><Tr s={"Avisos (webhook):"} />{" "}{appUrl()}<Tr s={info.webhook} /></span>
                  <CopyButton text={`${appUrl()}${info.webhook}`} label={t("Copiar")} className="btn btn-outline btn-sm shrink-0" />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
