"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCreator } from "@/lib/auth";
import { deleteBookingHard, deleteOrderHard } from "@/lib/hard-delete";
import { confirmRequest, declineRequest, reopenRequest, RequestError } from "@/lib/requests";

/**
 * Vuelta segura: a la página de Clientes (su pestaña) o a la ficha de una persona, o a una reserva;
 * si no, a «Nuevas». Con el aviso (ok o error).
 */
const back = (form: FormData, q: Record<string, string>, fallback = "/panel/clientes"): never => {
  const raw = String(form.get("back") ?? "");
  const safe = (raw.startsWith("/panel/clientes") || raw.startsWith("/panel/solicitudes/reserva/")) && !raw.startsWith("//") ? raw : fallback;
  const url = new URL(safe, "http://x");
  for (const k of ["ok", "error"]) url.searchParams.delete(k);
  for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
  redirect(`${url.pathname}${url.search}`);
};

function refresh() {
  for (const p of ["/panel/clientes", "/panel/ventas"]) revalidatePath(p);
  revalidatePath("/panel", "layout");
}

async function run(fn: (creatorId: string, orderId: string) => Promise<string>, form: FormData) {
  const { creator } = await requireCreator();
  const orderId = String(form.get("orderId") ?? "");
  let ok: string;
  try {
    ok = await fn(creator.id, orderId);
  } catch (e) {
    if (e instanceof RequestError) back(form, { error: e.message });
    throw e;
  }
  refresh();
  back(form, { ok });
}

export async function confirmRequestAction(form: FormData) {
  await run(async (creatorId, orderId) => {
    const r = await confirmRequest(creatorId, orderId);
    if (r.productType === "SESSION") return "Confirmada: tiene su plaza. Ella la ve en su área, con el enlace de la videollamada.";
    return "Confirmada: ya tiene el acceso y le hemos enviado el email para entrar.";
  }, form);
}

export async function declineRequestAction(form: FormData) {
  await run(async (creatorId, orderId) => {
    await declineRequest(creatorId, orderId);
    return "Solicitud descartada.";
  }, form);
}

export async function reopenRequestAction(form: FormData) {
  await run(async (creatorId, orderId) => {
    await reopenRequest(creatorId, orderId);
    return "Solicitud recuperada.";
  }, form);
}

/** «Borrar» una solicitud: se va con su plaza y su acceso. No se puede deshacer. */
export async function deleteRequestAction(form: FormData) {
  const { creator } = await requireCreator();
  await deleteOrderHard(creator.id, String(form.get("id") ?? ""));
  refresh();
  back(form, { ok: "Borrada." });
}

/** «Borrar» una plaza (con su venta, si la tiene): vuelve a quedar libre. No se puede deshacer. */
export async function deleteBookingAction(form: FormData) {
  const { creator } = await requireCreator();
  await deleteBookingHard(creator.id, String(form.get("id") ?? ""));
  refresh();
  // Desde la propia reserva no se puede volver a ella (ya no existe): a Clientes.
  const raw = String(form.get("back") ?? "");
  if (raw.startsWith("/panel/solicitudes/reserva/")) form.set("back", "/panel/clientes");
  back(form, { ok: "Reserva borrada." }, "/panel/clientes");
}
