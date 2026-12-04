"use client";
import { useParams, usePathname } from "next/navigation";
import { useCreatorBranding, usePersonalMode, useSignupsOnly } from "@/components/creator-page/branding-context";
import { AFTER_PAYMENT, CreatorErrorPage } from "@/components/creator-page/creator-error-page";
import { ErrorView, useErrorRetry } from "@/components/error-view";
import { useT } from "@/lib/i18n/client";

/** Error en la página pública de una creadora (ficha, checkout, confirmación): con su plantilla. */
export default function CreatorError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  const branding = useCreatorBranding();
  const personal = usePersonalMode();
  const signupsOnly = useSignupsOnly();
  const pathname = usePathname();
  const params = useParams<{ username: string }>();
  const onRetry = useErrorRetry(error, reset);
  const afterPayment = /\/(checkout|gracias)(\/|$)/.test(pathname ?? "");

  if (!branding)
    return (
      <ErrorView
        dark
        title={t("Algo ha fallado al cargar esta página")}
        text={t("No es culpa tuya. Vuelve a intentarlo en unos segundos.")}
        extra={afterPayment ? AFTER_PAYMENT : undefined}
        digest={error.digest}
        onRetry={onRetry}
        homeHref={personal ? "/" : `/${params.username ?? ""}`}
        homeLabel="Volver"
      />
    );

  return <CreatorErrorPage branding={branding} personal={personal} signupsOnly={signupsOnly} afterPayment={afterPayment} digest={error.digest} onRetry={onRetry} />;
}
