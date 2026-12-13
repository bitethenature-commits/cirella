"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCreator } from "@/lib/auth";
import { purgeTrash, restoreFromTrash, RestoreError } from "@/lib/trash";

/** La Papelera de Personas (lib/trash.ts): recuperar, borrar para siempre y vaciarla. */
const HERE = "/panel/clientes/papelera";

function refresh() {
  for (const p of ["/panel/clientes", "/panel/ventas", "/panel/comunidad", "/panel/newsletter/suscriptoras", HERE]) revalidatePath(p);
  revalidatePath("/panel", "layout");
}

const go = (q: Record<string, string>): never => redirect(`${HERE}?${new URLSearchParams(q)}`);

/** Recuperar: vuelve a estar como antes de borrarla, con todo lo suyo (accesos y plazas incluidos). */
export async function restoreTrashAction(form: FormData) {
  const { creator } = await requireCreator();
  let kind: string;
  try {
    kind = (await restoreFromTrash(creator.id, String(form.get("id") ?? ""))).kind;
  } catch (e) {
    if (e instanceof RestoreError) go({ error: e.message });
    throw e;
  }
  refresh();
  go({ ok: kind === "persona" ? "Recuperada, con todo lo suyo." : kind === "newsletter" ? "Recuperada en tu newsletter." : kind === "reserva" ? "Reserva recuperada." : "Recuperada." });
}

/** Borrar para siempre una cosa de la papelera. */
export async function purgeTrashAction(form: FormData) {
  const { creator } = await requireCreator();
  await purgeTrash(creator.id, String(form.get("id") ?? "") || "_");
  refresh();
  go({ ok: "Borrada para siempre." });
}

/** Vaciar la papelera: todo lo borrado, para siempre. Las descartadas no (siguen siendo solicitudes). */
export async function emptyTrashAction() {
  const { creator } = await requireCreator();
  const n = await purgeTrash(creator.id);
  refresh();
  go({ ok: n ? "Papelera vaciada." : "La papelera ya estaba vacía." });
}
