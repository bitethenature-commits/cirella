import { demoSignIn } from "@/app/(auth)/demo-actions";
import { Tr } from "@/lib/i18n/client";

const DEMO = [
  { email: "ana@cirella.app", label: "Cirella", role: "Creadora · plan Pro" },
  { email: "laura@example.com", label: "Laura Martín", role: "Clienta de Cirella" },
  { email: "admin@cirella.app", label: "Superadmin", role: "Plataforma" },
];

/** Modo personal (con la demo, la dueña es Cirella): sin planes ni plataforma en las etiquetas. */
const DEMO_PERSONAL = [
  { email: "ana@cirella.app", label: "Cirella", role: "Dueña de la web" },
  { email: "laura@example.com", label: "Laura Martín", role: "Alumna" },
  { email: "carla@example.com", label: "Carla Ruiz", role: "Solo círculos de la luna sueltos, sin membresía" },
  { email: "admin@cirella.app", label: "Administración", role: "Envíos y ajustes" },
];

/**
 * «Accesos de demostración»: entrar con un clic en las cuentas de la demo. Solo se pinta con DEMO_MODE (quien
 * lo usa lo comprueba con isDemoMode()); demoSignIn lo vuelve a comprobar. Sale en /login y en el login con el
 * diseño de la web (/area/login).
 */
export function DemoAccounts({ personal, next }: { personal: boolean; next: string }) {
  return (
    <div className="mt-10 rounded-2xl border border-dashed border-line bg-white/60 p-4 text-ink">
      <p className="eyebrow"><Tr s={"Accesos de demostración"} /></p>
      <div className="mt-3 grid gap-2">
        {(personal ? DEMO_PERSONAL : DEMO).map((d) => (
          <form key={d.email} action={demoSignIn}>
            <input type="hidden" name="email" value={d.email} />
            <input type="hidden" name="next" value={next} />
            <button className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5 text-left text-sm transition hover:border-ink/30">
              <span>
                <span className="font-semibold"><Tr s={d.label} /></span>
                <span className="block text-xs text-muted"><Tr s={d.role} /></span>
              </span>
              <span className="shrink-0 text-xs text-muted"><Tr s={"Entrar →"} /></span>
            </button>
          </form>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted"><Tr s={"Contraseña de todas las cuentas:"} />{" "}<code className="rounded bg-sand px-1">demo1234</code></p>
    </div>
  );
}
