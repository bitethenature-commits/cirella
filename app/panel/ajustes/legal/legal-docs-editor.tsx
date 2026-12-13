import { SubmitButton } from "@/components/ui/submit-button";
import type { OwnLegalKey } from "@/lib/legal-own";
import { saveLegalDocs } from "./actions";
import { Tr } from "@/lib/i18n/client-panel";
import { getT } from "@/lib/i18n/server";

const TITLE: Record<OwnLegalKey, string> = {
  terms: "Condiciones de venta",
  refunds: "Cambios y reembolsos",
  privacy: "Privacidad",
  withdrawal: "Formulario de desistimiento",
  cookies: "Lista de cookies",
  others: "Otras webs",
};

/**
 * Editor de los textos legales (también se escriben encima en Mi página › Aviso legal). Cada uno se puede adaptar o
 * volver a la plantilla; un texto sin cambios sigue a la plantilla (se guarda como null).
 */
export async function LegalDocsEditor({
  docs,
  custom,
  only,
  titles = {},
}: {
  docs: Record<OwnLegalKey, string>;
  custom: Record<OwnLegalKey, boolean>;
  /** Los textos que tiene su página legal, en su orden. */
  only: OwnLegalKey[];
  /** Otro nombre (p. ej. «Condiciones y devoluciones» en la web personal). */
  titles?: Partial<Record<OwnLegalKey, string>>;
}) {
  const t = await getT();
  return (
    <form action={saveLegalDocs} className="space-y-3">
      {only.map((key) => {
        const title = titles[key] ?? TITLE[key];
        return (
          <details key={key} className="group rounded-2xl border border-line bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold">
              {t(title)}
              <span className="text-xs font-normal text-muted">{custom[key] ? t("Personalizado") : t("Plantilla")}</span>
            </summary>
            <div className="space-y-3 border-t border-line p-4">
              <label className="sr-only" htmlFor={`doc-${key}`}>{t(title)}</label>
              <textarea id={`doc-${key}`} name={key} defaultValue={docs[key]} rows={14} maxLength={20000} className="input font-mono text-xs" />
              <p className="field-hint">
                <Tr s={"«## » empieza un apartado y «• » una viñeta. Tu nombre, NIF y dirección se muestran aparte, en el aviso legal."} />
                {docs[key].includes("{titular}") && <>{" "}<Tr s={"«{titular}» se cambia solo por tu nombre, tu dirección y tu email."} /></>}
              </p>
              <div className="flex flex-wrap gap-2">
                <SubmitButton pendingLabel={t("Guardando…")}><Tr s={"Guardar textos"} /></SubmitButton>
                {custom[key] && (
                  <SubmitButton name="reset" value={key} className="btn btn-outline" pendingLabel={t("Restaurando…")}><Tr s={"Restaurar plantilla"} /></SubmitButton>
                )}
              </div>
            </div>
          </details>
        );
      })}
    </form>
  );
}
