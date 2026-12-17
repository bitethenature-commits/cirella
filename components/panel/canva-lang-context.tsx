"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";

/**
 * Mi página en alemán o en inglés (ES · DE · EN de la barra): los textos escritos encima de la web se ven en ese idioma y
 * lo que se escribe es su traducción, unida a su texto en español (que no cambia). Lo ponen las páginas del editor
 * (app/panel/canva/*-canva.tsx); lo usan EditText (app/panel/canva/canva-ui.tsx) y los textos de los bloques
 * (components/panel/blocks/inline-blocks.tsx). Sin él (en español), todo funciona como siempre.
 */
export type CanvaLangValue = {
  lang: "de" | "en";
  /** Ese texto en el idioma: lo escrito ahora, lo guardado o lo de siempre; si no hay nada, el español. */
  tr: (source: string) => string;
  /** Guarda lo escrito como la traducción de `source` (con `later`, un momento después de dejar de escribir). */
  write: (source: string, text: string, later?: boolean) => void;
};

type State = { kind: "pending" } | { kind: "saving" } | { kind: "ok" } | { kind: "error"; error: string };
type Save = (source: string, lang: string, text: string) => Promise<{ ok: true } | { ok: false; error: string }>;

const Ctx = createContext<CanvaLangValue | null>(null);

export const useCanvaLang = () => useContext(Ctx);

export function CanvaLangProvider({
  lang,
  map,
  save,
  onState,
  children,
}: {
  lang: "de" | "en";
  /** Sus textos en español → en ese idioma (lib/i18n/content.ts → canvaTextMap). */
  map: Record<string, string>;
  save: Save;
  onState: (s: State) => void;
  children: ReactNode;
}) {
  const [mine, setMine] = useState<Record<string, string>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const send = useCallback(
    async (source: string, text: string) => {
      onState({ kind: "saving" });
      const r = await save(source, lang, text).catch(() => ({ ok: false as const, error: "sin conexión" }));
      onState(r.ok ? { kind: "ok" } : { kind: "error", error: r.error });
    },
    [lang, save, onState],
  );
  const value = useMemo<CanvaLangValue>(
    () => ({
      lang,
      // Vacío: sale el español hasta que vuelva la traducción de siempre (al volver a abrir la página).
      tr: (s) => {
        const k = s.trim();
        return k in mine ? mine[k] || s : (map[k] ?? s);
      },
      write: (source, text, later = false) => {
        const k = source.trim();
        if (!k) {
          onState({ kind: "error", error: "escribe primero este texto en ES" });
          return;
        }
        setMine((m) => ({ ...m, [k]: text }));
        clearTimeout(timers.current.get(k));
        if (!later) return void send(k, text.trim());
        onState({ kind: "pending" });
        timers.current.set(k, setTimeout(() => void send(k, text.trim()), 900));
      },
    }),
    [lang, map, mine, send, onState],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Un campo que se escribe mientras se teclea (los textos de los bloques): en otro idioma, su traducción. */
export function useLangField(value: string, onChange: (v: string) => void): [string, (v: string) => void] {
  const ctx = useCanvaLang();
  if (!ctx) return [value, onChange];
  const shown = ctx.tr(value);
  return [shown, (v) => v !== shown && ctx.write(value, v, true)];
}

/** Un <input> con un texto de la web: en alemán o en inglés (Mi página), su traducción (useLangField). */
export function LangInput({ value: original, onChange: change, ...rest }: Omit<ComponentProps<"input">, "value" | "onChange"> & { value: string; onChange: (v: string) => void }) {
  const [value, onChange] = useLangField(original, change);
  return <input {...rest} value={value} onChange={(e) => onChange(e.target.value)} />;
}

/** Lo mismo con un <textarea>. */
export function LangTextarea({ value: original, onChange: change, ...rest }: Omit<ComponentProps<"textarea">, "value" | "onChange"> & { value: string; onChange: (v: string) => void }) {
  const [value, onChange] = useLangField(original, change);
  return <textarea {...rest} value={value} onChange={(e) => onChange(e.target.value)} />;
}
