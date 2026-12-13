import { ImageResponse } from "next/og";
import { siteImage } from "@/lib/brand-asset";
import { getPublicCreator } from "@/lib/public";
import { resolveTheme } from "@/lib/templates";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

/** Favicon por creadora: el que subió en Ajustes, su logo (web personal) o la inicial sobre el color de su plantilla. */
export default async function Icon({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const data = await getPublicCreator(username);
  const logo = data ? await siteImage(data.creator, "favicon", data.personal) : null;
  if (logo) return logo;
  const t = resolveTheme(null, data?.config.theme, data?.allowCustom ?? true);
  const letter = (data?.config.displayName ?? username).charAt(0).toUpperCase();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 32, background: t.colors.bg, color: t.colors.gold, fontSize: 40, fontFamily: "serif" }}>
        {letter}
      </div>
    ),
    size,
  );
}
