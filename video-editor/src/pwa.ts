import { registerSW } from 'virtual:pwa-register';

export type SwState = { offlineReady: boolean; needRefresh: boolean };
const listeners = new Set<(s: SwState) => void>();
let state: SwState = { offlineReady: false, needRefresh: false };
const set = (p: Partial<SwState>) => { state = { ...state, ...p }; listeners.forEach((l) => l(state)); };

let update: ((reload?: boolean) => Promise<void>) | null = null;
export function initPwa() {
  if (!('serviceWorker' in navigator)) return;
  update = registerSW({
    immediate: true,
    onOfflineReady: () => set({ offlineReady: true }),
    onNeedRefresh: () => set({ needRefresh: true }),
    onRegisteredSW: (_url, reg) => {
      // Bereits aktiv → offline bereit
      if (reg?.active) set({ offlineReady: true });
    },
  });
}
export function onSwState(fn: (s: SwState) => void) { listeners.add(fn); fn(state); return () => listeners.delete(fn); }
export function applyUpdate() { update?.(true); }
