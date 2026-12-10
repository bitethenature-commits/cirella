import type { SitePageState } from "@/lib/site-pages";
import type { SectionPage } from "@/lib/site-sections";

/**
 * Las páginas de «Mis páginas» (Mi página, arriba a la izquierda del editor), en su orden y con el nombre que se ve
 * en el panel. La 1:1 y Gifts son páginas de las suyas (se escriben encima como la portada); las demás se crean
 * solas con lo que publica y en Mi página se ven de verdad: se les cambia el diseño y sus textos fijos.
 */
export const WEB_PAGES: { key: SectionPage; label: string; personalOnly?: boolean }[] = [
  { key: "uno-a-uno", label: "1:1" },
  { key: "cursos", label: "Cursos" },
  { key: "comunidad", label: "Hacerte miembro" },
  { key: "gifts", label: "Gifts" },
  { key: "sesiones", label: "Sesiones" },
  { key: "lecturas", label: "Lecturas" },
];

/** Las tres partes de la página legal (una sola página, cada una con su ancla). */
export const LEGAL_PAGES = [
  { key: "aviso-legal", label: "Aviso legal", anchor: "aviso" },
  { key: "privacidad", label: "Privacidad", anchor: "privacidad" },
  { key: "cookies", label: "Cookies", anchor: "cookies" },
] as const;
export type LegalPageKey = (typeof LEGAL_PAGES)[number]["key"];

/**
 * Lo de dentro, para todas sus alumnas (app/panel/canva/area-canva.tsx): los colores del área (solo la web personal:
 * en la plataforma el área es de todas las creadoras), la base de los cursos y la de las membresías. Empiezan por «_»:
 * ninguna página suya puede llamarse así.
 */
export const AREA_PAGES = [
  { key: "_area", label: "Área de alumna", personalOnly: true },
  { key: "_cursos", label: "Cursos por dentro", personalOnly: false },
  { key: "_membresias", label: "Membresías por dentro", personalOnly: false },
] as const;
export type AreaPageKey = (typeof AREA_PAGES)[number]["key"];

/**
 * Otras páginas de la web que salen solas (app/panel/canva/builtin-canva.tsx): la solicitud y lo que se ve al
 * enviarla, las fichas y lo que se ve al apuntarse a algo gratis (en vez de la página de «gracias» tras pagar: la web ya
 * no cobra), lo de dentro de Actualidades, del Portal y de Gifts, entrar y crear cuenta, el 404 y el error.
 * Se ven de verdad: se cambia su diseño (`design`, su clave en PageConfig.pageThemes; «Mensaje enviado» comparte el
 * de la solicitud) y sus textos fijos se escriben encima. Empiezan por «_», como las de dentro.
 */
export const OTHER_PAGES = [
  { key: "_solicitud", label: "Solicitud", design: "solicitud", designLabel: "Solicitud" },
  { key: "_enviado", label: "Mensaje enviado", design: "solicitud", designLabel: "Solicitud y mensaje enviado" },
  { key: "_fichas", label: "Fichas de producto", design: "productos", designLabel: "Fichas de producto" },
  { key: "_apuntada", label: "Tras apuntarse", design: "productos", designLabel: "Fichas de producto" },
  { key: "_publicacion", label: "Una publicación", design: "actualidades", designLabel: "Publicaciones" },
  { key: "_aviso", label: "Un aviso del portal", design: "portal", designLabel: "Avisos del portal" },
  { key: "_regalo", label: "Un regalo", design: "gifts", designLabel: "Gifts" },
  { key: "_entrar", label: "Entrar y crear cuenta", design: "entrar", designLabel: "Entrar y crear cuenta" },
  { key: "_contrasena", label: "Entrar con contraseña", design: "entrar", designLabel: "Entrar y crear cuenta" },
  { key: "_404", label: "Página no encontrada", design: "no-encontrada", designLabel: "Página no encontrada" },
  { key: "_error", label: "Página de error", design: "error", designLabel: "Página de error" },
] as const;
export type OtherPageKey = (typeof OTHER_PAGES)[number]["key"];

/** Una página suya (las que crea ella, la 1:1 y Gifts) tal cual sale en «Mis páginas». */
export type PanelPage = {
  id: string;
  title: string;
  slug: string;
  state: SitePageState;
  /** Su dirección en la web. */
  path: string;
  /** Sale en el pie de la web. */
  inNav: boolean;
  /** «1:1» o «Gifts»: páginas fijas de la web. */
  fixed: boolean;
};

/** Lo que necesita «Mis páginas»: las páginas suyas, si se abre al llegar y las que no salen porque en su web aún no existen. */
export type CanvaMenu = { pages: PanelPage[]; initialOpen: boolean; hide: string[]; /** Los emails automáticos (grupo «Emails»). */ emails: { key: string; label: string }[] };

/** El nombre de una página de «Mis páginas» por su clave («» es la portada). */
export function pageLabel(key: string, pages: PanelPage[], emails: { key: string; label: string }[] = []): string {
  if (!key) return "Portada";
  const email = emails.find((e) => e.key === key);
  if (email) return email.label;
  return (
    WEB_PAGES.find((w) => w.key === key)?.label ??
    OTHER_PAGES.find((o) => o.key === key)?.label ??
    LEGAL_PAGES.find((l) => l.key === key)?.label ??
    AREA_PAGES.find((a) => a.key === key)?.label ??
    pages.find((p) => p.slug === key)?.title ??
    key
  );
}
