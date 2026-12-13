"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { putInTrash } from "@/lib/trash";

/** Las cartas de «Escríbeme» en Personas › Mensajes (y en la ficha): leída, nueva otra vez y borrar (a la Papelera). */

/** Vuelve a donde estaba (Personas o la ficha), nunca fuera de Personas. */
function back(form: FormData, q: Record<string, string> = {}): never {
  const to = String(form.get("back") ?? "");
  const base = to.startsWith("/panel/clientes") ? to.split("#")[0].split("?")[0] : "/panel/clientes";
  const qs = new URLSearchParams(q).toString();
  redirect(`${base}${qs ? `?${qs}` : ""}#mensajes`);
}

function refresh() {
  revalidatePath("/panel/clientes", "layout");
  revalidatePath("/panel", "layout");
}

/** Leída (sale de las nuevas) o, con `nueva`, otra vez nueva. */
export async function markMessageAction(form: FormData) {
  const { creator } = await requireCreator();
  const id = String(form.get("id") ?? "");
  const unread = form.get("nueva") === "1";
  await prisma.contactMessage.updateMany({ where: { creatorId: creator.id, id }, data: { readAt: unread ? null : new Date() } });
  refresh();
  back(form);
}

/** Borrar: va a la Papelera de Personas, de donde se puede recuperar. */
export async function deleteMessageAction(form: FormData) {
  const { creator } = await requireCreator();
  const id = String(form.get("id") ?? "");
  await prisma.$transaction(async (tx) => {
    const m = await tx.contactMessage.findFirst({ where: { creatorId: creator.id, id } });
    if (!m) return;
    await putInTrash(tx, creator.id, {
      kind: "mensaje",
      title: m.name,
      email: m.email,
      detail: m.page ? `Mensaje desde ${m.page}` : "Mensaje",
      data: { contactMessage: [m as unknown as { id: string }] },
    });
    await tx.contactMessage.delete({ where: { id: m.id } });
  });
  refresh();
  back(form, { ok: "Mensaje borrado. Está en la Papelera por si te equivocas." });
}
