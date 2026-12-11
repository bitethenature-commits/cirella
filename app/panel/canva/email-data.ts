import "server-only";
import { AUTOMATIONS, EDITABLE_EMAILS, visibleAutomations, type AutomationTrigger } from "@/lib/automation-catalog";
import { signupsOnly } from "@/lib/commerce";
import { DEFAULT_EMAIL_STYLE, readDesign, type EmailStyle } from "@/lib/email-blocks";
import { prisma } from "@/lib/db";
import { brandPalette, brandSocials } from "@/lib/email-starters";
import { appUrl } from "@/lib/env";
import { isPersonalMode } from "@/lib/site-mode";
import { tenantDb } from "@/lib/tenant";

/** La clave de un email en «Mis páginas» (empieza por «_»: ninguna página suya puede llamarse así). */
export const EMAIL_PAGE_PREFIX = "_email-";

/** Los emails automáticos que se escriben a su manera, para «Mis páginas» (solo la web personal: allí se envían). */
export function emailPages(): { key: string; label: string }[] {
  if (!isPersonalMode()) return [];
  return visibleAutomations(true, !signupsOnly())
    .filter((t) => EDITABLE_EMAILS[t])
    .map((t) => ({ key: `${EMAIL_PAGE_PREFIX}${t}`, label: AUTOMATIONS[t].label }));
}

type CreatorRow = { id: string; displayName: string; pageDraft: unknown };

/**
 * Lo que necesita el editor de un email automático (su asunto, sus bloques y los colores de su web). Sin su versión,
 * empieza con el email original escrito con bloques (o con su mensaje de antes). Lo usan su página en Newsletter y Mi página.
 */
export async function automaticEmailProps(creator: CreatorRow, trigger: string) {
  const meta = EDITABLE_EMAILS[trigger as AutomationTrigger];
  if (!meta) return null;
  const t = trigger as AutomationTrigger;
  // Las que no salen en esta web (p. ej. las de las sesiones en la web personal) no se escriben.
  if (!visibleAutomations(isPersonalMode(), !signupsOnly()).includes(t)) return null;
  const db = tenantDb(creator.id);
  const [row, templates, owner] = await Promise.all([
    db.automation.findFirst({ where: { trigger: t } }),
    db.newsletterTemplate.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, design: true } }),
    prisma.creator.findUniqueOrThrow({ where: { id: creator.id }, select: { autoEmailTemplateId: true } }),
  ]);
  const design = readDesign(row?.design);
  const start =
    design ??
    (row?.message && t === "ABANDONED_CHECKOUT"
      ? { v: 1 as const, blocks: [...meta.original().blocks.filter((b) => b.t === "title"), { id: "texto", t: "text" as const, body: row.message }] }
      : meta.original());
  return {
    label: AUTOMATIONS[t].label,
    description: AUTOMATIONS[t].description,
    editor: {
      trigger: t,
      custom: !!design || !!row?.subject,
      subject: row?.subject ?? "",
      defaultSubject: meta.subject,
      design: start,
      vars: meta.vars,
      mode: meta.mode,
      fixed: meta.fixed,
      palette: brandPalette(creator.pageDraft, creator.displayName),
      socials: brandSocials(creator.pageDraft, creator.displayName),
      siteUrl: `${appUrl()}/`,
      brand: creator.displayName,
      // Las plantillas de su newsletter (con su estilo, para ver el email con la elegida), la propia y la general.
      templates: templates.map((x): { id: string; name: string; style: EmailStyle } => ({ id: x.id, name: x.name, style: readDesign(x.design)?.style ?? DEFAULT_EMAIL_STYLE })),
      template: row?.templateId ?? null,
      general: owner.autoEmailTemplateId,
    },
  };
}
