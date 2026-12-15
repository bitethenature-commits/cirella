"use client";

import { useEffect, useSyncExternalStore } from "react";
import { focusCss, type FocusMap, type FocusPoint } from "@/lib/image-focus";

/**
 * Los encuadres de las fotos (lib/image-focus.ts) en la página: una <style> con una regla por foto. Lo que se mueve
 * al encuadrar se ve al momento (setLocalFocus) en todos los sitios donde sale la foto, también dentro del marco de
 * «Mi página» (copia los estilos de <head>: por eso va además una copia allí).
 */
let current: FocusMap = {};
let seeded: FocusMap | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

/** Mover el encuadre de una foto en la página (sin guardar). En el centro, se quita. */
export function setLocalFocus(key: string, point: FocusPoint) {
  const next = { ...current };
  if (point[0] === 50 && point[1] === 50) delete next[key];
  else next[key] = point;
  current = next;
  emit();
}

/** El encuadre que tiene ahora una foto (el centro si no tiene). */
export function getLocalFocus(key: string): FocusPoint {
  return current[key] ?? [50, 50];
}

export function ImageFocusStyle({ initial }: { initial: FocusMap }) {
  // Lo guardado (al cargar y cada vez que el servidor manda lo nuevo).
  if (seeded !== initial) {
    seeded = initial;
    current = initial;
  }
  const map = useSyncExternalStore(subscribe, () => current, () => initial);
  const css = focusCss(map);
  useEffect(() => {
    let el = document.getElementById("foto-encuadre") as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement("style");
      el.id = "foto-encuadre";
      document.head.appendChild(el);
    }
    if (el.textContent !== css) el.textContent = css;
  }, [css]);
  return css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null;
}
