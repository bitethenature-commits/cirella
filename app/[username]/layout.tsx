import { notFound } from "next/navigation";
import { CreatorBrandingProvider, type CreatorBranding } from "@/components/creator-page/branding-context";
import { CanvaButton } from "@/components/creator-page/canva-button";
import { LiveDesign } from "@/components/creator-page/live-design";
import { isPublicUsernameAllowed } from "@/lib/personal-routing";
import { getPublicCreator } from "@/lib/public";
import { signupsOnly } from "@/lib/commerce";
import { isPersonalMode, ownerUsername } from "@/lib/site-mode";

/**
 * Pasa la identidad visual de la creadora a las páginas de error y de «no encontrado» de su
 * segmento, para que una compradora nunca caiga en una página genérica a mitad de compra.
 * getPublicCreator está envuelto en cache(): la página no repite la consulta. No lee cookies,
 * para no romper la página cacheada.
 *
 * En modo personal solo existe la dueña: cualquier otro /<usuaria> (y sus productos) da 404.
 */
export default async function CreatorLayout({ children, params }: { children: React.ReactNode; params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!isPublicUsernameAllowed(username, ownerUsername())) notFound();
  let branding: CreatorBranding = null;
  try {
    const d = await getPublicCreator(username);
    if (d?.creator.published)
      branding = {
        username: d.creator.username,
        config: { displayName: d.config.displayName, avatarUrl: d.config.avatarUrl, template: d.config.template, theme: d.config.theme, pageThemes: d.config.pageThemes, texts: d.config.texts, pieces: d.config.pieces },
        allowCustom: d.allowCustom,
      };
  } catch {
    // error.tsx no captura los errores del layout de su propio segmento: sin marca, la página
    // (o su error.tsx) sigue funcionando con el aspecto genérico.
  }
  return (
    <CreatorBrandingProvider value={branding} personal={isPersonalMode()} signupsOnly={signupsOnly()}>
      {children}
      {/* «Canva»: solo lo ve la dueña (se comprueba en el navegador). */}
      {branding && <CanvaButton username={branding.username} personal={isPersonalMode()} />}
      {/* Dentro de la vista en vivo de Diseño: el diseño sin guardar, encima. */}
      <LiveDesign />
    </CreatorBrandingProvider>
  );
}
