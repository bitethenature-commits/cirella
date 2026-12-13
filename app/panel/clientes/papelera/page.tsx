import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Trash2, Undo2 } from "lucide-react";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { DeleteButton } from "@/components/ui/delete-button";
import { Flash } from "@/components/ui/flash";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DECLINED } from "@/lib/requests";
import type { TrashData, TrashKind } from "@/lib/trash";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";
import { Badge, PersonDot } from "../../ui";
import { ago, ANSWERED_INCLUDE, AnsweredRow } from "../solicitudes";
import { emptyTrashAction, purgeTrashAction, restoreTrashAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("Papelera") };
}

const HERE = "/panel/clientes/papelera";

const KIND_LABEL: Record<TrashKind, string> = {
  persona: "Persona",
  newsletter: "Newsletter",
  solicitud: "Solicitud",
  venta: "Venta",
  reserva: "Reserva",
  mensaje: "Mensaje",
};

/** Lo que había dentro de una persona borrada, contado con lo guardado. */
function inside(data: TrashData): string[] {
  const orders = data.order ?? [];
  const requests = orders.filter((o) => o.status === "REQUESTED" || o.status === "DECLINED").length;
  const sales = orders.length - requests;
  const loose = (data.booking ?? []).filter((b) => !b.orderId || !orders.some((o) => o.id === b.orderId)).length;
  const subs = (data.subscription ?? []).length;
  const msgs = (data.contactMessage ?? []).length;
  const out: string[] = [];
  if (requests) out.push(`${requests} ${requests === 1 ? "solicitud" : "solicitudes"}`);
  if (sales) out.push(`${sales} ${sales === 1 ? "compra o acceso" : "compras o accesos"}`);
  if (loose) out.push(`${loose} ${loose === 1 ? "plaza" : "plazas"}`);
  if (subs) out.push(`${subs} ${subs === 1 ? "membresía" : "membresías"}`);
  if (msgs) out.push(`${msgs} ${msgs === 1 ? "mensaje" : "mensajes"}`);
  return out;
}

/**
 * Papelera de Personas: arriba, las solicitudes descartadas (se recuperan y vuelven a «Solicitudes»); debajo, lo
 * borrado (personas, solicitudes, ventas, reservas y gente de la newsletter), que se guarda tal cual estaba hasta
 * vaciar la papelera (lib/trash.ts).
 */
export default async function TrashPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const { creator } = await requireCreator();
  const [declined, items] = await Promise.all([
    prisma.order.findMany({ where: { creatorId: creator.id, status: DECLINED }, orderBy: { createdAt: "desc" }, include: ANSWERED_INCLUDE }),
    prisma.trashItem.findMany({ where: { creatorId: creator.id }, orderBy: { deletedAt: "desc" } }),
  ]);

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/panel/clientes" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" />{" "}<Tr s={"Personas"} /></Link>
      <h1 className="mt-3 flex items-center gap-2.5 font-serif text-[2rem] font-semibold leading-tight">
        <Trash2 className="h-6 w-6 text-muted" strokeWidth={1.6} />{" "}<Tr s={"Papelera"} /></h1>
      <p className="mt-1 text-sm text-muted"><Tr s={"Lo que descartas o borras en Personas. Desde aquí lo recuperas tal como estaba, con sus accesos y sus plazas. Lo borrado se queda aquí hasta que vacíes la papelera."} /></p>
      <Flash ok={sp.ok} error={sp.error} />

      <section className="mt-8" aria-labelledby="descartadas">
        <h2 id="descartadas" className="mb-3 flex items-center gap-2 font-serif text-[1.4rem] font-semibold">
          <Tr s={"Descartadas"} />
          {declined.length > 0 && <span className="rounded-full bg-line px-2.5 py-0.5 font-sans text-xs font-semibold text-muted">{declined.length}</span>}
        </h2>
        {declined.length ? (
          <ul className="card divide-y divide-line">
            {declined.map((o) => (
              <AnsweredRow key={o.id} o={o} back={HERE} />
            ))}
          </ul>
        ) : (
          <p className="card p-5 text-sm text-muted"><Tr s={"No hay solicitudes descartadas."} /></p>
        )}
        {declined.length > 0 && <p className="mt-2 text-xs text-muted"><Tr s={"Al recuperar una, vuelve a «Solicitudes» para contestarla."} /></p>}
      </section>

      <section className="mt-10" aria-labelledby="borradas">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 id="borradas" className="flex items-center gap-2 font-serif text-[1.4rem] font-semibold">
            <Tr s={"Borradas"} />
            {items.length > 0 && <span className="rounded-full bg-line px-2.5 py-0.5 font-sans text-xs font-semibold text-muted">{items.length}</span>}
          </h2>
          {items.length > 0 && (
            <ConfirmForm action={emptyTrashAction} message={`¿Vaciar la papelera? ${items.length === 1 ? "Lo que hay se borra" : `Las ${items.length} cosas que hay se borran`} para siempre y ya no se pueden recuperar. Las descartadas no se tocan.`} className="ml-auto">
              <button className="btn btn-ghost btn-sm text-[#B4473C]">
                <Trash2 className="h-3.5 w-3.5" />{" "}<Tr s={"Vaciar la papelera"} /></button>
            </ConfirmForm>
          )}
        </div>
        {items.length ? (
          <ul className="card divide-y divide-line">
            {items.map((it) => {
              const kind = it.kind as TrashKind;
              const extra = kind === "persona" ? inside(it.data as TrashData) : [];
              return (
                <li key={it.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm" data-trash-item={it.kind}>
                  <PersonDot name={it.title} email={it.email ?? it.title} className="h-9 w-9 text-sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      <Tr s={it.title} />
                      {it.detail && (
                        <>
                          {" · "}
                          <span className="text-muted"><Tr s={it.detail} /></span>
                        </>
                      )}
                    </p>
                    <p className="text-xs text-muted">
                      <Tr s={"Borrada el"} />{" "}{ago(it.deletedAt)}
                      {it.email && it.email !== it.title && <> · <Tr s={it.email} /></>}
                      {extra.length > 0 && <> · <Tr s={"tenía"} />{" "}{extra.join(", ")}</>}
                    </p>
                  </div>
                  <Badge><Tr s={KIND_LABEL[kind] ?? it.kind} /></Badge>
                  <form action={restoreTrashAction}>
                    <input type="hidden" name="id" value={it.id} />
                    <button className="btn btn-ghost btn-sm">
                      <Undo2 className="h-3.5 w-3.5" />{" "}<Tr s={"Recuperar"} /></button>
                  </form>
                  <DeleteButton
                    action={purgeTrashAction}
                    id={it.id}
                    what={it.title}
                    label="Borrar para siempre"
                    message={`¿Borrar para siempre ${kind === "persona" ? `a ${it.title}, con todo lo suyo` : kind === "newsletter" ? `a ${it.title} de tu newsletter` : `«${it.detail ?? it.title}» de ${it.title}`}? Ya no se podrá recuperar.`}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="card p-5 text-sm text-muted"><Tr s={"La papelera está vacía. Lo que borres en Personas vendrá aquí, por si te equivocas."} /></p>
        )}
      </section>
    </div>
  );
}
