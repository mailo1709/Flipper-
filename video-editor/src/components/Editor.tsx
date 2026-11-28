import { useEffect, useState } from 'react';
import { useProject, saveNow } from '../store/projectStore';
import { useUI } from '../store/uiStore';
import { useShortcuts } from '../hooks/useShortcuts';
import { pause } from '../engine/player';
import LibraryPanel, { stopPreview } from './LibraryPanel';
import Preview from './Preview';
import Inspector from './Inspector';
import Timeline from './Timeline';
import RecorderModal from './RecorderModal';
import ExportModal from './ExportModal';
import StorageBadge from './StorageBadge';

function useWide() {
  const [w, setW] = useState(window.innerWidth);
  useEffect(() => { const f = () => setW(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return w >= 1100;
}

export default function Editor() {
  useShortcuts();
  const project = useProject((s) => s.project)!;
  const dirty = useProject((s) => s.dirty);
  const selectedId = useProject((s) => s.selectedId);
  const modal = useUI((s) => s.modal);
  const setModal = useUI((s) => s.setModal);
  const wide = useWide();
  const [side, setSide] = useState<'library' | 'inspector'>('library');
  const [tlH, setTlH] = useState(() => Math.round(window.innerHeight * 0.36));

  useEffect(() => { if (selectedId && !wide) setSide('inspector'); }, [selectedId, wide]);

  const back = async () => {
    pause();
    stopPreview();
    await saveNow();
    useProject.getState().close();
  };

  // Timeline-Höhe per Griff anpassen
  const onResize = (e: React.PointerEvent) => {
    const startY = e.clientY, startH = tlH;
    const move = (ev: PointerEvent) => setTlH(Math.max(180, Math.min(window.innerHeight * 0.7, startH - (ev.clientY - startY))));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex items-center gap-2 px-3 py-2 border-b border-ink-700 bg-ink-900 shrink-0">
        <button className="btn" onClick={back} data-testid="back">‹ Projekte</button>
        <input className="bg-transparent font-semibold text-sm px-2 py-1 rounded hover:bg-ink-800 focus:bg-ink-800 outline-none min-w-0 flex-1 max-w-xs" value={project.name} onChange={(e) => useProject.getState().rename(e.target.value)} />
        <span className="text-[11px] text-slate-500 w-20">{dirty ? 'speichert …' : '✓ gespeichert'}</span>
        <div className="flex-1" />
        <div className="hidden md:block"><StorageBadge compact /></div>
        <button className="btn-primary !px-5" onClick={() => setModal('export')} data-testid="export">Exportieren</button>
      </header>

      <div className="flex-1 min-h-0 flex">
        {wide ? (
          <>
            <aside className="w-[330px] border-r border-ink-700 bg-ink-900 min-h-0 flex flex-col"><LibraryPanel /></aside>
            <main className="flex-1 min-w-0 p-2"><Preview /></main>
            <aside className="w-[310px] border-l border-ink-700 bg-ink-900 min-h-0"><Inspector /></aside>
          </>
        ) : (
          <>
            <aside className="w-[46%] max-w-[420px] border-r border-ink-700 bg-ink-900 min-h-0 flex flex-col">
              <div className="flex p-1 gap-1 shrink-0">
                <button className={`flex-1 ${side === 'library' ? 'chip-on' : 'chip'} !py-1.5`} onClick={() => setSide('library')}>Mediathek</button>
                <button className={`flex-1 ${side === 'inspector' ? 'chip-on' : 'chip'} !py-1.5`} onClick={() => setSide('inspector')}>Bearbeiten</button>
              </div>
              <div className="flex-1 min-h-0">{side === 'library' ? <LibraryPanel /> : <Inspector />}</div>
            </aside>
            <main className="flex-1 min-w-0 p-2"><Preview /></main>
          </>
        )}
      </div>

      <div className="h-2 bg-ink-800 hover:bg-ink-600 cursor-row-resize shrink-0 touch-none flex items-center justify-center" onPointerDown={onResize}>
        <div className="w-12 h-1 rounded bg-ink-500" />
      </div>
      <div style={{ height: tlH }} className="shrink-0 min-h-0"><Timeline /></div>

      {modal === 'record' && <RecorderModal onClose={() => setModal(null)} />}
      {modal === 'export' && <ExportModal onClose={() => setModal(null)} />}
    </div>
  );
}
