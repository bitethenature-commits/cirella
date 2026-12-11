"use client";
import { Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { TiersBlock } from "@/lib/page-blocks";
import type { WebTiers } from "@/lib/web-tiers";
import { canvaHref, type SaveState } from "../canva/canva-ui";
import { TiersCanva } from "../canva/tiers-canva";
import { Tr } from "@/lib/i18n/client-panel";

/**
 * «Cartas › En la web»: las tarjetas con el mismo editor que Mi página › Hacerte miembro, dentro del diseño de esa
 * página: lo que se ve es la web tal cual. Cada tarjeta se guarda sola al dejar de escribir. La etiqueta del más
 * completo y el diseño de cada tarjeta (su pincel) se cambian en Mi página. `canAdd`: «Añadir nivel» (no en la
 * membresía de los círculos).
 */
export function CartasWeb({ b, initial, canAdd }: { b: TiersBlock; initial: WebTiers; canAdd: boolean }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  return (
    <div className="space-y-2">
      <p className="flex min-h-5 items-center justify-end gap-1.5 text-xs text-muted" role="status">
        {state.kind === "saving" || state.kind === "pending" ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> <Tr s={"Publicando…"} />
          </>
        ) : state.kind === "ok" ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-500" /> <Tr s={"Publicado"} />
          </>
        ) : state.kind === "error" ? (
          <span className="text-rose"><Tr s={"No se ha guardado:"} />{" "}<Tr s={state.error} /></span>
        ) : null}
      </p>
      <TiersCanva
        b={b}
        data={data}
        setData={setData}
        onDesign={() => router.push(canvaHref("comunidad"))}
        onState={(s) => {
          setState(s);
          // Para que «En el área de alumno» tenga lo último (su nombre, su foto).
          if (s.kind === "ok") router.refresh();
        }}
        canAdd={canAdd}
        after={null}
      />
    </div>
  );
}
