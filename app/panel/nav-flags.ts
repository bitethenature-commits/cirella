import "server-only";
import { cache } from "react";
import { hasPaymentProvider } from "@/lib/payments";
import { prisma } from "@/lib/db";
import { REQUESTED } from "@/lib/requests";
import { isPersonalMode } from "@/lib/site-mode";
import { tenantDb } from "@/lib/tenant";
import { PLATFORM_NAV_FLAGS, type PanelNavFlags } from "./nav-items";

/**
 * Qué enseña el menú del panel (una consulta por petición): en modo personal, «Ventas» si la web cobra, y el
 * número de lo que espera respuesta en Personas: las solicitudes y los mensajes nuevos (las cartas de «Escríbeme»).
 */
export const panelNavFlags = cache(async (creatorId: string): Promise<PanelNavFlags> => {
  const db = tenantDb(creatorId);
  const [requests, messages] = await Promise.all([db.order.count({ where: { status: REQUESTED } }), prisma.contactMessage.count({ where: { creatorId, readAt: null } })]);
  const pending = requests + messages;
  const badges = pending ? { "/panel/clientes": pending } : undefined;
  if (!isPersonalMode()) return { ...PLATFORM_NAV_FLAGS, badges };
  return { personal: true, sales: hasPaymentProvider(), badges };
});
