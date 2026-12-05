"use client";

import type { ComponentProps } from "react";
import { AutomaticEmailEditor } from "../newsletter/automatizaciones/emails/[trigger]/editor";
import { CanvaBar, CanvaShell } from "./canva-ui";
import { PagesMenu } from "./pages-menu";
import { useDevice } from "./web-frame";
import type { CanvaMenu } from "./web-pages";
import { Tr } from "@/lib/i18n/client-panel";

/**
 * Un email automático dentro de Mi página (su grupo «Emails» en «Mis páginas»): se escribe encima, como en
 * Newsletter › Automatizaciones, con los colores y las letras de la web. Se guarda con su botón.
 */
export function EmailCanva({ page, label, description, menu, personal, viewHref, editor }: { page: string; label: string; description: string; menu: CanvaMenu; personal: boolean; viewHref: string; editor: ComponentProps<typeof AutomaticEmailEditor> }) {
  const [device, setDevice] = useDevice();
  return (
    <CanvaShell
      device={device}
      live={
        <div className="h-full overflow-y-auto px-4 pb-24 pt-20 sm:px-8">
          <div className="mx-auto max-w-3xl">
            <h1 className="display text-[2rem] leading-tight"><Tr s={label} /></h1>
            <p className="mb-6 mt-1 text-sm text-muted"><Tr s={description} /></p>
            <AutomaticEmailEditor {...editor} />
          </div>
        </div>
      }
      bar={
        <CanvaBar
          menu={<PagesMenu pages={menu.pages} current={page} personal={personal} initialOpen={menu.initialOpen} hide={menu.hide} emails={menu.emails} />}
          state={{ kind: "idle" }}
          viewHref={viewHref}
          device={device}
          setDevice={setDevice}
          idle="Escribe encima del email y guárdalo con su botón"
        />
      }
    />
  );
}
