import "server-only";
import { requestClient } from "./client-ip";
import { turnstileEnabled, verifyTurnstile } from "./turnstile";

/** Lo que ve quien no pasa el captcha (components/bot-check.tsx). */
export const BOT_CHECK_ERROR = "No hemos podido comprobar que eres una persona. Vuelve a intentarlo.";

/**
 * ¿Lo ha enviado un bot? Solo con las claves de Turnstile puestas; si Cloudflare no responde, se deja pasar
 * (siguen los límites de lib/limits.ts) para no dejar fuera a nadie por una caída ajena.
 */
export async function failsBotCheck(form: FormData): Promise<boolean> {
  if (!turnstileEnabled()) return false;
  const { ip } = await requestClient();
  return (await verifyTurnstile(String(form.get("turnstile") ?? ""), ip)) === "invalid";
}
