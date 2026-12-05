// Zustand der Farbseite (nur Anzeige, wird nicht im Projekt gespeichert)
import { create } from 'zustand';

export type ScopeKind = 'wave' | 'parade' | 'vector' | 'hist';
export type ColorTab = 'looks' | 'basis' | 'fenster' | 'raeder' | 'kurven' | 'hsl' | 'auswahl';

interface ColorUI {
  /** Vorher/Nachher-Vergleich in der Vorschau */
  compare: boolean;
  split: number;
  scope: ScopeKind;
  tab: ColorTab;
  /** Pipette aktiv: nächstes Tippen in die Vorschau misst die Farbe */
  picking: null | ((rgb: [number, number, number]) => void);
  /** Pipette misst die Farbe ohne Farbkorrektur (Farbseite) oder so, wie man sie sieht (Farbwähler) */
  pickRaw: boolean;
  /** Referenzbild für den Vergleich (nur in dieser Sitzung) */
  refUrl: string | null;
  /** Reiter „Bereich“ offen → Griffe in der Vorschau zeigen */
  winEdit: boolean;
  set(p: Partial<Omit<ColorUI, 'set'>>): void;
}
export const useColor = create<ColorUI>((set) => ({
  compare: false, split: 0.5, scope: 'wave', tab: 'basis', picking: null, pickRaw: true, refUrl: null, winEdit: false,
  set: (p) => set(p),
}));

// Messanzeigen bekommen nach jedem Vorschau-Bild ein kleines Abbild
type Frame = { px: Uint8Array; w: number; h: number };
const listeners = new Set<(f: Frame) => void>();
let last: Frame | null = null;
export function onScopeFrame(fn: (f: Frame) => void) { listeners.add(fn); if (last) fn(last); return () => { listeners.delete(fn); }; }
export const scopeTap = {
  want: () => listeners.size > 0,
  send: (px: Uint8Array, w: number, h: number) => { last = { px, w, h }; listeners.forEach((f) => f(last!)); },
};
