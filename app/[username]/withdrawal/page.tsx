import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreatorShell } from "@/components/creator-page/creator-shell";
import { LegalRequestForm } from "@/components/creator-page/legal-request-form";
import { getCurrentUser } from "@/lib/auth";
import { creatorLegalHref } from "@/lib/legal";
import { getPublicCreator } from "@/lib/public";
import { isPublicUsernameAllowed } from "@/lib/personal-routing";
import { ownerUsername } from "@/lib/site-mode";
import { Tr } from "@/lib/i18n/client";
import { getT } from "@/lib/i18n/server";

type Params = { username: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { username } = await params;
  const data = isPublicUsernameAllowed(username, ownerUsername()) ? await getPublicCreator(username) : null;
  const t = await getT();
  return { title: data ? `${t("Desistir del contrato")} · ${data.config.displayName}` : t("Desistir del contrato"), robots: { index: false } };
}

/**
 * «Desistir del contrato» (función de desistimiento que pide la ley desde junio de 2026, § 356a BGB): sin entrar en la
 * cuenta, sus datos, qué contrato y «Confirmar el desistimiento». Lo enlaza el pie de su web (legal-links.tsx).
 */
export default async function WithdrawalPage({ params }: { params: Promise<Params> }) {
  const { username } = await params;
  if (!isPublicUsernameAllowed(username, ownerUsername())) notFound();
  const data = await getPublicCreator(username);
  if (!data) notFound();
  const { creator, config } = data;
  const user = await getCurrentUser();
  if (!creator.published && user?.id !== creator.userId) notFound();
  return (
    <CreatorShell page="legal" username={username} config={config} allowCustom={data.allowCustom} personal={data.personal} signupsOnly={data.signupsOnly} pages={data.pages}>
      <main className="mx-auto max-w-2xl px-4 pb-12 pt-8 text-center sm:pt-12">
        <p className="cp-eyebrow"><Tr s={"Información legal"} /></p>
        <h1 className="cp-display mt-2 text-[2.4rem] leading-tight"><Tr s={"Desistir del contrato"} /></h1>
        <p className="cp-muted mx-auto mt-4 max-w-lg leading-relaxed">
          <Tr s={"Si has comprado como consumidora, puedes desistir en los 14 días siguientes a cerrar el contrato, sin dar explicaciones. Rellena esto y confirma: nos llega al momento y te enviamos una copia por email."} />
        </p>
        <LegalRequestForm kind="withdrawal" username={username} legalHref={creatorLegalHref(username, "condiciones")} />
      </main>
    </CreatorShell>
  );
}
