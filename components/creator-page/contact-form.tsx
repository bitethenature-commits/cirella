"use client";

import { Loader2, Mail, Send } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { useCreatorBranding, usePersonalMode } from "./branding-context";
import { SiteText } from "./site-text";
import { SentEnvelope } from "./sent-envelope";
import { sendContactMessage, type ContactState } from "./contact-actions";
import { Tr, useT } from "@/lib/i18n/client";
import type { PageConfig } from "@/lib/page-config";

/**
 * «Escríbeme» de sus páginas (un botón de un bloque que lleva a un email): en lugar de abrir el programa de correo,
 * abre aquí mismo una carta con nombre, email y mensaje que le llega a ella por email (contact-actions.ts). Al
 * enviarla, las gracias en su sitio. `look`: el botón dorado de las páginas sin cajas o el sencillo de las cajas.
 */
export function ContactForm({
  username,
  label,
  look,
  page,
  anchor,
  buttonClassName = "",
  wrapClassName,
  placeholder,
  site,
}: {
  username: string;
  label: string;
  /** El botón: el dorado de las páginas sin cajas, el sencillo de las cajas o el lleno (la página de un regalo). */
  look: "sacred" | "ghost" | "solid";
  page?: string;
  /** Su ancla (p. ej. «escribeme»): llegar con #escribeme, o tocar un enlace a él, la abre. */
  anchor?: string;
  buttonClassName?: string;
  /** Lo que envuelve al botón (sin él, centrado como en las páginas). */
  wrapClassName?: string;
  /** El texto de ayuda del mensaje (sin él, «Cuéntame en qué momento estás…»). */
  placeholder?: string;
  /** Su nombre, sus textos y si es la web personal, cuando la página no los da (la portada no pasa por app/[username]/layout). */
  site?: { displayName: string; texts?: PageConfig["texts"]; personal: boolean };
}) {
  const t = useT();
  const branding = useCreatorBranding();
  const personalCtx = usePersonalMode();
  const personal = site?.personal ?? personalCtx;
  const texts = site?.texts ?? branding?.config.texts;
  const owner = site?.displayName ?? branding?.config.displayName ?? "";
  const first = owner.trim().split(/\s+/)[0] || owner;
  const [open, setOpen] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  // Sin marcar: el consentimiento para las novedades lo da ella (RGPD).
  const [newsletter, setNewsletter] = useState(false);
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContactMessage, undefined);
  const box = useRef<HTMLDivElement>(null);
  const legalHref = `${personal ? "/legal" : `/${username}/legal`}#privacidad`;

  // Con ancla: se abre al llegar con ella en la dirección o al tocar un enlace a ella (la tarjeta, la barra del móvil).
  useEffect(() => {
    if (!anchor) return;
    const check = () => {
      if (window.location.hash === `#${anchor}`) setOpen(true);
    };
    check();
    // Al llegar desde otra página, la dirección con #escribeme puede ponerse justo después.
    const later = window.setTimeout(check, 50);
    window.addEventListener("hashchange", check);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener("hashchange", check);
    };
  }, [anchor]);

  // Al abrirla, la carta a la vista y el cursor en el nombre.
  useEffect(() => {
    if (!open) return;
    box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    box.current?.querySelector<HTMLInputElement>("input[name=name]")?.focus({ preventScroll: true });
  }, [open]);

  if (state?.sent)
    return (
      <div id={anchor} className="cp-letter mx-auto mt-8 max-w-lg px-6 py-10 text-center" role="status" data-contact-sent>
        <SentEnvelope className="!w-[9.5rem]" />
        <p className="cp-eyebrow mt-7"><SiteText texts={texts} k="pg.sent.eyebrow" /></p>
        <p className="cp-display mt-3 text-[2rem] leading-tight"><SiteText texts={texts} k="pg.contact.sentTitle" vars={{ nombre: state.sent.name.split(/\s+/)[0] }} /></p>
        <p className="cp-muted mx-auto mt-3 max-w-sm leading-relaxed"><SiteText texts={texts} k="pg.contact.sentText" />{" "}<strong style={{ color: "var(--c-text)" }}>{state.sent.email}</strong>.</p>
        <p className="cp-letter-greeting mt-5"><SiteText texts={texts} k="pg.request.signoff" />{" "}<Tr s={first} /></p>
        {state.sent.newsletter && <p className="cp-muted mx-auto mt-4 max-w-sm text-sm"><Tr s={"Y para las novedades: te he enviado un email para que confirmes tu suscripción."} /></p>}
        <p className="cp-faint mt-5 text-xs"><SiteText texts={texts} k="pg.sent.spam" /></p>
      </div>
    );

  return (
    <>
      {!open && (
        <div id={anchor} className={wrapClassName ?? (look === "sacred" ? "mt-8 flex justify-center" : "")}>
          <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className={`${look === "sacred" ? "cp-sacred-btn" : look === "solid" ? "cp-btn mt-5" : "cp-btn-ghost mt-5"} ${buttonClassName}`}>
            {look === "sacred" ? (
              <span className="cp-sacred-label">
                <Mail className="h-5 w-5" strokeWidth={1.3} />
                <Tr s={label} />
              </span>
            ) : (
              <>
                <Mail className="h-4 w-4 opacity-70" />
                <Tr s={label} />
              </>
            )}
          </button>
        </div>
      )}
      {open && (
        <div ref={box} id={anchor} className="mx-auto mt-8 max-w-lg scroll-mt-24 text-left" data-contact-form>
          <form action={action} className="space-y-4">
            <input type="hidden" name="username" value={username} />
            {page && <input type="hidden" name="page" value={page} />}
            {/* Solo para robots: escondido para las personas. */}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-px w-px opacity-0" />
            <section className="cp-letter space-y-6 px-5 py-7 sm:px-8">
              <div>
                {/* Sin «Querida…»: cada una escribe como quiere. */}
                <label htmlFor="contact-message" className="block"><span className="cp-faint text-[0.7rem] uppercase tracking-[0.18em]"><Tr s={"Tu mensaje"} /></span></label>
                <textarea
                  id="contact-message"
                  name="message"
                  required
                  rows={5}
                  maxLength={3000}
                  className="cp-letter-text mt-2"
                  placeholder={t(placeholder ?? "Cuéntame en qué momento estás y en qué te puedo acompañar…")}
                />
              </div>
              <div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="cp-faint text-[0.7rem] uppercase tracking-[0.18em]"><Tr s={"Tu nombre"} /></span>
                    <input name="name" required minLength={2} maxLength={80} autoComplete="name" className="cp-letter-field" placeholder={t("Cómo te llamas")} />
                  </label>
                  <label className="block">
                    <span className="cp-faint text-[0.7rem] uppercase tracking-[0.18em]"><Tr s={"Tu email"} /></span>
                    <input name="email" type="email" required autoComplete="email" className="cp-letter-field" placeholder={t("Donde te respondo")} />
                  </label>
                </div>
              </div>
            </section>
            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 px-1 py-1 text-xs leading-relaxed" style={{ color: "var(--c-muted)" }}>
              <input type="checkbox" name="privacy" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--c-accent)]" />
              <span><Tr s={"Acepto que"} />{" "}{owner}{" "}<Tr s={"use mis datos para responder a este mensaje."} />{" "}
                <a href={legalHref} target="_blank" rel="noopener" className="underline underline-offset-2" style={{ color: "var(--c-text)" }}><Tr s={"Privacidad"} /></a>
              </span>
            </label>
            {personal && (
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 px-1 py-1 text-xs leading-relaxed" style={{ color: "var(--c-muted)" }}>
                <input type="checkbox" name="newsletter" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--c-accent)]" />
                <span><Tr s={"Quiero recibir también las novedades de"} />{" "}<Tr s={owner} />.</span>
              </label>
            )}
            {state?.error && (
              <p role="alert" className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: "#e8b4ab", background: "color-mix(in oklab, #e05a47 12%, transparent)" }}>
                <Tr s={state.error} />
              </p>
            )}
            <button type="submit" disabled={pending || !privacy} className="cp-btn h-14 w-full text-base disabled:opacity-60">
              {pending ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />{" "}<Tr s={"Enviando tu mensaje…"} />
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />{" "}<SiteText texts={texts} k="pg.contact.send" vars={{ nombre: first }} />
                </>
              )}
            </button>
            {!privacy && <p className="cp-faint text-center text-xs"><Tr s={"Marca la casilla de privacidad para poder enviarlo."} /></p>}
          </form>
        </div>
      )}
    </>
  );
}
