import { createHash } from "node:crypto";
import { prisma } from "./db";
import { COMING_SOON_SETTING, readComingSoon } from "./coming-soon";

/**
 * Lo que mira middleware.ts (Node) en cada página con «Próximamente»: si está encendido y si quien entra es la dueña.
 * Las dos respuestas se guardan un momento en memoria para no preguntar a la base de datos en cada visita: al
 * encenderlo o apagarlo en el panel tarda unos segundos en notarse. Sin «server-only» ni lib/auth (va en el middleware).
 */
const FLAG_MS = 10_000;
const SESSION_MS = 60_000;
let flag: { on: boolean; until: number } | null = null;
const sessions = new Map<string, { ok: boolean; until: number }>();

export async function comingSoonOn(): Promise<boolean> {
  const now = Date.now();
  if (flag && flag.until > now) return flag.on;
  try {
    const row = await prisma.platformSetting.findUnique({ where: { key: COMING_SOON_SETTING }, select: { value: true } });
    flag = { on: readComingSoon(row?.value).on, until: now + FLAG_MS };
  } catch {
    // Si la base de datos no responde, la web no se cierra por eso.
    flag = { on: false, until: now + 5_000 };
  }
  return flag.on;
}

/** ¿La cookie de sesión es de la dueña (o de una administradora)? Igual que lib/auth.ts: sin caducar, sin bloquear y con el segundo paso hecho. */
export async function isOwnerSession(token: string | undefined, ownerUsername: string): Promise<boolean> {
  if (!token) return false;
  const now = Date.now();
  const id = createHash("sha256").update(token).digest("hex");
  const hit = sessions.get(id);
  if (hit && hit.until > now) return hit.ok;
  let ok = false;
  try {
    const s = await prisma.session.findUnique({
      where: { id },
      select: { expiresAt: true, orderId: true, mfa: true, user: { select: { status: true, isAdmin: true, totpEnabledAt: true, creator: { select: { username: true } } } } },
    });
    ok = !!s && s.expiresAt > new Date() && !s.orderId && s.user.status !== "BLOCKED" && !(s.user.totpEnabledAt && !s.mfa) && (s.user.isAdmin || s.user.creator?.username === ownerUsername);
  } catch {
    ok = false;
  }
  if (sessions.size > 500) sessions.clear();
  sessions.set(id, { ok, until: now + SESSION_MS });
  return ok;
}
