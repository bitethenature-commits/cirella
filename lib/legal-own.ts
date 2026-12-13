import "server-only";
import type { Creator } from "@prisma/client";
import { currentLegalKind } from "@/lib/commerce";
import { SESSION_CHANGE_NOTICE_HOURS } from "@/lib/legal";
import { legalIdentityOf } from "@/lib/legal-snapshot";
import {
  COOKIES_LIST_TEXT,
  PERSONAL_SALES_THIRD_PARTY_TEXT,
  PERSONAL_TERMS_TEXT,
  PERSONAL_THIRD_PARTY_TEXT,
  renderCreatorLegalTemplates,
  renderPersonalPrivacy,
  renderPersonalSalesTemplates,
  WITHDRAWAL_FORM_TEXT,
} from "@/lib/legal-templates";
import { paymentProviderKeys } from "@/lib/payments";
import { getSettings } from "@/lib/settings";

/**
 * Los textos legales que puede cambiar la dueña (en Ajustes › Legal o escribiendo encima en Mi página › Aviso legal)
 * y su columna. null en la columna = la plantilla (y así sigue sus mejoras).
 */
export const OWN_LEGAL_FIELD = {
  terms: "legalTerms",
  refunds: "legalRefunds",
  privacy: "legalPrivacy",
  withdrawal: "legalWithdrawal",
  cookies: "legalCookies",
  others: "legalOthers",
} as const;
export type OwnLegalKey = keyof typeof OWN_LEGAL_FIELD;
export const OWN_LEGAL_KEYS = Object.keys(OWN_LEGAL_FIELD) as OwnLegalKey[];
export const isOwnLegalKey = (k: string): k is OwnLegalKey => k in OWN_LEGAL_FIELD;

/** Las plantillas de cada texto para esta web (según cobre o no) y el texto que se ve ahora (el suyo o la plantilla). */
export async function ownLegalSources(creator: Creator): Promise<{ template: Record<OwnLegalKey, string>; current: Record<OwnLegalKey, string> }> {
  const kind = currentLegalKind();
  const { platformName } = await getSettings();
  const base =
    kind === "personal-sales"
      ? renderPersonalSalesTemplates({ displayName: creator.displayName, changeNoticeHours: SESSION_CHANGE_NOTICE_HOURS, paymentKeys: paymentProviderKeys() })
      : renderCreatorLegalTemplates({ identity: legalIdentityOf(creator), displayName: creator.displayName, platformName, changeNoticeHours: SESSION_CHANGE_NOTICE_HOURS });
  const template: Record<OwnLegalKey, string> = {
    terms: kind === "personal" ? PERSONAL_TERMS_TEXT : base.terms,
    refunds: kind === "personal" ? "" : base.refunds,
    privacy: kind === "platform" ? base.privacy : kind === "personal" ? renderPersonalPrivacy({ displayName: creator.displayName }) : base.privacy,
    withdrawal: WITHDRAWAL_FORM_TEXT,
    cookies: COOKIES_LIST_TEXT,
    others: kind === "personal" ? PERSONAL_THIRD_PARTY_TEXT : PERSONAL_SALES_THIRD_PARTY_TEXT,
  };
  const current = Object.fromEntries(OWN_LEGAL_KEYS.map((k) => [k, creator[OWN_LEGAL_FIELD[k]] ?? template[k]])) as Record<OwnLegalKey, string>;
  return { template, current };
}
