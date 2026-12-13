"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sendConfirmation, unsubscribe } from "@/lib/newsletter";
import { tenantDb } from "@/lib/tenant";
import { prisma } from "@/lib/db";
import { putInTrash } from "@/lib/trash";
import { requireNewsletterOwner } from "../guard";

// Su página está en /panel/newsletter/suscriptoras/[id]; la lista, en Personas (/panel/clientes).
const PATH = "/panel/newsletter/suscriptoras";
const PEOPLE = "/panel/clientes";

export async function resendConfirmationAction(form: FormData) {
  const { creator } = await requireNewsletterOwner();
  const s = await tenantDb(creator.id).subscriber.findFirst({ where: { id: String(form.get("id") ?? ""), status: "PENDING" } });
  if (s) await sendConfirmation(s.id);
  revalidatePath(PATH, "layout");
  revalidatePath(PEOPLE);
}

export async function ownerUnsubscribe(form: FormData) {
  const { creator } = await requireNewsletterOwner();
  await unsubscribe(creator.id, String(form.get("id") ?? ""), "OWNER");
  revalidatePath(PATH, "layout");
  revalidatePath(PEOPLE);
}

/**
 * «Borrar» (derecho de supresión): sale de la newsletter sin rastro, tampoco de la baja. Va a la Papelera de Personas
 * (lib/trash.ts) hasta que ella la vacíe; para que no quede nada, se borra también de allí.
 */
export async function deleteSubscriber(form: FormData) {
  const { creator } = await requireNewsletterOwner();
  const id = String(form.get("id") ?? "");
  const done = await prisma.$transaction(async (tx) => {
    const s = await tx.subscriber.findFirst({ where: { creatorId: creator.id, id } });
    if (!s) return false;
    const optIn = await tx.customer.findMany({ where: { creatorId: creator.id, email: { equals: s.email, mode: "insensitive" }, marketingOptIn: true }, select: { id: true, marketingOptInAt: true } });
    await putInTrash(tx, creator.id, {
      kind: "newsletter",
      title: s.name || s.email,
      email: s.email,
      data: { subscriber: [s as unknown as { id: string }], optIn: optIn.map((c) => ({ id: c.id, at: c.marketingOptInAt?.toISOString() ?? null })) },
    });
    await tx.customer.updateMany({ where: { id: { in: optIn.map((c) => c.id) } }, data: { marketingOptIn: false, marketingOptInAt: null } });
    await tx.subscriber.deleteMany({ where: { creatorId: creator.id, id: s.id } });
    return true;
  });
  if (!done) redirect(PEOPLE);
  revalidatePath(PATH, "layout");
  revalidatePath(PEOPLE);
  redirect(`${PEOPLE}?ok=${encodeURIComponent("Borrada de tu newsletter. Está en la Papelera por si te equivocas.")}`);
}

/** Ficha: el nombre. El email no se cambia (es la prueba del consentimiento). */
export async function updateSubscriber(form: FormData) {
  const { creator } = await requireNewsletterOwner();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 80) || null;
  await tenantDb(creator.id).subscriber.updateMany({ where: { id }, data: { name } });
  revalidatePath(PATH, "layout");
  revalidatePath(PEOPLE);
}
