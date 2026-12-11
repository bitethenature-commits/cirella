import { AsyncLocalStorage } from "node:async_hooks";
import type { EmailStyle } from "../email-blocks";
import { inMail } from "../i18n/email";

/**
 * La plantilla con la que sale un email automático para clientas (la general de Automatizaciones o la propia de ese
 * email): su estilo (fondo, tarjeta, colores, letras, esquinas y ancho). Sin ninguna, la noche dorada de siempre.
 * `layout()` (templates.ts) la mira al montar el email: así cada email no tiene que saber nada de plantillas.
 */
const store = new AsyncLocalStorage<{ style: EmailStyle; baseUrl?: string }>();

export const mailTheme = (): EmailStyle | null => store.getStore()?.style ?? null;

/** La dirección de la web para las imágenes y las letras de la plantilla (la vista previa usa la de la petición). */
export const mailThemeBase = (): string | undefined => store.getStore()?.baseUrl;

/** Monta un email con una plantilla (o con la de siempre, si es null). */
export const withMailTheme = <T>(theme: EmailStyle | null | undefined, build: () => T, baseUrl?: string): T => (theme ? store.run({ style: theme, baseUrl }, build) : build());

/** Monta un email en el idioma de quien lo recibe (lib/i18n/email.ts → inMail) y con su plantilla. */
export const inThemedMail = <T>(to: string, theme: EmailStyle | null | undefined, build: () => T) => inMail(to, () => withMailTheme(theme, build));

export { INTRO_CLOSE, INTRO_OPEN, markIntro } from "./html";
