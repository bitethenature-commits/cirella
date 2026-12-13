import { ImageResponse } from "next/og";
import { siteImage } from "@/lib/brand-asset";
import { getPublicCreator } from "@/lib/public";
import { resolveTheme } from "@/lib/templates";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** El icono al guardar la web en la pantalla de inicio del móvil: el favicon que subió, su logo o su inicial. */
export default async function AppleIcon({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const data = await getPublicCreator(username);
  const logo = data ? await siteImage(data.creator, "apple", data.personal) : null;
  if (logo) return logo;
  const t = resolveTheme(null, data?.config.theme, data?.allowCustom ?? true);
  const letter = (data?.config.displayName ?? username).charAt(0).toUpperCase();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: t.colors.bg, color: t.colors.gold, fontSize: 110, fontFamily: "serif" }}>
        {letter}
      </div>
    ),
    size,
  );
}
