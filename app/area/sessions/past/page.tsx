import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireBuyerFull } from "@/lib/buyer-access";
import { myCircleRecordings } from "@/lib/circle-recordings";
import { Recordings } from "../recordings";
import { Tr } from "@/lib/i18n/client";

/**
 * «Círculos anteriores»: los círculos de la luna ya celebrados que tiene (los que compró sueltos y, con la
 * membresía de los círculos, todos), con lo que se subió de cada uno (lib/circle-recordings.ts). Se llega desde
 * «Mis membresías» (debajo de los portales) y desde el email de «ya tienes la grabación».
 */
export default async function PastCircles() {
  const user = await requireBuyerFull("/area/sessions/past");
  const items = await myCircleRecordings(user.id);
  return (
    <div className="space-y-8" data-course-night>
      <h1 className="sr-only"><Tr s={"Círculos anteriores"} /></h1>
      <Link href="/area/membership" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-gold">
        <ArrowLeft className="h-4 w-4" />{" "}<Tr s={"Mis membresías"} /></Link>
      <Recordings items={items} />
    </div>
  );
}
