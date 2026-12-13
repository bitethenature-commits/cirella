"use client";

import { useState, useTransition } from "react";
import { Check, ClipboardCopy, MessageSquareText } from "lucide-react";
import { Tr } from "@/lib/i18n/client-panel";
import { exportPendingAction } from "./actions";

/**
 * Traducir en el chat con Claude Code, sin pagar ninguna API: «Copiar lo que falta» copia los textos sin traducir
 * (con las instrucciones delante); se pegan en el chat, que los añade al diccionario de sus textos y los sube a
 * GitHub. Al actualizarse la web (el hosting la coge de GitHub), salen traducidos.
 */
export function ChatTranslate() {
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState<{ count: number; more: boolean } | null>(null);
  const [none, setNone] = useState(false);
  const [manual, setManual] = useState<string | null>(null);

  const copy = () =>
    start(async () => {
      setNone(false);
      setManual(null);
      const r = await exportPendingAction();
      if (!r.count) {
        setCopied(null);
        setNone(true);
        return;
      }
      try {
        await navigator.clipboard.writeText(r.text);
      } catch {
        // Sin permiso para el portapapeles: el texto sale en un cuadro para copiarlo a mano.
        setManual(r.text);
      }
      setCopied({ count: r.count, more: r.more });
    });

  return (
    <section className="card mb-6 p-4" aria-labelledby="chat-translate-title">
      <h2 id="chat-translate-title" className="flex items-center gap-2 font-semibold">
        <MessageSquareText className="h-4 w-4 text-gold" aria-hidden /> <Tr s={"Traducir en el chat con Claude Code"} />
      </h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
        <li><Tr s={"Pulsa «Copiar lo que falta»."} /></li>
        <li><Tr s={"Pégalo en el chat con Claude Code y envíalo: traduce los textos y los sube a GitHub."} /></li>
        <li><Tr s={"Cuando el hosting actualice la web (unos minutos), salen traducidos."} /></li>
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={copy} disabled={pending} className="btn btn-primary btn-sm">
          {copied && !manual ? <Check className="h-4 w-4" /> : <ClipboardCopy className="h-4 w-4" />} <Tr s={pending ? "Preparando…" : "Copiar lo que falta"} />
        </button>
        <span role="status" className="text-sm text-muted">
          {none && <Tr s={"No falta nada por traducir."} />}
          {copied && !manual && <Tr s={"Copiados {n} textos. Ahora pégalos en el chat."} vars={{ n: copied.count }} />}
          {copied?.more && (
            <>
              {" "}
              <Tr s={"Quedan más: cuando estén subidos, copia otra vez."} />
            </>
          )}
        </span>
      </div>
      {manual && (
        <label className="mt-3 block text-sm">
          <span className="mb-1 block text-muted"><Tr s={"No he podido copiarlo solo: selecciona todo este texto y cópialo tú."} /></span>
          <textarea readOnly value={manual} rows={6} className="input w-full font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
    </section>
  );
}
