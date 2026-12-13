import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink, FileText, Scale } from "lucide-react";
import { LegalIdentityStatus } from "@/components/panel/legal-status";
import { Flash } from "@/components/ui/flash";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { creatorLegalHref, LEGAL_TEMPLATE_VERSION } from "@/lib/legal";
import { legalIdentityOf } from "@/lib/legal-snapshot";
import { currentLegalKind } from "@/lib/commerce";
import { ownLegalSources, OWN_LEGAL_FIELD, type OwnLegalKey } from "@/lib/legal-own";
import { isPersonalMode } from "@/lib/site-mode";
import { PageHeader } from "../../ui";
import { saveLegalIdentityForm } from "./actions";
import { LegalDocsEditor } from "./legal-docs-editor";
import { LegalIdentityFields } from "./legal-identity-fields";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Datos legales") };
}

export default async function LegalSettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const t = await getT();
  const { creator: session, user } = await requireCreator();
  const sp = await searchParams;
  // Se lee la fila actual: la de la sesión puede ser anterior al último guardado.
  const creator = await prisma.creator.findUniqueOrThrow({ where: { id: session.id } });
  // Modo personal sin cobros: aquí no se vende nada; solo aviso legal y privacidad (con su propia
  // plantilla). Si cobra, sus condiciones de venta (sin plataforma) además.
  const kind = currentLegalKind();
  const personal = isPersonalMode();
  const { current } = await ownLegalSources(creator);
  // Los textos que tiene su página legal, en su orden (los mismos que se escriben encima en Mi página › Aviso legal).
  const only: OwnLegalKey[] =
    kind === "personal"
      ? ["terms", "withdrawal", "privacy", "cookies", "others"]
      : kind === "personal-sales"
        ? ["terms", "refunds", "withdrawal", "privacy", "cookies", "others"]
        : ["terms", "refunds", "withdrawal", "privacy"];
  const custom = Object.fromEntries(Object.entries(OWN_LEGAL_FIELD).map(([k, f]) => [k, creator[f] !== null])) as Record<OwnLegalKey, boolean>;

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/panel/ajustes" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" />{" "}<Tr s={"Ajustes"} /></Link>
      <PageHeader
        title={t("Datos legales")}
        subtitle={
          personal
            ? t("La ley obliga a identificar a la titular de una web con actividad profesional: tu nombre, NIF, dirección y email salen en tu aviso legal.")
            : t("La ley obliga a mostrar quién vende en tu página y en cada compra. Sin estos datos no se pueden activar los cobros.")
        }
        actions={
          <a href={creatorLegalHref(creator.username)} target="_blank" rel="noopener" className="btn btn-outline btn-sm"><Tr s={"Ver mi página legal"} />{" "}<ExternalLink className="h-3.5 w-3.5" />
          </a>
        }
      />
      <Flash ok={sp.ok} error={sp.error} />

      <form action={saveLegalIdentityForm} className="card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold"><Scale className="h-4 w-4" /> {personal ? t("Titular de la web") : t("Quién vende")}</h2>
          <LegalIdentityStatus creator={creator} />
        </div>
        <LegalIdentityFields defaults={legalIdentityOf(creator)} contactFallback={creator.contactEmail ?? user.email} />
        <SubmitButton pendingLabel={t("Guardando…")}><Tr s={"Guardar datos legales"} /></SubmitButton>
      </form>

      <section className="card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4" /> {t("Tus textos legales")}</h2>
          <p className="mt-1 text-sm text-muted">
            {kind === "personal"
              ? t("Partimos de plantillas pensadas para clientas de la Unión Europea. Puedes adaptarlas aquí o escribiendo encima en Mi página › Aviso legal. Lo que escribas es responsabilidad tuya.")
              : t("Partimos de plantillas pensadas para España. Puedes adaptarlas. Lo que escribas aquí es responsabilidad tuya.")}
          </p>
          <p role="note" className="mt-3 rounded-xl border border-gold bg-gold-soft px-3 py-2 text-sm text-ink">
            <strong><Tr s={"Borrador: revísalo con tu asesoría"} /></strong>{" "}<Tr s={"antes de vender. Plantillas versión"} />{" "}<Tr s={LEGAL_TEMPLATE_VERSION} />
            {kind !== "personal"
              ? t(" (incluyen la renuncia obligatoria al desistimiento en lo digital, las sesiones a partir del día 15, los talleres sin desistimiento y el reembolso proporcional de las membresías)")
              : t(" (tu página legal enseña también las condiciones y devoluciones de lo que se paga en otra web: membresía mensual sin devolución, cursos y contenido digital sin desistimiento al empezar, y lecturas y sesiones con reembolso hasta 3 días antes)")}.
          </p>
        </div>
        <LegalDocsEditor docs={current} custom={custom} only={only} titles={kind === "personal" ? { terms: "Condiciones y devoluciones" } : {}} />
      </section>
    </div>
  );
}
