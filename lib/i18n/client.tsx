"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { makeT, tr, type TrVars } from "./dict";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** El idioma de la página para los componentes del navegador (lo pone app/layout.tsx). */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);

/** Traducir en el navegador: `const t = useT(); t("Ver más")`. */
export function useT() {
  const locale = useLocale();
  return useMemo(() => makeT(locale), [locale]);
}

/**
 * Un texto fijo traducido, para usar dentro de cualquier componente (también los del servidor, que no tienen
 * hooks): `<Tr s="Escríbeme" />` o `<Tr s="Pago en {host}" vars={{ host }} />`. Fuera de la web (el Canva, el
 * panel) sale en español mientras el panel no tenga idiomas. Con `tv`, también se traducen los huecos que son texto
 * (`<Tr s="{kind} en {sign}" vars={{ kind: "Luna nueva", sign: "Escorpio" }} tv />`).
 */
export function Tr({ s, vars, tv = false }: { s: string | null | undefined; vars?: TrVars; tv?: boolean }) {
  const locale = useLocale();
  const v = tv && vars ? Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, typeof x === "string" ? tr(locale, x) : x])) : vars;
  return <>{s ? tr(locale, s, v) : s}</>;
}
