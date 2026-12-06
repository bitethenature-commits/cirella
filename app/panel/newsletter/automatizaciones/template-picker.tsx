"use client";

import { Check, Loader2, Palette } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Tr, useT } from "@/lib/i18n/client-panel";

/** «La de siempre» en un email concreto (aunque la general sea otra): lib/email/automatic-theme.ts. */
export const CLASSIC = "classic";

type Option = { id: string; name: string };

/**
 * Con qué plantilla de la newsletter salen los emails automáticos para clientas: la general (todos) o la de un email
 * (como todos, la de siempre u otra). Se guarda al elegir. Los colores, las letras y el marco salen de la plantilla;
 * el texto de cada email no cambia.
 */
export function TemplatePicker({
  templates,
  value,
  general,
  onChange,
  save,
}: {
  templates: Option[];
  /** La elegida: null = la de siempre (general) o como todos (en un email). */
  value: string | null;
  /** En un email: la general (su id o null = la de siempre). Sin ella (undefined), es el selector general. */
  general?: string | null;
  onChange?: (v: string | null) => void;
  save: (v: string | null) => Promise<{ ok: true; message: string } | { ok: false; error: string }>;
}) {
  const t = useT();
  const [current, setCurrent] = useState(value);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const perEmail = general !== undefined;
  const nameOf = (id: string | null | undefined) => (id ? templates.find((x) => x.id === id)?.name : undefined);
  const generalName = nameOf(general) ?? t("La de siempre (noche y oro)");

  const pick = (raw: string) => {
    const v = raw || null;
    const before = current;
    setCurrent(v);
    onChange?.(v);
    setNote(null);
    start(async () => {
      const r = await save(v).catch(() => ({ ok: false as const, error: "Sin conexión: no se ha guardado." }));
      setNote(r.ok ? { ok: true, text: "Guardado" } : { ok: false, text: r.error });
      if (!r.ok) {
        setCurrent(before);
        onChange?.(before);
      }
    });
  };

  return (
    <div className="card p-4">
      <label htmlFor={perEmail ? "plantilla-email" : "plantilla-general"} className="flex items-center gap-2 text-sm font-semibold">
        <Palette className="h-4 w-4 text-gold" aria-hidden />
        <Tr s={perEmail ? "Plantilla de este email" : "Plantilla de los emails automáticos"} />
      </label>
      <p className="mt-1 text-xs text-muted">
        <Tr
          s={
            perEmail
              ? "Sus colores, sus letras y su marco. El texto no cambia."
              : "Todos los emails para tus clientas salen con los colores, las letras y el marco de esta plantilla. Su texto no cambia, y en cada email puedes elegir otra."
          }
        />
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          id={perEmail ? "plantilla-email" : "plantilla-general"}
          value={current ?? ""}
          onChange={(e) => pick(e.target.value)}
          disabled={busy}
          className="input h-10 w-full max-w-xs text-sm"
        >
          {perEmail ? (
            <>
              <option value="">{`${t("Como todos")} (${generalName})`}</option>
              <option value={CLASSIC}>{t("La de siempre (noche y oro)")}</option>
            </>
          ) : (
            <option value="">{t("La de siempre (noche y oro)")}</option>
          )}
          {templates.length > 0 && (
            <optgroup label={t("Mis plantillas")}>
              {templates.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {busy && <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label={t("Guardando…")} />}
        {!busy && note && (
          <span role="status" className={`inline-flex items-center gap-1 text-xs ${note.ok ? "text-[#2f6b4a]" : "text-rose"}`}>
            {note.ok && <Check className="h-3.5 w-3.5" aria-hidden />}
            <Tr s={note.text} />
          </span>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        {templates.length ? (
          <Tr s={"Para cambiar sus colores o sus letras, cambia la plantilla en"} />
        ) : (
          <Tr s={"Aún no tienes plantillas: créalas en"} />
        )}{" "}
        <Link href="/panel/newsletter/plantillas" className="font-semibold underline underline-offset-4">
          <Tr s={"Newsletter › Plantillas"} />
        </Link>
        .
      </p>
    </div>
  );
}
