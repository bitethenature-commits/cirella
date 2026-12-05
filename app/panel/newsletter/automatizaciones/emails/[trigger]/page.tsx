import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { automaticEmailProps } from "@/app/panel/canva/email-data";
import { PageHeader } from "../../../../ui";
import { requireNewsletterOwner } from "../../../guard";
import { AutomaticEmailEditor } from "./editor";
import { Tr } from "@/lib/i18n/client-panel";

export const dynamic = "force-dynamic";

/** Un email automático, escrito encima (también se abre desde Mi página, en su grupo «Emails»). */
export default async function AutomaticEmailPage({ params }: { params: Promise<{ trigger: string }> }) {
  const { trigger } = await params;
  const { creator } = await requireNewsletterOwner();
  const props = await automaticEmailProps(creator, trigger);
  if (!props) notFound();
  return (
    <div>
      <Link href="/panel/newsletter/automatizaciones" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" />{" "}<Tr s={"Automatizaciones"} /></Link>
      <PageHeader title={props.label} subtitle={props.description} />
      <AutomaticEmailEditor {...props.editor} />
    </div>
  );
}
