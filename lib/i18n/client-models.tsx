"use client";

/** Lo de lib/i18n/client.tsx para los modelos de los cursos: carga antes sus textos (no viajan con la web pública). */
import "./dict-models";

export { LocaleProvider, Tr, useLocale, useT } from "./client";
