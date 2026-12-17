/**
 * «Próximamente» (web en pausa) de la web personal: mientras está encendido, quien no es la dueña ve un cartel con su
 * nombre y su frase en vez de la web (middleware.ts → app/proximamente). Ella, con su sesión, ve todo igual que siempre.
 * Se guarda en PlatformSetting «comingSoon» y se enciende en Panel › Ajustes.
 */
export const COMING_SOON_SETTING = "comingSoon";

export type ComingSoon = { on: boolean; text: string };

export const COMING_SOON_MAX = 280;

export function readComingSoon(v: unknown): ComingSoon {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return { on: o.on === true, text: typeof o.text === "string" ? o.text.slice(0, COMING_SOON_MAX) : "" };
}

/**
 * Lo que sigue abierto para todos con el cartel puesto (rutas sin el idioma delante): entrar (para que ella pueda
 * iniciar sesión), el panel y la administración (piden su sesión), los enlaces de los emails (/auth), los textos
 * legales (el aviso legal tiene que verse siempre), darse de baja y confirmar la newsletter, y los iconos de la web.
 */
export function openDuringComingSoon(path: string): boolean {
  if (/^\/(panel|admin|onboarding|vista-previa|login|password|signup|auth|dev|unsubscribe|newsletter|proximamente)(\/|$)/.test(path)) return true;
  if (/^\/(legal-notice|privacy|terms)(\/|$)/.test(path)) return true;
  // /legal, /withdrawal, /cancel-membership (y lo mismo con el usuario de la dueña delante).
  if (/^(\/[^/]+)?\/(legal|withdrawal|cancel-membership)(\/|$)/.test(path)) return true;
  // Favicon e imagen al compartir: /<dueña>/icon, /<dueña>/apple-icon, /<dueña>/opengraph-image.
  if (/^\/[^/]+\/(icon|apple-icon|opengraph-image)(\/|$)/.test(path)) return true;
  return false;
}
