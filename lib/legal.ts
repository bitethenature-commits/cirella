/**
 * Reglas legales de la venta online (LSSI art. 10, TRLGDCU arts. 97-108, RGPD art. 7).
 *
 * Funciones puras: sin BD ni servidor, para poder usarlas en componentes cliente y en las pruebas
 * unitarias. Los textos de las casillas son borradores: deben revisarse con una asesoría antes de
 * lanzar (ver README, «Cumplimiento legal»).
 */

import { normalizeDeliveryMode } from "./delivery";
import { isWorkshopProduct } from "./withdrawal";

/** Versión de las plantillas de textos legales de las creadoras (lib/legal-templates.ts). */
export const LEGAL_TEMPLATE_VERSION = "2026-12b";
/** Versión de los Términos del servicio de la plataforma que aceptan las creadoras. */
export const PLATFORM_TERMS_VERSION = "2026-10-15";
/** La clienta puede cambiar la fecha de una sesión gratis hasta estas horas antes. */
export const SESSION_CHANGE_NOTICE_HOURS = 24;

export type LegalEntityType = "INDIVIDUAL" | "COMPANY";

export type LegalIdentity = {
  legalEntityType: string;
  legalName: string | null;
  legalTaxId: string | null;
  legalAddress: string | null;
  legalPostalCode: string | null;
  legalCity: string | null;
  legalCountry: string;
  legalEmail: string | null;
  legalRegistry: string | null;
  /** Quien representa a la empresa (Impressum: «Vertreten durch»). Opcional; solo en empresas. */
  legalRepresentative?: string | null;
  /** Representante en la UE (art. 27 RGPD), nombre y dirección: si la titular no tiene sede en la Unión. Opcional. */
  legalEuRep?: string | null;
};

/** Datos sin los que no se puede vender (el registro o colegio profesional es opcional). */
export const LEGAL_REQUIRED_FIELDS: (keyof LegalIdentity)[] = [
  "legalName",
  "legalTaxId",
  "legalAddress",
  "legalPostalCode",
  "legalCity",
  "legalCountry",
  "legalEmail",
];

export const LEGAL_FIELD_LABEL: Record<keyof LegalIdentity, string> = {
  legalEntityType: "tipo",
  legalName: "nombre fiscal",
  legalTaxId: "NIF",
  legalAddress: "dirección",
  legalPostalCode: "código postal",
  legalCity: "ciudad",
  legalCountry: "país",
  legalEmail: "email de contacto",
  legalRegistry: "datos registrales",
  legalRepresentative: "representante legal",
  legalEuRep: "representante en la UE",
};

/** Países del desplegable de los datos legales (el resto, «Otro» con su código). */
export const LEGAL_COUNTRIES: [code: string, name: string][] = [
  ["ES", "España"], ["PT", "Portugal"], ["FR", "Francia"], ["IT", "Italia"], ["DE", "Alemania"], ["IE", "Irlanda"],
  ["NL", "Países Bajos"], ["BE", "Bélgica"], ["AT", "Austria"], ["AD", "Andorra"], ["MX", "México"], ["AR", "Argentina"],
  ["CO", "Colombia"], ["CL", "Chile"], ["US", "Estados Unidos"], ["GB", "Reino Unido"],
];

export function countryName(code: string) {
  return LEGAL_COUNTRIES.find(([c]) => c === code)?.[1] ?? code;
}

export function legalIdentityMissing(c: Partial<LegalIdentity>): (keyof LegalIdentity)[] {
  return LEGAL_REQUIRED_FIELDS.filter((k) => !String(c[k] ?? "").trim());
}

/** ¿Puede vender? Sin identidad completa no se cobra (checkout, alta de la cuenta de cobro). */
export function legalIdentityComplete(c: Partial<LegalIdentity>): boolean {
  return legalIdentityMissing(c).length === 0;
}

/** Mayúsculas, sin espacios, puntos ni guiones: « 12.345.678-z » → «12345678Z». */
export function normalizeTaxId(v: string): string {
  return v.toUpperCase().replace(/[\s.-]/g, "");
}

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const NIF_RE = /^\d{8}[A-Z]$/;
const NIE_RE = /^[XYZ]\d{7}[A-Z]$/;
const CIF_RE = /^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/;

function dniLetterOk(digits: string, letter: string) {
  return DNI_LETTERS[Number(digits) % 23] === letter;
}

function cifOk(cif: string) {
  const type = cif[0];
  const digits = cif.slice(1, 8);
  const control = cif[8];
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const n = Number(digits[i]);
    // Posiciones impares (1.ª, 3.ª…): se doblan y se suman sus cifras; las pares, tal cual.
    if (i % 2 === 0) sum += Math.floor((n * 2) / 10) + ((n * 2) % 10);
    else sum += n;
  }
  const digit = (10 - (sum % 10)) % 10;
  const letter = "JABCDEFGHI"[digit];
  if ("PQRSNW".includes(type)) return control === letter;
  if ("ABEH".includes(type)) return control === String(digit);
  return control === letter || control === String(digit);
}

/**
 * NIF/NIE (persona física) o CIF/NIF (empresa) con su dígito de control. Fuera de España solo se
 * comprueba el formato. Devuelve el error en español o null.
 */
export function validateTaxId(country: string, entityType: string, value: string): string | null {
  const v = normalizeTaxId(value);
  if (!v) return "Escribe tu NIF, NIE o CIF";
  if (country !== "ES") return /^[A-Z0-9]{4,20}$/.test(v) ? null : "Identificación fiscal no válida";
  if (NIF_RE.test(v)) return dniLetterOk(v.slice(0, 8), v[8]) ? null : "Revisa el NIF: la letra no coincide";
  if (entityType === "COMPANY") {
    if (CIF_RE.test(v)) return cifOk(v) ? null : "Revisa el CIF";
    return "Identificación fiscal no válida";
  }
  if (NIE_RE.test(v)) return dniLetterOk(String("XYZ".indexOf(v[0])) + v.slice(1, 8), v[8]) ? null : "Revisa el NIE";
  return "Identificación fiscal no válida";
}

export function validatePostalCode(country: string, v: string): string | null {
  const s = v.trim();
  if (country === "ES") return /^\d{5}$/.test(s) ? null : "Código postal no válido";
  return s.length >= 2 && s.length <= 10 ? null : "Código postal no válido";
}

/** «Calle X 1, 28001 Madrid (España)» — aviso legal y recibos. */
export function formatLegalAddress(c: Partial<LegalIdentity>): string {
  const city = [c.legalPostalCode, c.legalCity].map((s) => s?.trim()).filter(Boolean).join(" ");
  const line = [c.legalAddress?.trim(), city].filter(Boolean).join(", ");
  const country = c.legalCountry ? countryName(c.legalCountry) : "";
  return country ? `${line}${line ? " " : ""}(${country})` : line;
}

/** Quién recibe un desistimiento: su nombre, su dirección y su email (el hueco {titular} de los textos legales). */
export function legalTitularLine(c: Partial<LegalIdentity>): string {
  return [c.legalName, formatLegalAddress(c), c.legalEmail].map((x) => x?.trim()).filter(Boolean).join(", ");
}
/** {titular} si aún no hay datos. */
export const LEGAL_TITULAR_FALLBACK = "la titular indicada en el aviso legal";
/** Lo que se ve en un dato vacío del aviso legal mientras se escribe encima (no cuenta como escrito). */
export const LEGAL_EMPTY_MARKS = ["Pendiente de completar", "Vacío: no sale en tu web"];

/** Cómo se llama su número fiscal: NIF o CIF en España, EIN en EE. UU. y, en el resto, «Identificación fiscal». */
export function taxIdLabel(entityType: string | undefined, country?: string | null) {
  if (country && country !== "ES") return country === "US" ? "EIN" : "Identificación fiscal";
  return entityType === "COMPANY" ? "CIF" : "NIF";
}

/** «Cirella · NIF 12345678Z» */
export function sellerLine(c: Partial<LegalIdentity>): string {
  return `${c.legalName ?? ""} · ${taxIdLabel(c.legalEntityType, c.legalCountry)} ${c.legalTaxId ?? ""}`.trim();
}

/**
 * Quién vende (siempre la creadora), dicho igual en la ficha del producto, el checkout, el pie de las
 * páginas de compra y «Tu compra».
 *   · name: corto, para el pie («Cirella»).
 *   · line: con su NIF (LSSI art. 10), para la ficha, el checkout y el recibo.
 */
export function sellerStatement(creator: Partial<LegalIdentity> & { displayName: string }): { name: string; line: string } {
  const creatorName = creator.legalName?.trim() || creator.displayName;
  return { name: creatorName, line: creator.legalName?.trim() ? sellerLine(creator) : creatorName };
}

export type WaiverKind = "DIGITAL_IMMEDIATE" | "DIGITAL_PREPARED" | "WORKSHOP_FIXED_DATE" | "MEMBERSHIP_START";

/** Datos del producto que deciden la casilla de un taller (sesión en grupo con fecha fija). */
export type WorkshopWaiverContext = { groupSession?: boolean | null };

/**
 * Casilla obligatoria que pide cada compra de pago en la web (TRLGDCU arts. 103 y 108):
 *   · DIGITAL_IMMEDIATE: descargas y cursos. Acceso en cuanto se paga y renuncia (art. 103.m).
 *   · DIGITAL_PREPARED: lo que la dueña prepara a mano («Lo preparo yo»). Se empieza a preparar en
 *     cuanto se paga y se entrega dentro del plazo; renuncia (art. 103.m).
 *   · WORKSHOP_FIXED_DATE: un taller (sesión en grupo con fecha fija), queden los días que queden.
 *     Actividad de esparcimiento con fecha de ejecución específica: no hay derecho de desistimiento
 *     (art. 103.l); la casilla deja constancia de que se le informó antes de pagar.
 *   · MEMBERSHIP_START: una membresía. Pide empezar ya, dentro del plazo (art. 98.8); NO es una
 *     renuncia: si desiste en los 14 días se le devuelve la parte de los días no disfrutados
 *     (art. 108.3, lib/withdrawal.ts → membershipWithdrawalRefund). Las renovaciones no pasan por el
 *     checkout ni dan un nuevo plazo.
 *   · null: las sesiones individuales (se reservan a partir del día 15, fuera del plazo): 14 días
 *     para desistir con el reembolso completo.
 * Lo gratuito y lo que da la dueña a mano no pasan por el checkout.
 */
export function waiverKindFor(productType: string, deliveryMode?: string | null, workshop?: WorkshopWaiverContext | null): WaiverKind | null {
  if (productType === "DIGITAL" && normalizeDeliveryMode(productType, deliveryMode) === "PERSONAL") return "DIGITAL_PREPARED";
  if (productType === "DIGITAL" || productType === "COURSE") return "DIGITAL_IMMEDIATE";
  if (productType === "MEMBERSHIP") return "MEMBERSHIP_START";
  if (isWorkshopProduct({ type: productType, groupSession: workshop?.groupSession })) return "WORKSHOP_FIXED_DATE";
  return null;
}

/** ¿La casilla es una renuncia al desistimiento (lo digital), y no un reconocimiento o una petición? */
export function isWaiverOfRight(kind: string | null | undefined): boolean {
  return kind === "DIGITAL_IMMEDIATE" || kind === "DIGITAL_PREPARED";
}

/**
 * Textos literales de las casillas. Se guardan tal cual en el pedido con su versión
 * (WAIVER_TEXT_VERSION) y se citan en el recibo. Si cambias alguno, sube WAIVER_TEXT_VERSION.
 */
export const WAIVER_TEXT: Record<WaiverKind, string> = {
  DIGITAL_IMMEDIATE:
    "Quiero acceder ya al contenido: doy mi consentimiento expreso para recibirlo en cuanto pague, dentro del plazo de desistimiento de 14 días, y acepto que con ello pierdo mi derecho de desistimiento.",
  DIGITAL_PREPARED:
    "Quiero que se prepare ya: doy mi consentimiento expreso para que se empiece a preparar en cuanto pague y se me entregue dentro del plazo de desistimiento de 14 días, y acepto que con ello pierdo mi derecho de desistimiento.",
  WORKSHOP_FIXED_DATE:
    "Entiendo que este taller se celebra en una fecha fija y que, por ser una actividad de esparcimiento con fecha de realización determinada, no tengo derecho de desistimiento (art. 103 l) de la Ley General para la Defensa de los Consumidores y Usuarios).",
  MEMBERSHIP_START:
    "Quiero empezar ya: solicito expresamente acceder a la membresía en cuanto pague, dentro del plazo de desistimiento de 14 días. Sé que si desisto en ese plazo solo se me devolverá la parte proporcional de los días que no haya disfrutado.",
};

/**
 * Lo que se dice antes de pagar (ficha del producto y checkout), además de la casilla: la
 * información precontractual sobre el desistimiento (art. 97.1.l y m) según la casilla que pide
 * (waiverKindFor). null = nada más que decir aquí.
 */
export function withdrawalInfoLine(kind: WaiverKind | null): string | null {
  if (kind === "WORKSHOP_FIXED_DATE")
    return "Taller con fecha fija: no tiene derecho de desistimiento (art. 103 l) de la Ley General para la Defensa de los Consumidores y Usuarios).";
  if (kind === "MEMBERSHIP_START")
    return "Empiezas en cuanto pagas. Si desistes en los 14 días siguientes al primer pago, te devolvemos la parte proporcional de los días que no hayas disfrutado y la membresía termina en ese momento. Las renovaciones no dan un nuevo plazo; puedes cancelar cuando quieras y mantienes el acceso hasta el final del periodo pagado.";
  return null;
}

/** Las casillas de la web personal sin cobros (lo que se paga fuera): lo digital, lo que se prepara y la membresía. */
export type PersonalWaiverKind = "DIGITAL_IMMEDIATE" | "DIGITAL_PREPARED" | "MEMBERSHIP_START";

/**
 * Web personal sin cobros: la clienta pide empezar ya y sabe que pierde el desistimiento (art. 16 m de la Directiva
 * 2011/83/UE; PERSONAL_TERMS_TEXT). Se marca en el formulario de solicitud o, si la dueña le dio el acceso a mano
 * como «pagado fuera», la primera vez que entra en su área (lib/personal-waiver.ts). Se guarda traducida al idioma
 * en que la vio, con su huella (waiverVersionOf), y le llega por email. Si cambias alguno, sube WAIVER_TEXT_VERSION.
 */
export const PERSONAL_WAIVER_TEXT: Record<PersonalWaiverKind, string> = {
  DIGITAL_IMMEDIATE:
    "Quiero acceder ya: pido expresamente recibir el acceso en cuanto se confirme mi pago, dentro del plazo de desistimiento de 14 días, y sé que con ello pierdo mi derecho de desistimiento.",
  DIGITAL_PREPARED:
    "Quiero que se prepare ya: pido expresamente que se empiece a preparar en cuanto se confirme mi pago, dentro del plazo de desistimiento de 14 días, y sé que con ello pierdo mi derecho de desistimiento.",
  MEMBERSHIP_START:
    "Quiero empezar ya: pido expresamente acceder a la membresía en cuanto se confirme mi pago, dentro del plazo de desistimiento de 14 días, y sé que con ello pierdo mi derecho de desistimiento y que los pagos ya hechos no se devuelven.",
};

/** La casilla de la web personal que pide un producto (null: sesiones y talleres, que tienen su regla de los 3 días). */
export function personalWaiverKind(productType: string, deliveryMode?: string | null): PersonalWaiverKind | null {
  const k = waiverKindFor(productType, deliveryMode);
  return k === "WORKSHOP_FIXED_DATE" ? null : k;
}

/** Versión de los textos de las casillas de renuncia (se guarda en Order.waiverVersion junto a su huella). */
export const WAIVER_TEXT_VERSION = "2026-12-03";

/** Texto de la casilla de condiciones; en suscripciones, con la renovación automática (mes o año). */
export function termsCheckboxText(o: { sellerName: string; billingInterval: string | null; price: string }): string {
  const base = `He leído y acepto las condiciones de venta y la política de cambios y reembolsos de ${o.sellerName}.`;
  if (!o.billingInterval) return base;
  const period = o.billingInterval === "year" ? "año" : "mes";
  const amount = o.price.replace(/\s*\/\s*(mes|año)$/, "");
  return `${base} Entiendo que la suscripción se renueva automáticamente cada ${period} por ${amount} hasta que la cancele.`;
}

/** «Cambios gratis hasta 24 h antes de la sesión» */
export function sessionChangePolicyText(hours: number = SESSION_CHANGE_NOTICE_HOURS): string {
  return `Cambios gratis hasta ${hours} h antes de la sesión`;
}

export type LegalSection = "aviso" | "condiciones" | "reembolsos" | "privacidad" | "cookies";

/**
 * Lo que se avisa junto al precio de lo que se paga en otra web (web personal): el resumen de «Condiciones y
 * devoluciones» (PERSONAL_TERMS_TEXT en lib/legal-templates.ts). Si cambias una regla, cambia los dos.
 */
export function externalPolicyLine(type: string, instant: boolean): string {
  if (type === "MEMBERSHIP") return "Mensual: cada pago da 30 días de acceso. Al empezar pierdes el derecho de desistimiento; puedes cancelar cuando quieras.";
  if (type === "SESSION") return "Reembolso completo si cancelas hasta 3 días antes de la fecha.";
  return instant ? "Acceso inmediato: al empezar pierdes el derecho de desistimiento." : "Al empezar a prepararlo pierdes el derecho de desistimiento.";
}

/** La página legal de la creadora: /legal en la web personal (sin su usuario delante), /<usuaria>/legal en la plataforma. */
/** «Desistir del contrato» y «Cancelar membresía» (los botones de la ley alemana), en la raíz de la web personal. */
export function creatorLegalActionHref(username: string, page: "withdrawal" | "cancel-membership"): string {
  return process.env.NEXT_PUBLIC_SITE_MODE?.trim() === "personal" ? `/${page}` : `/${username}/${page}`;
}

export function creatorLegalHref(username: string, section?: LegalSection): string {
  const base = process.env.NEXT_PUBLIC_SITE_MODE?.trim() === "personal" ? "/legal" : `/${username}/legal`;
  return `${base}${section ? `#${section}` : ""}`;
}
