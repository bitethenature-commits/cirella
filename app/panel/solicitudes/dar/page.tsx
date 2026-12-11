import type { Metadata } from "next";
import Link from "next/link";
import { peopleLabel } from "@/lib/site-mode";
import { ArrowLeft } from "lucide-react";
import { requireCreator } from "@/lib/auth";
import { isContactOnly } from "@/lib/contact-only";
import { tenantDb } from "@/lib/tenant";
import { PageHeader } from "../../ui";
import { GiveAccessForm, type GiveProduct } from "./give-access-form";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Dar acceso") };
}

/**
 * De dónde se abre «Dar acceso»: desde Personas, cualquier producto; desde Membresía (Miembros), solo sus membresías;
 * desde Círculos de la Luna, solo la suscripción de los círculos.
 */
const FROM = {
  membresia: { back: "/panel/comunidad?tab=miembros", label: "Membresía", title: "Dar acceso a la membresía", subtitle: "Para quien te ha pagado por otra vía o a quien se la regalas. Elige cuál y escribe su email: le llega el enlace para entrar.", members: "En Membresía › Miembros ves la cuenta atrás y renuevas con el tick verde cuando pague." },
  circulos: { back: "/panel/circulos#miembros", label: "Círculos de la Luna", title: "Dar acceso a la suscripción", subtitle: "Para quien te ha pagado por otra vía o a quien se la regalas. Escribe su email: le llega el enlace para entrar.", members: "En Círculos de la Luna › Quién tiene la suscripción ves la cuenta atrás y renuevas con el tick verde cuando pague." },
} as const;

/**
 * «Dar acceso»: a quien haya hablado contigo directamente, sin solicitud previa. Las lecturas y sesiones 1:1 no salen:
 * van por email, fuera de la web (lib/contact-only.ts).
 */
export default async function GiveAccessPage({ searchParams }: { searchParams: Promise<{ email?: string; para?: string; producto?: string }> }) {
  const t = await getT();
  const { creator } = await requireCreator();
  const sp = await searchParams;
  const from = sp.para === "membresia" || sp.para === "circulos" ? FROM[sp.para] : null;
  const db = tenantDb(creator.id);
  const [products, customers] = await Promise.all([
    db.product.findMany({
      where: {
        status: { not: "ARCHIVED" },
        ...(sp.para === "membresia" ? { type: "MEMBERSHIP", moonCircle: false } : sp.para === "circulos" ? { type: "MEMBERSHIP", moonCircle: true } : {}),
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true, type: true, deliveryMode: true, status: true, billingInterval: true, groupSession: true },
    }),
    db.customer.findMany({ orderBy: { lastPurchaseAt: { sort: "desc", nulls: "last" } }, take: 300, select: { name: true, email: true } }),
  ]);
  const list: GiveProduct[] = products.filter((p) => !isContactOnly(p)).map((p) => ({
    id: p.id,
    title: p.title,
    published: p.status === "PUBLISHED",
    billingInterval: p.billingInterval,
    kind:
      p.type === "COURSE"
        ? "course"
        : p.type === "MEMBERSHIP"
          ? "membership"
          : p.type === "SESSION"
            ? "session"
            : "digital",
  }));
  return (
    <div className="max-w-3xl pb-28">
      <Link href={from?.back ?? "/panel/clientes"} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> {from ? <Tr s={from.label} /> : peopleLabel()}
      </Link>
      <PageHeader title={t(from?.title ?? "Dar acceso")} subtitle={t(from?.subtitle ?? "A cualquiera que haya hablado contigo, sin formulario. Elige qué le das y escribe su email: le llega el enlace para entrar.")} />
      {list.length === 0 && from ? (
        <p className="card p-5 text-sm text-muted">{sp.para === "circulos" ? <Tr s={"Primero crea la suscripción en Círculos de la Luna."} /> : <Tr s={"Primero crea una membresía en Membresía."} />}</p>
      ) : list.length === 0 ? (
        <p className="card p-5 text-sm text-muted"><Tr s={"Primero crea algún producto en"} />{" "}<Link href="/panel/cursos" className="underline"><Tr s={"Cursos"} /></Link>.
        </p>
      ) : (
        <GiveAccessForm products={list} customers={customers.map((c) => ({ name: c.name ?? "", email: c.email }))} timeZone={creator.timezone} initialEmail={sp.email} initialProductId={sp.producto} membersNote={from?.members} />
      )}
    </div>
  );
}
