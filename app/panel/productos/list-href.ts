/**
 * Ya no hay página «Productos»: cada cosa se lleva desde su sitio. Lecturas y sesiones 1:1 en
 * «Lecturas y sesiones», los círculos en «Círculos de la Luna», los cursos en Cursos y las membresías
 * en Comunidad. Aquí, adónde vuelve cada producto.
 */
export function productListHref(p: { type: string; groupSession?: boolean | null; moonCircle?: boolean | null }): string {
  if (p.type === "COURSE") return "/panel/cursos";
  // La membresía de los círculos se lleva en «Círculos de la Luna»; las demás, en Membresía.
  if (p.type === "MEMBERSHIP") return p.moonCircle ? "/panel/circulos" : "/panel/comunidad";
  if (p.type === "SESSION" && p.groupSession) return "/panel/circulos";
  return "/panel/sesiones";
}

export function productListLabel(p: { type: string; groupSession?: boolean | null; moonCircle?: boolean | null }): string {
  const labels: Record<string, string> = { "/panel/cursos": "Cursos", "/panel/comunidad": "Membresía", "/panel/circulos": "Círculos de la Luna", "/panel/sesiones": "Lecturas y sesiones" };
  return labels[productListHref(p)] ?? "Volver";
}
