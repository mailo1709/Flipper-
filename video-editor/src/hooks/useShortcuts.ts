import { useEffect } from 'react';
import { useUI } from '../store/uiStore';
import { buildMap, comboOf } from './keymap';

/** Tastaturkürzel (Magic Keyboard / Smart Keyboard am iPad) – Belegung frei änderbar (Einstellungen → Tastatur) */
export function useShortcuts() {
  useEffect(() => {
    let map = buildMap();
    const onStorage = () => { map = buildMap(); };
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        if (e.key === 'Escape') el.blur();
        return;
      }
      if (useUI.getState().modal) return;
      const combo = comboOf(e);
      const a = combo && map.get(combo);
      if (!a) return;
      e.preventDefault();
      a.run();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('seacut-keys', onStorage);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('seacut-keys', onStorage); };
  }, []);
}
