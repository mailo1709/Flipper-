import { useEffect } from 'react';
import { useProject } from '../store/projectStore';
import { togglePlay, seek, play, pause } from '../engine/player';
import { addMarker, removeMarkerAt, setRangePoint, clearRange, jumpPoint, selectAll } from '../store/timelineActions';
import { copySelected, pasteAtPlayhead } from '../store/editActions';
import { splitAtPlayhead, deleteSelected, duplicateSelected } from '../store/actions';
import { useUI } from '../store/uiStore';
import { saveNow } from '../store/projectStore';
import { toast } from '../store/uiStore';

// J = rückwärts spulen (Bild für Bild), K = Stopp, L = abspielen
let shuttle: number | null = null;
const stopShuttle = () => { if (shuttle) { clearInterval(shuttle); shuttle = null; } };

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
      if (e.code === 'Space') { e.preventDefault(); stopShuttle(); togglePlay(); }
      else if (!mod && k === 'k') { e.preventDefault(); stopShuttle(); pause(); }
      else if (!mod && k === 'l') { e.preventDefault(); stopShuttle(); if (!st.playing) play(); }
      else if (!mod && k === 'j') {
        e.preventDefault(); pause();
        if (!shuttle) shuttle = window.setInterval(() => { const t = useProject.getState().time; if (t <= 0) stopShuttle(); else seek(t - 1 / 15); }, 66);
      }
      else if (mod && k === 'a') { e.preventDefault(); selectAll(); }
      else if (mod && k === 'c') { e.preventDefault(); copySelected(); }
      else if (mod && k === 'x') { e.preventDefault(); copySelected(); deleteSelected(true); }
      else if (mod && k === 'v') { e.preventDefault(); pasteAtPlayhead(); }
      else if (!mod && k === 'm') { e.preventDefault(); e.shiftKey ? removeMarkerAt() : addMarker(); }
      else if (!mod && k === 'i') { e.preventDefault(); setRangePoint('in'); }
      else if (!mod && k === 'o') { e.preventDefault(); setRangePoint('out'); }
      else if (e.altKey && k === 'x') { e.preventDefault(); clearRange(); }
      else if (k === 'arrowup') { e.preventDefault(); jumpPoint(-1); }
      else if (k === 'arrowdown') { e.preventDefault(); jumpPoint(1); }
      else if (!mod && k === 'v') useUI.getState().setTool('select');
      else if (!mod && k === 'n') useUI.getState().setTool('roll');
      else if (!mod && k === 'y') useUI.getState().setTool('slip');
      else if (!mod && k === 'u') useUI.getState().setTool('slide');
      else if (mod && k === 'z' && e.shiftKey) { e.preventDefault(); st.redo(); }
      else if (mod && k === 'z') { e.preventDefault(); st.undo(); }
      else if (mod && k === 'y') { e.preventDefault(); st.redo(); }
      else if (mod && k === 's') { e.preventDefault(); saveNow().then(() => toast('Gespeichert', 'ok')); }
      else if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); }
      else if (mod && k === 'e') { e.preventDefault(); useUI.getState().setModal('export'); }
      else if ((mod && k === 'b') || (!mod && k === 's')) { e.preventDefault(); splitAtPlayhead(); }
      else if (k === 'backspace' || k === 'delete') { e.preventDefault(); deleteSelected(e.shiftKey); }
      else if (k === 'arrowleft') { e.preventDefault(); seek(st.time - (e.shiftKey ? 1 : 1 / fps)); }
      else if (k === 'arrowright') { e.preventDefault(); seek(st.time + (e.shiftKey ? 1 : 1 / fps)); }
      else if (k === 'home') { e.preventDefault(); seek(0); }
      else if (k === 'end') { e.preventDefault(); const d = st.project?.data; if (d) seek(Math.max(0, ...d.clips.map((c) => c.start + c.duration))); }
      else if (k === '+' || k === '=') st.setZoom(st.zoom * 1.25);
      else if (k === '-') st.setZoom(st.zoom / 1.25);
      else if (k === 'r') useUI.getState().setModal('record');
      else if (k === 'escape') { st.select(null); useUI.getState().setMulti(false); useUI.getState().setTool('select'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
