import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreatorErrorPage } from "@/components/creator-page/creator-error-page";
import { getCurrentUser } from "@/lib/auth";
import { signupsOnly } from "@/lib/commerce";
import { getPublicCreator } from "@/lib/public";
import { isPersonalMode } from "@/lib/site-mode";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false } };

/**
 * /{usuaria}/_vista-error: la página de error de su web tal como la vería una visita, sin que falle nada. Solo para la
 * dueña (Mi página › Otras páginas › Página de error, donde se cambian sus textos y su diseño); a las demás, un 404.
 * Los slugs de producto nunca empiezan por «_».
 */
export default async function ErrorPreviewPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const [data, user] = await Promise.all([getPublicCreator(username), getCurrentUser()]);
  if (!data || !user || user.id !== data.creator.userId) notFound();
  return (
    <CreatorErrorPage
      branding={{
        username: data.creator.username,
        config: { displayName: data.config.displayName, avatarUrl: data.config.avatarUrl, template: data.config.template, theme: data.config.theme, pageThemes: data.config.pageThemes, texts: data.config.texts, pieces: data.config.pieces },
        allowCustom: data.allowCustom,
      }}
      personal={isPersonalMode()}
      signupsOnly={signupsOnly()}
    />
  );
}
