import { create } from 'zustand';

interface Toast { id: number; text: string; kind: 'info' | 'error' | 'ok' }
interface UI {
  toasts: Toast[];
  modal: null | 'export' | 'record' | 'library-manage';
  libraryTab: string;
  side: 'library' | 'inspector';
  setSide(s: 'library' | 'inspector'): void;
  toast(text: string, kind?: Toast['kind']): void;
  setModal(m: UI['modal']): void;
  setLibraryTab(t: string): void;
}
let n = 0;
export const useUI = create<UI>((set) => ({
  toasts: [],
  modal: null,
  libraryTab: 'music',
  side: 'library',
  setSide: (side) => set({ side }),
  toast: (text, kind = 'info') => {
    const id = ++n;
    set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 6000 : 3000);
  },
  setModal: (modal) => set({ modal }),
  setLibraryTab: (libraryTab) => set({ libraryTab, side: 'library' }),
}));
export const toast = (t: string, k?: Toast['kind']) => useUI.getState().toast(t, k);
