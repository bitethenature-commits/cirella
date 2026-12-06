import { PageHeader } from "../../ui";
import { requireNewsletterOwner } from "../guard";
import { NewsletterTabs } from "../tabs";
import { AutomaticEmails } from "../../automatizaciones/automatic-emails";
import { getT } from "@/lib/i18n/server";
import { tenantDb } from "@/lib/tenant";
import { TemplatePicker } from "./template-picker";
import { saveGeneralTemplate } from "./emails/actions";

export const dynamic = "force-dynamic";

/**
 * Automatizaciones de la newsletter: los emails que salen solos (recibos, accesos, recordatorios y
 * avisos para ti). Aquí se encienden, se elige cuándo salen y se escriben a tu manera.
 */
export default async function AutomationsPage() {
  const t = await getT();
  const { creator } = await requireNewsletterOwner();
  const templates = await tenantDb(creator.id).newsletterTemplate.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
  // La general, si aún existe (si se borró, salen con la de siempre).
  const general = templates.some((x) => x.id === creator.autoEmailTemplateId) ? creator.autoEmailTemplateId : null;
  return (
    <div>
      <PageHeader title={t("Automatizaciones")} subtitle={t("Los emails que salen solos, para tus clientas y para ti.")} />
      <NewsletterTabs current="/panel/newsletter/automatizaciones" />
      <div className="mb-8 max-w-xl">
        <TemplatePicker templates={templates} value={general} save={saveGeneralTemplate} />
      </div>
      <AutomaticEmails creator={creator} />
    </div>
  );
}
