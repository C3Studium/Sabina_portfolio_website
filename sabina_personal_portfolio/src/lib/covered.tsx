// Stránka je celá zakrytá oknem sekce (layout/section-popup). Scény pod ním
// (podkladový shader, bannery, částice, 3D projekty) nejsou vidět, ale dál
// kreslily každý snímek — grafika pak nestíhala obsah okna.
//
// `useCovered()` je true jen pod oknem; uvnitř okna (CoverInside) vždy false,
// ať jeho vlastní částice a bannery běží.

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

let covered = false;
const listeners = new Set<() => void>();

export function setCovered(next: boolean) {
  if (next === covered) return;
  covered = next;
  // Styly (globals.scss): zakrytá stránka se vůbec nekreslí.
  document.documentElement.toggleAttribute("data-covered", next);
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

const Inside = createContext(false);

/** Obsah okna — to, co stránku zakrývá. */
export function CoverInside({ children }: { children: ReactNode }) {
  return <Inside.Provider value={true}>{children}</Inside.Provider>;
}

export function useCovered() {
  const inside = useContext(Inside);
  const value = useSyncExternalStore(
    subscribe,
    () => covered,
    () => false,
  );
  return value && !inside;
}
