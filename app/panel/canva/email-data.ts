import "server-only";
import { AUTOMATIONS, EDITABLE_EMAILS, visibleAutomations, type AutomationTrigger } from "@/lib/automation-catalog";
import { signupsOnly } from "@/lib/commerce";
import { readDesign } from "@/lib/email-blocks";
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
  const row = await tenantDb(creator.id).automation.findFirst({ where: { trigger: t } });
  const design = readDesign(row?.design);
  const start =
    design ??
    (row?.message && (t === "WELCOME" || t === "ABANDONED_CHECKOUT")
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
    },
  };
}
