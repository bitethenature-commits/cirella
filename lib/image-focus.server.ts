import { cache } from "react";
import { prisma } from "./db";
import { FOCUS_SETTING, readFocusMap, type FocusMap } from "./image-focus";

/** Los encuadres guardados de las fotos (lib/image-focus.ts). Sin ninguno (o si falla la base de datos), vacío. */
export const getFocusMap = cache(async (): Promise<FocusMap> => {
  const row = await prisma.platformSetting.findUnique({ where: { key: FOCUS_SETTING } }).catch(() => null);
  return readFocusMap(row?.value);
});
