"use client";
import { Paintbrush } from "lucide-react";
import { useEffect, useState } from "react";
import { hasHintCookie } from "@/lib/auth-utils";
import { splitLocale } from "@/lib/i18n/config";
import { PRODUCT_SECTIONS } from "@/lib/public-paths";
import { asSectionPage } from "@/lib/site-sections";
import { LIVE_DESIGN_PARAM } from "./live-design";

/**
 * «Diseñar», abajo a la derecha de la web: solo lo ve la dueña con su sesión abierta. Lleva a Mi página
 * (app/panel/pagina) con la página en la que está ya abierta: la portada, una suya, una de las que se crean solas, la
 * legal, la ficha o la solicitud de un producto, una publicación, un aviso, un regalo o entrar. La página pública sigue
 * en caché: se pregunta en el navegador (y solo si hay sesión, por la cookie de pista).
 */
export function CanvaButton({ username, personal }: { username: string; personal: boolean }) {
  const [owner, setOwner] = useState(false);
  const [href, setHref] = useState("/panel/pagina");
  useEffect(() => {
    // Ni en la vista en vivo del editor de Diseño.
    if (!hasHintCookie(document.cookie) || new URLSearchParams(window.location.search).has(LIVE_DESIGN_PARAM)) return;
    let alive = true;
    fetch(`/api/canva?u=${encodeURIComponent(username)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { owner: false }))
      .then((d: { owner?: boolean }) => alive && setOwner(!!d.owner))
      .catch(() => {});
    // Al pulsarlo se mira dónde está en ese momento (también si ha cambiado de página sin recargar).
    const update = () => setHref(designHref(username, personal));
    update();
    window.addEventListener("popstate", update);
    window.addEventListener("hashchange", update);
    return () => {
      alive = false;
      window.removeEventListener("popstate", update);
      window.removeEventListener("hashchange", update);
    };
  }, [username, personal]);
  if (!owner) return null;
  return (
    <a
      href={href}
      onClick={(e) => {
        e.currentTarget.href = designHref(username, personal);
      }}
      className="fixed bottom-[max(env(safe-area-inset-bottom),1.25rem)] right-5 z-[70] inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold shadow-[0_12px_30px_-10px_rgb(0_0_0/.55)] transition hover:-translate-y-0.5"
      style={{ background: "linear-gradient(115deg, #f6e7bf 0%, #e3c27f 45%, #c49a52 100%)", color: "#1d1838" }}
      data-canva-button
    >
      <Paintbrush className="h-4 w-4" /> Diseñar
    </a>
  );
}

/** La página de Mi página que corresponde a la de la web en la que está (y, si hay varias para elegir, cuál ver). */
function designHref(username: string, personal: boolean): string {
  const { pagina, vista } = designTarget(username, personal);
  const q = new URLSearchParams();
  if (pagina) q.set("pagina", pagina);
  if (vista) q.set("vista", vista);
  const s = q.toString();
  return `/panel/pagina${s ? `?${s}` : ""}`;
}

function designTarget(username: string, personal: boolean): { pagina?: string; vista?: string } {
  // Sin /en ni /es delante: es la misma página en otro idioma.
  const path = splitLocale(window.location.pathname).path;
  const search = new URLSearchParams(window.location.search);
  const hash = window.location.hash.slice(1);
  const seg = path.split("/").filter(Boolean).map(decodeURIComponent);
  // Lo que se ve abajo en Mi página: la misma dirección (sin idioma).
  const here = (extra = "") => `${path}${extra}`;

  // Entrar (en la web personal, /area/login; en la plataforma, /<usuaria>/login).
  const login = personal ? seg[0] === "area" && seg[1] === "login" && seg.length === 2 : seg[0] === username && seg[1] === "login" && seg.length === 2;
  if (login) {
    const modo = search.get("modo");
    if (modo === "contrasena" || modo === "olvido" || modo === "nueva") return { pagina: "_contrasena", vista: here(`?modo=${modo}`) };
    return { pagina: "_entrar", vista: here(modo === "alta" ? "?modo=alta" : "") };
  }

  const rest = personal ? seg : seg[0] === username ? seg.slice(1) : null;
  if (!rest || !rest.length) return {};
  const [a, b] = rest;

  // La legal: la parte que se está viendo (por su ancla).
  if (rest.length === 1 && a === "legal") return { pagina: hash === "privacidad" ? "privacidad" : hash === "cookies" ? "cookies" : "aviso-legal" };
  // Una página suya en la plataforma: /<usuaria>/p/<dirección>.
  if (!personal && a === "p" && b) return { pagina: b };
  // Lo de dentro de una sección: una publicación, un aviso del portal o un regalo.
  if (rest.length === 2 && a === "news") return { pagina: "_publicacion", vista: here() };
  if (rest.length === 2 && a === "portal") return { pagina: "_aviso", vista: here() };
  if (rest.length === 2 && a === "gifts") return { pagina: "_regalo", vista: here() };

  // Un producto: en la web personal, /<sección>/<producto>; en la plataforma, /<usuaria>/<producto>.
  const product = personal ? (PRODUCT_SECTIONS.includes(a) && b ? { base: 2 } : null) : !asSectionPage(a) && a !== "legal" && a !== "news" ? { base: 1 } : null;
  if (product) {
    const sub = rest[product.base];
    const base = `/${rest.slice(0, product.base).map(encodeURIComponent).join("/")}`;
    const prefix = personal ? "" : `/${encodeURIComponent(username)}`;
    const productHref = personal ? base : `${prefix}${base}`;
    if (sub === "request") {
      return search.get("vista") === "enviado" ? { pagina: "_enviado" } : { pagina: "_solicitud", vista: `${productHref}/request` };
    }
    if (rest.length === product.base) {
      if (search.get("vista") === "apuntada") return { pagina: "_apuntada", vista: `${productHref}?vista=apuntada` };
      return { pagina: "_fichas", vista: productHref };
    }
  }

  // Una de las que se crean solas (/courses, /sessions, /1on1…) o, en la web personal, una suya (/<dirección>).
  if (rest.length === 1) {
    const section = asSectionPage(a);
    if (section) return { pagina: section };
    if (personal) return { pagina: a };
  }
  return {};
}
