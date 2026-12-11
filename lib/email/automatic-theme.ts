import "server-only";
import { prisma } from "../db";
import { DEFAULT_EMAIL_STYLE, readDesign, type EmailStyle } from "../email-blocks";

/** «La de siempre» elegida en un email concreto (aunque la general sea otra). */
export const CLASSIC_TEMPLATE = "classic";

/**
 * El estilo con el que sale un email automático para clientas: la plantilla propia del email (Automation.templateId)
 * o, si no tiene, la general de Automatizaciones (Creator.autoEmailTemplateId). null = la de siempre (noche dorada).
 * Si su plantilla ya no existe, vale la general; si tampoco, la de siempre.
 */
export async function automaticTheme(creatorId: string, own: string | null | undefined, general: string | null | undefined): Promise<EmailStyle | null> {
  if (own === CLASSIC_TEMPLATE) return null;
  for (const id of [own, general]) {
    if (!id) continue;
    const t = await prisma.newsletterTemplate.findFirst({ where: { id, creatorId }, select: { design: true } });
    if (t) return readDesign(t.design)?.style ?? DEFAULT_EMAIL_STYLE;
  }
  return null;
}
