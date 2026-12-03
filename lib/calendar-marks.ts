/**
 * Grupos de cuerpos del cielo (planetas, Luna, asteroides y puntos). Sin dependencias: lib/astro-calendar.ts
 * marca con ellos cada línea del cielo.
 */
export const ASTRO_GROUPS = ["planets", "moon", "asteroids", "points"] as const;
export type AstroGroup = (typeof ASTRO_GROUPS)[number];
