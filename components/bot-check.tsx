"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Turnstile } from "@/components/ui/turnstile";

/**
 * Captcha invisible (Cloudflare Turnstile) de los formularios públicos que envían un email: entrar con enlace,
 * crear cuenta, el portal, la newsletter, el contacto, las solicitudes… Sin él, un bot puede rellenarlos con
 * emails de desconocidos y gastar el cupo diario de emails (y la reputación del dominio).
 *
 * La clave pública llega una vez desde app/layout.tsx (BotCheckProvider); sin claves de Turnstile no sale nada
 * y el servidor no lo pide (lib/bot-check.ts). Va dentro del <form>: pone el token en el campo oculto «turnstile»
 * y, tras cada envío, pide uno nuevo (cada token vale una vez), por si hay que volver a enviarlo.
 */
const KeyContext = createContext<string | null>(null);

export function BotCheckProvider({ siteKey, children }: { siteKey: string | null; children: React.ReactNode }) {
  return <KeyContext.Provider value={siteKey}>{children}</KeyContext.Provider>;
}

export function BotCheck() {
  const siteKey = useContext(KeyContext);
  const [token, setToken] = useState("");
  const [round, setRound] = useState(0);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    // Después de que el formulario lea el token (el envío ya lo ha copiado), uno nuevo para el siguiente intento.
    const onSubmit = () =>
      setTimeout(() => {
        setToken("");
        setRound((n) => n + 1);
      }, 0);
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [siteKey]);

  if (!siteKey) return null;
  return (
    // Sin caja propia (display: contents): no mueve nada del formulario; solo se ve si Cloudflare pide un clic.
    <div className="contents">
      <input ref={ref} type="hidden" name="turnstile" value={token} />
      <Turnstile key={round} siteKey={siteKey} onToken={setToken} note={false} />
    </div>
  );
}
