"use client";

/** Lo de lib/i18n/client.tsx para el panel: carga antes sus textos (no viajan con la web pública). */
import "./dict-panel";

export { LocaleProvider, Tr, useLocale, useT } from "./client";
