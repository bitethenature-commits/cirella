"use client";

import { ArrowRight, GraduationCap, Moon, Loader2, MessagesSquare, Package, UserPlus } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Flash } from "@/components/ui/flash";
import type { AccessEndChoice } from "@/lib/access-end";
import { grantAccess, type ActionState } from "../../productos/actions";
import { AccessEndFields } from "../../productos/[id]/access-manager";
import { Tr, useT } from "@/lib/i18n/client-panel";

export type GiveProduct = {
  id: string;
  title: string;
  /** session: un taller o un círculo, que se da desde «Dar una plaza»; el resto, aquí. */
  kind: "course" | "membership" | "digital" | "session";
  published: boolean;
  /** Membresía: «month» | «year». */
  billingInterval?: string | null;
};

const GROUPS: { kind: GiveProduct["kind"]; label: string; icon: typeof Package }[] = [
  { kind: "course", label: "Cursos", icon: GraduationCap },
  { kind: "membership", label: "Membresías", icon: MessagesSquare },
  { kind: "digital", label: "Productos digitales", icon: Package },
  { kind: "session", label: "Talleres y círculos", icon: Moon },
];

/**
 * «Dar acceso»: a cualquiera que haya hablado contigo, sin formulario previo. Eliges qué (curso, membresía o
 * producto digital), escribes su nombre y su email, y le llega el email para entrar. Una plaza de un taller o
 * un círculo va por «Dar una plaza».
 */
export function GiveAccessForm({ products, customers, timeZone, initialEmail, initialProductId, membersNote }: { products: GiveProduct[]; customers: { name: string; email: string }[]; timeZone: string; initialEmail?: string; initialProductId?: string; membersNote?: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<ActionState, FormData>(grantAccess, undefined);
  const [productId, setProductId] = useState(products.find((p) => p.id === initialProductId)?.id ?? products.find((p) => p.kind !== "session")?.id ?? products[0]?.id ?? "");
  const known = customers.find((c) => c.email === initialEmail);
  const [name, setName] = useState(known?.name ?? "");
  const [email, setEmail] = useState(initialEmail ?? "");
  const periodChoice = (p: GiveProduct | undefined): AccessEndChoice => (p?.kind === "membership" ? (p.billingInterval === "year" ? "1y" : "1m") : "none");
  const [choice, setChoice] = useState<AccessEndChoice>(() => periodChoice(products.find((p) => p.id === productId)));
  const [date, setDate] = useState("");
  // Lo normal es que te lo pagara en otra web (Bizum, PayPal…): entonces se le pide la casilla al entrar.
  const [payment, setPayment] = useState<"gift" | "paid_elsewhere">("paid_elsewhere");
  const chosen = products.find((p) => p.id === productId) ?? null;
  const dated = chosen?.kind === "session";

  const pickEmail = (v: string) => {
    setEmail(v);
    const c = customers.find((x) => x.email === v.trim().toLowerCase());
    if (c && !name) setName(c.name);
  };

  return (
    <div className="space-y-6">
      {products.length === 1 ? (
        // Una sola opción (la suscripción de los círculos, o la única membresía): no hay nada que elegir.
        <section className="card p-5 sm:p-6">
          <h2 className="font-semibold"><Tr s={"1 · Le das"} /> «{products[0].title}»</h2>
          {!products[0].published && <p className="mt-1 text-xs text-muted"><Tr s={"Está en borrador: todavía no sale en tu web."} /></p>}
        </section>
      ) : (
      <section className="card space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold"><Tr s={"1 · ¿Qué le das?"} /></h2>
        {GROUPS.map((g) => {
          const items = products.filter((p) => p.kind === g.kind);
          if (!items.length) return null;
          return (
            <div key={g.kind}>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted">
                <g.icon className="h-3.5 w-3.5" /> <Tr s={g.label} />
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {items.map((p) => {
                  const on = p.id === productId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setProductId(p.id);
                        setChoice(periodChoice(p));
                      }}
                      aria-pressed={on}
                      className={`rounded-2xl border px-3 py-2.5 text-left text-sm transition ${on ? "border-ink bg-ink text-cream" : "border-line hover:border-ink/40"}`}
                    >
                      <span className="block font-medium leading-snug">{p.title}</span>
                      {!p.published && <span className={`text-xs ${on ? "text-cream/70" : "text-muted"}`}><Tr s={"Borrador"} /></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
      )}

      {chosen && dated ? (
        <section className="card space-y-3 p-5 sm:p-6">
          <h2 className="font-semibold"><Tr s={"2 · Su plaza"} /></h2>
          <p className="text-sm text-muted"><Tr s={"Un taller o un círculo se da con su plaza: desde «Dar una plaza», con «"} />{chosen.title}<Tr s={"» ya elegido."} /></p>
          <Link href={`/panel/solicitudes/dar/sesion?producto=${chosen.id}${email ? `&email=${encodeURIComponent(email)}` : ""}`} className="btn btn-primary"><Tr s={"Continuar"} />{" "}<ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      ) : chosen ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => action(fd));
          }}
          className="card space-y-4 p-5 sm:p-6"
        >
          <h2 className="font-semibold"><Tr s={"2 · ¿A quién?"} /></h2>
          <Flash ok={state?.ok} error={state?.error} />
          <input type="hidden" name="productId" value={chosen.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="give-email"><Tr s={"Email"} /></label>
              <input id="give-email" name="email" type="email" required list="give-customers" value={email} onChange={(e) => pickEmail(e.target.value)} className="input" placeholder={t("su@email.com")} autoComplete="off" />
              <datalist id="give-customers">
                {customers.map((c) => (
                  <option key={c.email} value={c.email}>{c.name}</option>
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label" htmlFor="give-name"><Tr s={"Nombre"} /></label>
              <input id="give-name" name="name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder={t("Su nombre")} />
            </div>
          </div>
          <fieldset>
            <legend className="field-label"><Tr s={"¿Cómo lo consiguió?"} /></legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([
                ["paid_elsewhere", "Me lo pagó (Bizum, PayPal…)"],
                ["gift", "Es un regalo"],
              ] as const).map(([value, label]) => (
                <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-white px-3 text-sm has-[:checked]:border-ink">
                  <input type="radio" name="payment" value={value} checked={payment === value} onChange={() => setPayment(value)} className="h-4 w-4 accent-ink" />
                  <Tr s={label} />
                </label>
              ))}
            </div>
            <p className="field-hint">
              {payment === "paid_elsewhere"
                ? t("La primera vez que entre, le pediremos que confirme que quiere empezar ya y que sabe que así pierde el derecho de devolución. Le llega una copia por email.")
                : t("Un regalo no tiene nada que devolver: entra directamente.")}
            </p>
          </fieldset>
          <AccessEndFields timeZone={timeZone} idPrefix="give" choice={choice} setChoice={setChoice} date={date} setDate={setDate} />
          <p className="text-xs text-muted"><Tr s={"Le llega un email con el enlace para entrar a «"} />{chosen.title}<Tr s={"». No necesita contraseña ni rellenar nada."} /></p>
          {chosen.kind === "membership" && (
            <p className="rounded-xl bg-sand px-3 py-2 text-xs text-muted"><Tr s={"5 días antes de que venza le llega un email para renovar. Ese día se bloquea sola."} />{" "}<Tr s={membersNote ?? "En Membresía › Miembros ves la cuenta atrás y renuevas con el tick verde cuando pague."} /></p>
          )}
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}{" "}<Tr s={"Dar acceso"} /></button>
        </form>
      ) : null}
    </div>
  );
}
