import Link from "next/link";
import { Logo } from "./logo";
import { getT } from "@/lib/i18n/server";

export async function MarketingHeader({ refCode, dark = true }: { refCode?: string; dark?: boolean }) {
  const t = await getT();
  const reg = `/signup${refCode ? `?ref=${encodeURIComponent(refCode)}` : ""}`;
  return (
    <header className={`absolute inset-x-0 top-0 z-30 ${dark ? "text-cream" : "text-ink"}`}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:h-20">
        <Logo light={dark} />
        <nav className="hidden items-center gap-8 text-sm md:flex">
          <a href="/#como-funciona" className="opacity-80 transition hover:opacity-100">{t("Cómo funciona")}</a>
          <a href="/#plantillas" className="opacity-80 transition hover:opacity-100">{t("Diseños")}</a>
          <a href="/#precios" className="opacity-80 transition hover:opacity-100">{t("Precios")}</a>
          <Link href="/ana" className="opacity-80 transition hover:opacity-100">{t("Demo")}</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/login" className={`btn btn-sm ${dark ? "text-cream hover:bg-white/10" : "btn-ghost"}`}>
            {t("Entrar")}
          </Link>
          <Link href={reg} className={`btn btn-sm ${dark ? "btn-light" : "btn-primary"}`}>
            {t("Crear mi página")}
          </Link>
        </div>
      </div>
    </header>
  );
}

export async function MarketingFooter({ platformName = "Cirella" }: { platformName?: string }) {
  const t = await getT();
  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <Logo name={platformName} />
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <a href="/#precios">{t("Precios")}</a>
          <Link href="/ana">{t("Ver demo")}</Link>
          <Link href="/login">{t("Entrar")}</Link>
          <Link href="/signup">{t("Crear cuenta")}</Link>
          <Link href="/terms">{t("Términos")}</Link>
          <Link href="/privacy">{t("Privacidad")}</Link>
          <Link href="/legal-notice">{t("Aviso legal")}</Link>
        </div>
        <p>© {new Date().getFullYear()} {platformName}. {t("Hecho con calma.")}</p>
      </div>
    </footer>
  );
}
