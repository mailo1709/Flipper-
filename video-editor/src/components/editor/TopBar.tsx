import { useProject, saveNow } from '../../store/projectStore';
import { useUI } from '../../store/uiStore';
import { pause } from '../../engine/player';
import { stopPreview } from '../LibraryPanel';
import { usePro } from '../../ui/proStore';
import { useLayout } from '../../ui/useLayout';
import FormatMenu from './FormatMenu';
import { Icon } from '../../ui/icons';

export default function TopBar() {
  const name = useProject((s) => s.project?.name ?? '');
  const dirty = useProject((s) => s.dirty);
  const pro = usePro((s) => s.pro);
  const wide = useLayout() === 'tablet';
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
      <button className="w-10 h-9 rounded-lg bg-ink-800 grid place-items-center shrink-0" onClick={() => useUI.getState().setModal('search')} aria-label="Suchen: Wohin willst du?" title="Suchen (⌘K)" data-testid="search-btn"><Icon id="search" size={18} /></button>
      <FormatMenu />
      {wide && (
        <div className="flex rounded-lg bg-ink-800 p-0.5 text-xs mr-1" data-testid="mode-toggle">
          <button className={`h-8 px-3 rounded-md ${!pro ? 'bg-ink-600 font-semibold' : 'text-slate-400'}`} onClick={() => usePro.getState().setPro(false)} data-testid="mode-simple">Einfach</button>
          <button className={`h-8 px-3 rounded-md ${pro ? 'bg-accent text-ink-950 font-semibold' : 'text-slate-400'}`} onClick={() => usePro.getState().setPro(true)} data-testid="mode-pro">Profi</button>
        </div>
      )}
      <button className="btn-primary !rounded-full !px-4 h-9 mx-1" onClick={() => useUI.getState().setModal('export')} data-testid="export">Export</button>
    </header>
  );
}
