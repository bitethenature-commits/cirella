import { AREA } from "./dict/area";
import { AUDIT } from "./dict/audit";
import { AUTH } from "./dict/auth";
import { BASE } from "./dict/base";
import { CONTENIDO } from "./dict/contenido";
import { EMAIL } from "./dict/email";
import { EXTRA } from "./dict/extra";
import { FORMS } from "./dict/forms";
import { LANDING } from "./dict/landing";
import { LEGAL } from "./dict/legal";
import { LEGAL_DOCS } from "./dict/legal-docs";
import { MODELS } from "./dict/models";
import { PANEL } from "./dict/panel";
import { PUBLIC } from "./dict/public";
import { SITE } from "./dict/site";
import type { DictEntries } from "./dict/types";

/**
 * Todos los diccionarios, en el orden en que se juntan (el último gana). Solo para el servidor (lib/i18n/dict.ts lo
 * carga si no está en el navegador), el generador de lo compartido y su prueba.
 */
export const ORDERED: { name: string; entries: DictEntries }[] = [
  { name: "legal-docs", entries: LEGAL_DOCS },
  { name: "audit", entries: AUDIT },
  { name: "models", entries: MODELS },
  { name: "base", entries: BASE },
  { name: "public", entries: PUBLIC },
  { name: "auth", entries: AUTH },
  { name: "legal", entries: LEGAL },
  { name: "area", entries: AREA },
  { name: "site", entries: SITE },
  { name: "extra", entries: EXTRA },
  { name: "forms", entries: FORMS },
  { name: "landing", entries: LANDING },
  { name: "email", entries: EMAIL },
  { name: "panel", entries: PANEL },
];

/** Los textos de Cirella van primero: si uno coincide con un texto fijo de la web, gana el de la web. */
export const FULL: DictEntries = Object.assign({}, CONTENIDO, ...ORDERED.map((d) => d.entries));
