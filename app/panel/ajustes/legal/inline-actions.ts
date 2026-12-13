"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCreator } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LEGAL_COUNTRIES, LEGAL_EMPTY_MARKS, legalTitularLine, LEGAL_TITULAR_FALLBACK, normalizeTaxId, validatePostalCode, validateTaxId } from "@/lib/legal";
import { legalIdentityOf } from "@/lib/legal-snapshot";
import { replaceLegalBlock } from "@/lib/legal-templates";
import { isOwnLegalKey, OWN_LEGAL_FIELD, ownLegalSources } from "@/lib/legal-own";

/**
 * Mi página › Aviso legal: lo escrito encima de la página legal (components/legal-text.tsx y app/[username]/legal).
 * Se publica al momento. `reload`: la vista se vuelve a cargar (cambió el orden de los trozos o algo que sale en otro
 * sitio de la página, como su nombre en el formulario de desistimiento).
 */
type Result = { ok: true; reload: boolean } | { ok: false; error: string; reload?: boolean };

const MAX_DOC_LENGTH = 20_000;

const done = async (username: string): Promise<void> => {
  revalidatePath("/panel/ajustes/legal");
  revalidatePath(`/${username}`, "layout");
};

/** Un trozo de un texto legal («terms:5» = el sexto trozo de las condiciones; «withdrawal:all» = el formulario entero). */
export async function saveLegalBlock(target: string, orig: string, value: string): Promise<Result> {
  const { creator: session } = await requireCreator();
  const [key, where] = target.split(":");
  if (!isOwnLegalKey(key) || typeof value !== "string" || typeof orig !== "string") return { ok: false, error: "Texto no válido" };
  const creator = await prisma.creator.findUniqueOrThrow({ where: { id: session.id } });
  const { template, current } = await ownLegalSources(creator);
  // Su nombre, dirección y email se ven escritos, pero en el texto son {titular} (así se cambian solos).
  const titular = legalTitularLine(legalIdentityOf(creator)) || LEGAL_TITULAR_FALLBACK;
  const unfill = (s: string) => s.split(titular).join("{titular}");
  let next: string | null;
  if (where === "all") {
    next = unfill(value).replace(/\r\n/g, "\n").replace(/ /g, " ").replace(/\n{3,}/g, "\n\n").trim();
  } else {
    next = replaceLegalBlock(current[key], unfill(orig), unfill(value), Number(where) || 0);
    if (next === null) return { ok: false, error: "Ese texto ya había cambiado: ahora se ve el de verdad. Vuelve a escribirlo.", reload: true };
  }
  if (!next) return { ok: false, error: "Este texto no puede quedar vacío. Para volver a la plantilla, ve a «Tus datos legales».", reload: true };
  if (next.length > MAX_DOC_LENGTH) return { ok: false, error: "El texto es demasiado largo (máximo 20.000 caracteres)" };
  await prisma.creator.update({
    where: { id: creator.id },
    data: { [OWN_LEGAL_FIELD[key]]: next === template[key].trim() ? null : next },
  });
  await done(creator.username);
  const reload = where === "all" ? false : !value.trim() || value.includes("\n") || /^(## |•)/.test(value.trim());
  return { ok: true, reload };
}

const FIELD_RULES = {
  legalName: z.string().trim().min(3, "Escribe tu nombre fiscal completo").max(120, "Escribe tu nombre fiscal completo"),
  legalAddress: z.string().trim().min(5, "Escribe tu dirección").max(160, "Escribe tu dirección"),
  legalCity: z.string().trim().min(2, "Escribe la ciudad").max(80, "Escribe la ciudad"),
  legalEmail: z.string().trim().toLowerCase().email("Email no válido"),
  legalRegistry: z.string().trim().max(300, "Los datos registrales son demasiado largos"),
  legalRepresentative: z.string().trim().max(120, "El nombre de quien representa a la empresa es demasiado largo"),
  legalEuRep: z.string().trim().max(300, "Los datos del representante en la UE son demasiado largos"),
} as const;
const OPTIONAL = new Set(["legalRegistry", "legalRepresentative", "legalEuRep"]);
const FIELDS = new Set([...Object.keys(FIELD_RULES), "legalTaxId", "legalPostalCode", "legalCountry"]);

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Un dato del aviso legal escrito encima (su nombre, NIF, dirección…). */
export async function saveLegalField(field: string, value: string): Promise<Result> {
  const { creator: session } = await requireCreator();
  if (!FIELDS.has(field) || typeof value !== "string") return { ok: false, error: "Dato no válido" };
  const creator = await prisma.creator.findUniqueOrThrow({ where: { id: session.id } });
  // El texto gris de un dato vacío no cuenta como escrito.
  const v = LEGAL_EMPTY_MARKS.includes(value.trim()) ? "" : value.replace(/ /g, " ").trim();
  const country = creator.legalCountry ?? "";
  let save: string | null;
  if (field === "legalTaxId") {
    const error = validateTaxId(country || "ES", creator.legalEntityType ?? "INDIVIDUAL", v);
    if (error) return { ok: false, error, reload: true };
    save = normalizeTaxId(v);
  } else if (field === "legalPostalCode") {
    const error = validatePostalCode(country || "ES", v);
    if (error) return { ok: false, error, reload: true };
    save = v.toUpperCase();
  } else if (field === "legalCountry") {
    // Su nombre (España, Alemania…) o su código de dos letras (GR, CH…).
    const hit = LEGAL_COUNTRIES.find(([code, name]) => plain(name) === plain(v) || code === v.toUpperCase());
    const code = hit?.[0] ?? (/^[a-z]{2}$/i.test(v) ? v.toUpperCase() : null);
    if (!code) return { ok: false, error: `Escribe uno de estos países: ${LEGAL_COUNTRIES.map(([, n]) => n).join(", ")}; u otro con su código de dos letras (p. ej. GR).`, reload: true };
    save = code;
  } else {
    const parsed = FIELD_RULES[field as keyof typeof FIELD_RULES].safeParse(v);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, reload: true };
    save = parsed.data || null;
    if (!save && !OPTIONAL.has(field)) return { ok: false, error: "Este dato no puede quedar vacío", reload: true };
  }
  await prisma.creator.update({ where: { id: creator.id }, data: { [field]: save } });
  await done(creator.username);
  return { ok: true, reload: true };
}

/** Persona física ↔ empresa (lo que dice la primera fila del aviso legal). */
export async function toggleLegalEntity(): Promise<Result> {
  const { creator: session } = await requireCreator();
  const creator = await prisma.creator.findUniqueOrThrow({ where: { id: session.id }, select: { id: true, username: true, legalEntityType: true } });
  await prisma.creator.update({ where: { id: creator.id }, data: { legalEntityType: creator.legalEntityType === "COMPANY" ? "INDIVIDUAL" : "COMPANY" } });
  await done(creator.username);
  return { ok: true, reload: true };
}
