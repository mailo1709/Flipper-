// Auswahl-Modus der Mediathek (mehrere Medien antippen → löschen, umbenennen, ersetzen)
import { create } from 'zustand';

interface SelState {
  on: boolean;
  ids: Set<string>;
  setOn(on: boolean): void;
  toggle(id: string): void;
  setAll(ids: string[]): void;
  clear(): void;
}
export const useSelection = create<SelState>((set) => ({
  on: false, ids: new Set(),
  setOn: (on) => set({ on, ids: new Set() }),
  toggle: (id) => set((s) => { const ids = new Set(s.ids); if (ids.has(id)) ids.delete(id); else ids.add(id); return { ids }; }),
  setAll: (ids) => set({ ids: new Set(ids) }),
  clear: () => set({ ids: new Set() }),
}));

/** Info-/Bearbeiten-Fenster für ein Medium */
export const useItemSheet = create<{ id: string | null; open(id: string | null): void }>((set) => ({ id: null, open: (id) => set({ id }) }));
