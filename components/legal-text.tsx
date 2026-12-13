import { legalSourceBlocks, parseLegalText, type LegalSourceBlock } from "@/lib/legal-templates";
import { Tr } from "@/lib/i18n/client";

/**
 * Texto legal con apartados («## »), viñetas («• ») y párrafos. Siempre como texto: lo escribe la
 * creadora y React lo escapa (nunca dangerouslySetInnerHTML). Hereda los colores del contenedor,
 * así sirve en la página de la creadora (tema cp-*) y en el panel.
 *
 * Con `edit` (Mi página › Aviso legal, su clave: terms, privacy…), cada apartado, párrafo y viñeta se escribe encima
 * (live-design-apply.tsx): su marca «l:<clave>:<posición>» y lo que decía (data-edit-orig) para encontrarlo al guardar
 * (app/panel/ajustes/legal/inline-actions.ts). Entonces sale tal cual, en español, sin traducir.
 */
export function LegalText({ text, headingClassName = "mt-6 text-[0.95rem] font-semibold first:mt-0", edit }: { text: string; headingClassName?: string; edit?: string }) {
  if (edit) return <EditableLegalText text={text} headingClassName={headingClassName} doc={edit} />;
  return (
    <div className="space-y-3 text-[0.92rem] leading-relaxed">
      {parseLegalText(text).map((b, i) =>
        b.kind === "heading" ? (
          <h3 key={i} className={headingClassName}><Tr s={b.text} /></h3>
        ) : b.kind === "list" ? (
          <ul key={i} className="list-disc space-y-1.5 pl-5">
            {b.items.map((item, j) => <li key={j}><Tr s={item} /></li>)}
          </ul>
        ) : (
          <p key={i}><Tr s={b.text} /></p>
        ),
      )}
    </div>
  );
}

function EditableLegalText({ text, headingClassName, doc }: { text: string; headingClassName: string; doc: string }) {
  // Las viñetas seguidas, juntas en su lista (como al verla).
  const groups: ({ kind: "one"; b: LegalSourceBlock; i: number } | { kind: "list"; items: { b: LegalSourceBlock; i: number }[] })[] = [];
  legalSourceBlocks(text).forEach((b, i) => {
    const last = groups[groups.length - 1];
    if (b.kind === "item") {
      if (last?.kind === "list") last.items.push({ b, i });
      else groups.push({ kind: "list", items: [{ b, i }] });
    } else groups.push({ kind: "one", b, i });
  });
  const mark = (b: LegalSourceBlock, i: number) => ({ "data-edit": `l:${doc}:${i}`, "data-edit-orig": b.text, "data-edit-multi": "" });
  return (
    <div className="space-y-3 text-[0.92rem] leading-relaxed">
      {groups.map((g) =>
        g.kind === "list" ? (
          <ul key={`l${g.items[0].i}`} className="list-disc space-y-1.5 pl-5">
            {g.items.map(({ b, i }) => (
              <li key={i}><span {...mark(b, i)}>{b.text}</span></li>
            ))}
          </ul>
        ) : g.b.kind === "heading" ? (
          <h3 key={g.i} className={headingClassName}><span {...mark(g.b, g.i)}>{g.b.text}</span></h3>
        ) : (
          <p key={g.i}><span {...mark(g.b, g.i)}>{g.b.text}</span></p>
        ),
      )}
    </div>
  );
}
