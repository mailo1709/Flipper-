import { useEffect } from 'react';
import { useProject } from '../store/projectStore';
import { togglePlay, seek } from '../engine/player';
import { splitAtPlayhead, deleteSelected, duplicateSelected } from '../store/actions';
import { useUI } from '../store/uiStore';
import { saveNow } from '../store/projectStore';
import { toast } from '../store/uiStore';

/** Tastaturkürzel (Magic Keyboard / Smart Keyboard am iPad) */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        if (e.key === 'Escape') el.blur();
        return;
      }
      if (useUI.getState().modal) return;
      const st = useProject.getState();
      const mod = e.metaKey || e.ctrlKey;
      const fps = st.project?.data.fps ?? 30;
      const k = e.key.toLowerCase();
      if (e.code === 'Space' || k === 'k') { e.preventDefault(); togglePlay(); }
      else if (mod && k === 'z' && e.shiftKey) { e.preventDefault(); st.redo(); }
      else if (mod && k === 'z') { e.preventDefault(); st.undo(); }
      else if (mod && k === 'y') { e.preventDefault(); st.redo(); }
      else if (mod && k === 's') { e.preventDefault(); saveNow().then(() => toast('Gespeichert', 'ok')); }
      else if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); }
      else if (mod && k === 'e') { e.preventDefault(); useUI.getState().setModal('export'); }
      else if ((mod && k === 'b') || (!mod && k === 's')) { e.preventDefault(); splitAtPlayhead(); }
      else if (k === 'backspace' || k === 'delete') { e.preventDefault(); deleteSelected(); }
      else if (k === 'arrowleft') { e.preventDefault(); seek(st.time - (e.shiftKey ? 1 : 1 / fps)); }
      else if (k === 'arrowright') { e.preventDefault(); seek(st.time + (e.shiftKey ? 1 : 1 / fps)); }
      else if (k === 'home') { e.preventDefault(); seek(0); }
      else if (k === 'end') { e.preventDefault(); const d = st.project?.data; if (d) seek(Math.max(0, ...d.clips.map((c) => c.start + c.duration))); }
      else if (k === '+' || k === '=') st.setZoom(st.zoom * 1.25);
      else if (k === '-') st.setZoom(st.zoom / 1.25);
      else if (k === 'r') useUI.getState().setModal('record');
      else if (k === 'escape') st.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
