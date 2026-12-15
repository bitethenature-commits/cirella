"use server";

import { revalidatePath } from "next/cache";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cleanPoint, FOCUS_SETTING, focusKeyOf, readFocusMap } from "@/lib/image-focus";

/**
 * Guardar el encuadre de una foto suya (lib/image-focus.ts): el punto que se ve cuando no cabe entera. En el
 * centro (50 50), se borra (es lo de siempre). Vale para todos los sitios donde sale esa foto.
 */
export async function saveImageFocusAction(src: string, x: number, y: number): Promise<{ ok: boolean }> {
  const { creator } = await requireCreator({ allowIncompleteOnboarding: true });
  const key = focusKeyOf(src, creator.id);
  const pt = cleanPoint(x, y);
  if (!key || !pt) return { ok: false };
  await prisma.$transaction(async (tx) => {
    const row = await tx.platformSetting.findUnique({ where: { key: FOCUS_SETTING } });
    const map = readFocusMap(row?.value);
    if (pt[0] === 50 && pt[1] === 50) delete map[key];
    else map[key] = pt;
    await tx.platformSetting.upsert({ where: { key: FOCUS_SETTING }, update: { value: map }, create: { key: FOCUS_SETTING, value: map } });
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
