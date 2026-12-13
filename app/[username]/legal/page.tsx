import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreatorShell } from "@/components/creator-page/creator-shell";
import { SiteText } from "@/components/creator-page/site-text";
import { LegalText } from "@/components/legal-text";
import { LIVE_DESIGN_PARAM } from "@/components/creator-page/live-design";
import { getCurrentUser } from "@/lib/auth";
import { countryName, formatLegalAddress, legalIdentityComplete, legalTitularLine, LEGAL_TITULAR_FALLBACK, taxIdLabel, creatorLegalHref, type LegalIdentity } from "@/lib/legal";
import { getLegalSnapshot, legalIdentityOf } from "@/lib/legal-snapshot";
import { currentLegalKind } from "@/lib/commerce";
import {
  acceptedLegalDocs,
  COOKIES_LIST_TEXT,
  PERSONAL_SALES_THIRD_PARTY_TEXT,
  PERSONAL_THIRD_PARTY_TEXT,
  personalPaymentMethodsText,
  personalProcessorsText,
  privacyResponsibleLine,
  WITHDRAWAL_FORM_TEXT,
  type LegalKind,
} from "@/lib/legal-templates";
import { paymentProviderKeys } from "@/lib/payments";
import { getPublicCreator } from "@/lib/public";
import { isPublicUsernameAllowed } from "@/lib/personal-routing";
import { ownerUsername } from "@/lib/site-mode";
import { Tr } from "@/lib/i18n/client";
import { localTx } from "@/lib/i18n/content";
import { getLocale, getT } from "@/lib/i18n/server";
import { translateLegalDoc, translateOwnLegalDoc } from "@/lib/i18n/legal-docs";
import { SESSION_CHANGE_NOTICE_HOURS } from "@/lib/legal";

type Params = { username: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { username } = await params;
  const data = isPublicUsernameAllowed(username, ownerUsername()) ? await getPublicCreator(username) : null;
  const t = await getT();
  // También sin cobros en la web hay condiciones: las de lo que se paga en otra web.
  const heading = t("Aviso legal y condiciones");
  return {
    title: data ? `${heading} · ${data.config.displayName}` : t("Aviso legal"),
    robots: { index: false },
  };
}

/**
 * Aviso legal, condiciones de venta, cambios y reembolsos, privacidad y cookies de una creadora.
 * Con ?v={id}, la versión exacta que aceptó una compra (LegalSnapshot), aunque luego haya cambiado.
 *
 * Modo personal sin cobros (lo de pago se compra en otras webs): aviso legal, condiciones y devoluciones de lo que
 * se paga fuera (PERSONAL_TERMS_TEXT, con el formulario de desistimiento), privacidad, cookies (con la lista) y un
 * aviso sobre los enlaces y códigos de otras marcas. Sin la línea de la plataforma. Modo personal que cobra (Stripe/PayPal de la dueña): además sus
 * condiciones de venta y reembolsos, también sin plataforma. Una versión aceptada (?v=) se muestra
 * como se aceptó (LegalSnapshotContent.personal / .sales).
 */
export default async function CreatorLegalPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ v?: string; [LIVE_DESIGN_PARAM]?: string }> }) {
  const t = await getT();
  const { username } = await params;
  const sp = await searchParams;
  // Modo personal: solo la dueña (el layout también lo comprueba, pero la página se pinta a la vez).
  if (!isPublicUsernameAllowed(username, ownerUsername())) notFound();
  const data = await getPublicCreator(username);
  if (!data) notFound();
  const { creator, config, platformName } = data;
  const user = await getCurrentUser();
  const isOwner = user?.id === creator.userId;
  if (!creator.published && !isOwner) notFound();

  // Solo versiones de esta creadora: el id de otra devuelve null.
  const snapshot = sp.v ? await getLegalSnapshot(creator.id, sp.v) : null;
  if (sp.v && !snapshot) notFound();
  const identity = snapshot?.identity ?? legalIdentityOf(creator);
  // Mi página › Aviso legal (la dueña, en la vista en vivo): todo se escribe encima, en español (como se guarda).
  const editing = isOwner && !snapshot && !!sp[LIVE_DESIGN_PARAM];
  // Una versión aceptada se pinta como se aceptó (con sus textos exactos); si no, los vigentes.
  const kind: LegalKind = snapshot ? (snapshot.personal ? (snapshot.sales ? "personal-sales" : "personal") : "platform") : currentLegalKind();
  const docs = snapshot ?? acceptedLegalDocs(creator, platformName, kind, paymentProviderKeys());
  const personal = kind !== "platform";
  // Sin ventas en la web (personal sin cobros): ni condiciones de venta ni reembolsos de una compra aquí, pero sí las
  // condiciones y devoluciones de lo que se paga en otra web (una versión aceptada antes de existir, sin ellas).
  const sells = kind !== "personal";
  const externalTerms = !sells && !!docs.terms;
  const privacy = docs.privacy;
  const complete = legalIdentityComplete(identity);
  // Sus textos propios, con la IA (corregibles en Traducciones); los de partida, con el diccionario.
  const tx = await localTx(creator.id);
  const own = new Set(
    [creator.legalTerms, creator.legalRefunds, creator.legalPrivacy, creator.legalWithdrawal, creator.legalCookies, creator.legalOthers].filter((x): x is string => !!x),
  );
  // Los que antes eran fijos: el formulario de desistimiento, la lista de cookies y «Otras webs» (los suyos, si los cambió).
  const withdrawalForm = creator.legalWithdrawal ?? WITHDRAWAL_FORM_TEXT;
  const cookiesList = creator.legalCookies ?? COOKIES_LIST_TEXT;
  const othersText = creator.legalOthers ?? (sells ? PERSONAL_SALES_THIRD_PARTY_TEXT : PERSONAL_THIRD_PARTY_TEXT);
  // Las plantillas, línea a línea con el diccionario legal (con su nombre, las horas y cómo se paga en sus huecos).
  const locale = await getLocale();
  const keys = paymentProviderKeys();
  const docVars = {
    nombre: creator.displayName,
    plataforma: platformName,
    horas: `${SESSION_CHANGE_NOTICE_HOURS} h`,
    metodos: personalPaymentMethodsText(keys),
    procesadores: personalProcessorsText(keys),
  };
  // Quién recibe un desistimiento: su nombre, su dirección y su email (en las instrucciones y en el formulario).
  const titular = legalTitularLine(identity) || (editing ? LEGAL_TITULAR_FALLBACK : t(LEGAL_TITULAR_FALLBACK));
  const fill = (s: string) => s.split("{titular}").join(titular);
  // Las plantillas, con el diccionario; los suyos, línea a línea (lo que sigue igual, con el diccionario; lo suyo, con la IA).
  const doc = (s: string) => (editing ? fill(s) : own.has(s) ? fill(translateOwnLegalDoc(s, locale, docVars, tx)) : fill(translateLegalDoc(s, locale, docVars)));
  const legal = doc;
  // Con qué clave se escribe encima cada texto (solo en Mi página).
  const ed = (key: string) => (editing ? key : undefined);

  // Impressum: quién es, quién la representa (empresas), su número fiscal, dónde está y cómo contactar.
  const company = identity.legalEntityType === "COMPANY";
  const representative = company ? identity.legalRepresentative?.trim() : "";
  const rows: [string, string][] = [
    [company ? "Empresa" : "Titular", identity.legalName ?? ""],
    ...(representative ? [["Representante legal", representative] as [string, string]] : []),
    [taxIdLabel(identity.legalEntityType, identity.legalCountry), identity.legalTaxId ?? ""],
    ["Dirección postal", formatLegalAddress(identity)],
    ["Email", identity.legalEmail ?? ""],
    ...(identity.legalRegistry ? [["Datos registrales", identity.legalRegistry] as [string, string]] : []),
    ...(personal && representative ? [["Responsable del contenido", representative] as [string, string]] : []),
    ...(identity.legalEuRep?.trim() ? [["Representante en la UE (RGPD)", identity.legalEuRep.trim()] as [string, string]] : []),
  ];

  return (
    <CreatorShell page="legal" username={username} config={config} allowCustom={data.allowCustom} personal={data.personal} signupsOnly={data.signupsOnly} pages={data.pages} sellerName={identity.legalName}>
      <main className="mx-auto max-w-2xl px-4 pb-10 pt-8 sm:pt-12">
        <p className="cp-eyebrow">
          <SiteText texts={config.texts} k="pg.legal.eyebrow" />
        </p>
        <h1 className="cp-display mt-2 text-[2.4rem] leading-tight">
          <SiteText texts={config.texts} k={sells || externalTerms ? "pg.legal.titleSales" : "pg.legal.title"} />
        </h1>

        {snapshot && (
          <p className="cp-card mt-6 px-4 py-3 text-sm">
            <strong>{snapshot.personal && !snapshot.sales ? t("Versión aceptada al apuntarte") : t("Versión aceptada en tu compra")}</strong>{" "}<Tr s={"· en vigor desde el"} />{" "}
            {snapshot.createdAt.toLocaleString({ es: "es-ES", de: "de-DE", en: "en-GB" }[locale], { dateStyle: "long", timeStyle: "short", timeZone: creator.timezone })}<Tr s={". Es la copia exacta de lo que aceptaste; la versión actual puede ser distinta."} />{" "}<Link href={`${creatorLegalHref(username)}`} className="underline underline-offset-4"><Tr s={"Ver la versión actual"} /></Link>
          </p>
        )}

        {!complete && !editing && (
          <div className="cp-card mt-6 px-4 py-3 text-sm">
            <p>{personal ? t("Los datos legales de esta página todavía no están completos.") : t("Esta creadora todavía no ha completado sus datos legales.")}</p>
            {isOwner && (
              <Link href="/panel/ajustes/legal" className="mt-2 inline-block font-semibold underline underline-offset-4"><Tr s={"Completar mis datos legales"} /></Link>
            )}
          </div>
        )}

        {(complete || isOwner) && (
          <div className="mt-10 space-y-12">
            <section id="aviso" className="scroll-mt-20">
              <h2 className="cp-display text-[1.8rem]">
                <SiteText texts={config.texts} k="pg.legal.aviso" />
              </h2>
              {editing ? (
                <EditableImpressum identity={identity} />
              ) : (
              <dl className="cp-card mt-4 divide-y text-sm" style={{ borderColor: "var(--c-line)" }}>
                {rows.map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:justify-between sm:gap-4" style={{ borderColor: "var(--c-line)" }}>
                    <dt className="cp-muted"><Tr s={label} /></dt>
                    <dd className="sm:text-right"><Tr s={value || t("Pendiente de completar")} /></dd>
                  </div>
                ))}
              </dl>
              )}
              {personal && (
                <p className="cp-muted mt-3 text-sm"><SiteText texts={config.texts} k="pg.legal.odr" multiline /></p>
              )}
              {!personal && (
                <p className="cp-muted mt-3 text-sm"><Tr s={"Plataforma:"} />{" "}<Link href="/legal-notice" className="underline underline-offset-4"><Tr s={platformName} /></Link>{" "}<Tr s={"presta el servicio tecnológico de esta página y de los pagos; no es parte de las compras."} /></p>
              )}
            </section>

            {sells && (
              <>
                <section id="condiciones" className="scroll-mt-20">
                  <h2 className="cp-display text-[1.8rem]">
                <SiteText texts={config.texts} k="pg.legal.condiciones" />
              </h2>
                  <div className="mt-4">
                    <LegalText text={legal(docs.terms)} edit={ed("terms")} />
                  </div>
                </section>

                <section id="reembolsos" className="scroll-mt-20">
                  <h2 className="cp-display text-[1.8rem]">
                <SiteText texts={config.texts} k="pg.legal.reembolsos" />
              </h2>
                  <div className="mt-4">
                    <LegalText text={legal(docs.refunds)} edit={ed("refunds")} />
                  </div>
                  <WithdrawalForm texts={config.texts} text={doc(withdrawalForm)} editing={editing} />
                </section>
              </>
            )}

            {externalTerms && (
              <section id="condiciones" className="scroll-mt-20">
                <h2 className="cp-display text-[1.8rem]">
                  <SiteText texts={config.texts} k="pg.legal.condicionesPersonal" />
                </h2>
                <div className="mt-4">
                  <LegalText text={doc(docs.terms)} edit={ed("terms")} />
                </div>
                <WithdrawalForm texts={config.texts} text={doc(withdrawalForm)} editing={editing} />
              </section>
            )}

            <section id="privacidad" className="scroll-mt-20">
              <h2 className="cp-display text-[1.8rem]">
                <SiteText texts={config.texts} k="pg.legal.privacidad" />
              </h2>
              <div className="mt-4">
                {editing ? (
                  <div className="space-y-3">
                    {/* El responsable sale de los datos del aviso legal: se cambia allí. */}
                    <LegalText text={privacyResponsibleLine(identity)} />
                    <LegalText text={legal(privacy)} edit="privacy" />
                  </div>
                ) : (
                  <LegalText text={`${doc(privacyResponsibleLine(identity))}\n\n${legal(privacy)}`} />
                )}
              </div>
            </section>

            <section id="cookies" className="scroll-mt-20">
              <h2 className="cp-display text-[1.8rem]">
                <SiteText texts={config.texts} k="pg.legal.cookies" />
              </h2>
              <p className="mt-4 text-[0.92rem] leading-relaxed">
                <SiteText texts={config.texts} k="pg.legal.cookiesText" multiline />
              </p>
              {personal && (
                <div className="mt-4">
                  <LegalText text={doc(cookiesList)} edit={ed("cookies")} />
                </div>
              )}
            </section>

            {personal && (
              <section id="otras-webs" className="scroll-mt-20">
                <h2 className="cp-display text-[1.8rem]">
                <SiteText texts={config.texts} k="pg.legal.otras" />
              </h2>
                <div className="mt-4">
                  <LegalText text={doc(othersText)} edit={ed("others")} />
                </div>
              </section>
            )}

            <p className="cp-faint text-xs">{personal ? <SiteText texts={config.texts} k="pg.legal.footer" multiline /> : t("Estos textos los publica la vendedora y son responsabilidad suya.")}</p>
          </div>
        )}
      </main>
    </CreatorShell>
  );
}

/** El formulario de desistimiento: su título, su frase y el texto (en Mi página, todo escribible). */
function WithdrawalForm({ texts, text, editing }: { texts: Parameters<typeof SiteText>[0]["texts"]; text: string; editing: boolean }) {
  return (
    <>
      <h3 className="mt-8 text-[0.95rem] font-semibold"><SiteText texts={texts} k="pg.legal.formTitle" /></h3>
      <p className="cp-muted mt-1 text-sm"><SiteText texts={texts} k="pg.legal.formHint" multiline /></p>
      <pre className="cp-card mt-3 whitespace-pre-wrap p-4 font-sans text-sm">
        {editing ? (
          <span data-edit="l:withdrawal:all" data-edit-orig={text} data-edit-multi="">{text}</span>
        ) : (
          text
        )}
      </pre>
    </>
  );
}

/**
 * El aviso legal en Mi página: cada dato se escribe encima (app/panel/ajustes/legal/inline-actions.ts → saveLegalField).
 * Los vacíos dicen «Pendiente de completar» (o, si no hace falta, «Vacío: no sale en tu web») y se borran al tocarlos.
 * Debajo, tocar «cambiar a empresa / a persona física» cambia el tipo.
 */
function EditableImpressum({ identity }: { identity: Partial<LegalIdentity> }) {
  const company = identity.legalEntityType === "COMPANY";
  const val = (field: keyof LegalIdentity, optional = false, shown?: string) => {
    const v = (shown ?? String(identity[field] ?? "")).trim();
    const empty = optional ? "Vacío: no sale en tu web" : "Pendiente de completar";
    return (
      <span data-edit={`i:${field}`} data-edit-empty={v ? undefined : empty} className={v ? undefined : "cp-faint italic"}>
        {v || empty}
      </span>
    );
  };
  const rows: [string, React.ReactNode][] = [
    [company ? "Empresa" : "Titular", val("legalName")],
    ...(company ? [["Representante legal", val("legalRepresentative", true)] as [string, React.ReactNode]] : []),
    [taxIdLabel(identity.legalEntityType, identity.legalCountry), val("legalTaxId")],
    [
      "Dirección postal",
      <>
        {val("legalAddress")}, {val("legalPostalCode")} {val("legalCity")} ({val("legalCountry", false, identity.legalCountry ? countryName(identity.legalCountry) : "")})
      </>,
    ],
    ["Email", val("legalEmail")],
    ["Datos registrales", val("legalRegistry", true)],
    ["Representante en la UE (RGPD)", val("legalEuRep", true)],
  ];
  return (
    <>
      <dl className="cp-card mt-4 divide-y text-sm" style={{ borderColor: "var(--c-line)" }}>
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:justify-between sm:gap-4" style={{ borderColor: "var(--c-line)" }}>
            <dt className="cp-muted">{label}</dt>
            <dd className="sm:text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="cp-faint mt-2 text-xs">
        {company ? "Es una empresa" : "Es una persona física"} ·{" "}
        <span data-edit-media="legal:entity" role="button" aria-label={company ? "Cambiar a persona física" : "Cambiar a empresa"} className="underline underline-offset-2">
          {company ? "cambiar a persona física" : "cambiar a empresa"}
        </span>
      </p>
    </>
  );
}
