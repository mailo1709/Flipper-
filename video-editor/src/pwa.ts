import { registerSW } from 'virtual:pwa-register';

export const APP_VERSION = __APP_VERSION__;
export const BUILD_DATE = __BUILD_DATE__;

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
    // Neue Version liegt bereit → Banner anzeigen (kein automatisches Neuladen mitten im Schnitt)
    onNeedRefresh: () => set({ needRefresh: true }),
    onRegisteredSW: (_url, reg) => {
      if (reg?.active) set({ offlineReady: true });
      if (!reg) return;
      // Stündlich und beim Zurückkehren in die App nach Updates sehen – nur wenn online
      const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
      setInterval(check, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    },
  });
}
export function onSwState(fn: (s: SwState) => void) { listeners.add(fn); fn(state); return () => listeners.delete(fn); }
/** Neue Version aktivieren und neu laden (vorher speichern!) */
export function applyUpdate() {
  let done = false;
  const reload = () => { if (!done) { done = true; window.location.reload(); } };
  navigator.serviceWorker?.addEventListener('controllerchange', reload);
  update?.(true);
  setTimeout(reload, 3000); // Rückfall, falls kein controllerchange kommt
}
