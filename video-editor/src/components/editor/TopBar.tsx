import { useProject, saveNow } from '../../store/projectStore';
import { useUI } from '../../store/uiStore';
import { pause } from '../../engine/player';
import { stopPreview } from '../LibraryPanel';

export default function TopBar() {
  const name = useProject((s) => s.project?.name ?? '');
  const dirty = useProject((s) => s.dirty);
  const back = async () => {
    pause();
    stopPreview();
    await saveNow();
    useUI.getState().setPanel(null);
    useProject.getState().close();
  };
  return (
    <header className="flex items-center gap-1 px-1 bg-ink-900 shrink-0" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <button className="w-11 h-11 grid place-items-center text-2xl" onClick={back} aria-label="Zurück zu Projekten" data-testid="back">✕</button>
      <input className="bg-transparent font-semibold text-sm px-2 h-11 rounded-lg focus:bg-ink-800 outline-none min-w-0 flex-1" value={name}
        onChange={(e) => useProject.getState().rename(e.target.value)} aria-label="Projektname" />
      <span className="text-[10px] text-slate-500 whitespace-nowrap">{dirty ? '…' : '✓'}</span>
      <button className="btn-primary !rounded-full !px-4 h-9 mx-1" onClick={() => useUI.getState().setModal('export')} data-testid="export">Export</button>
    </header>
  );
}
