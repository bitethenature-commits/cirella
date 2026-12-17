"use client";

/** Lo de lib/i18n/client.tsx para el panel: carga antes sus textos (no viajan con la web pública). */
import "./dict-panel";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { LocaleProvider, useLocale as useSiteLocale } from "./client";
import type { Locale } from "./config";
import { makeT, tr, type TrVars } from "./dict";

export { LocaleProvider };

/**
 * El idioma de los botones y textos del panel cuando no es el de la web que hay dentro: en Mi página se puede mirar
 * (y escribir) la web en alemán o en inglés con el panel en español (app/panel/canva/home-canva.tsx). Sin él, el
 * panel va en el idioma de la página, como siempre.
 */
const PanelLocaleContext = createContext<Locale | null>(null);

export function PanelLocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <PanelLocaleContext.Provider value={locale}>{children}</PanelLocaleContext.Provider>;
}

export function useLocale(): Locale {
  const panel = useContext(PanelLocaleContext);
  const site = useSiteLocale();
  return panel ?? site;
}

export function useT() {
  const locale = useLocale();
  return useMemo(() => makeT(locale), [locale]);
}

export function Tr({ s, vars, tv = false }: { s: string | null | undefined; vars?: TrVars; tv?: boolean }) {
  const locale = useLocale();
  const v = tv && vars ? Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, typeof x === "string" ? tr(locale, x) : x])) : vars;
  return <>{s ? tr(locale, s, v) : s}</>;
}
