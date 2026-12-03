// Untere Werkzeugleiste: Haupt-Reiter oder – bei Auswahl – Clip-Werkzeuge
import { useProject } from '../../store/projectStore';
import { useUI, type PanelId } from '../../store/uiStore';
import { splitAtPlayhead, deleteSelected, duplicateSelected } from '../../store/actions';
import { getAsset } from '../../engine/assets';
import { haptic } from '../../ui/haptics';
import { clipTools, toneClass } from './clipTools';
import { copySelected, groupSelection } from '../../store/editActions';
import { Icon } from '../../ui/icons';
import { quickTools, rememberTool } from './toolGroups';
import { useLayout } from '../../ui/useLayout';

const MAIN: { id: PanelId; label: string }[] = [
  { id: 'edit', label: 'Bearbeiten' },
  { id: 'audio', label: 'Audio' },
  { id: 'text', label: 'Text' },
  { id: 'effects', label: 'Effekte' },
  { id: 'transitions', label: 'Übergänge' },
  { id: 'library', label: 'Mediathek' },
];
const I = ({ id, fb }: { id: string; fb?: string }) => <span className="ico"><Icon id={id} size={22} fallback={fb} /></span>;

export default function BottomBar() {
  const panel = useUI((s) => s.panel);
  const setPanel = useUI((s) => s.setPanel);
  const selectedId = useProject((s) => s.selectedId);
  const clip = useProject((s) => s.project?.data.clips.find((c) => c.id === s.selectedId));
  const multiIds = useProject((s) => s.selectedIds);
  const multiMode = useUI((s) => s.multi);
  const open = (p: PanelId) => { haptic('tap'); setPanel(p); };
  const wide = useLayout() === 'tablet';

  return (
    <nav className="shrink-0 bg-ink-900 border-t border-ink-700" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} data-testid="bottombar">
      <div className="flex items-center gap-0.5 px-1 py-1 overflow-x-auto scroll-thin">
        {multiIds.length > 1 || (multiMode && multiIds.length > 0) ? (
          <>
            <button className="tool !min-w-[48px]" onClick={() => { useProject.getState().select(null); useUI.getState().setMulti(false); }} aria-label="Auswahl aufheben" data-testid="multi-done"><I id="back" />Fertig</button>
            <div className="px-2 text-xs text-slate-300 shrink-0" data-testid="multi-count">{multiIds.length} ausgewählt</div>
            <button className="tool" onClick={() => copySelected()} data-testid="multi-copy"><I id="copy" />Kopieren</button>
            <button className="tool" onClick={() => groupSelection(multiIds)} data-testid="multi-group"><I id="group" />Gruppe</button>
            <button className="tool" onClick={() => open('my-library')} data-testid="multi-mine"><I id="clip-presets" />Meine</button>
            <button className="tool" onClick={() => useUI.getState().setModal('multicam')} data-testid="multi-multicam"><I id="multicam" />Multicam</button>
            <button className="tool !text-hot" onClick={() => { haptic('heavy'); deleteSelected(false); }} data-testid="multi-delete"><I id="delete" />Löschen</button>
            <button className="tool !text-hot" onClick={() => { haptic('heavy'); deleteSelected(true); }} data-testid="multi-ripple"><I id="delete" />Löschen + Lücke zu</button>
          </>
        ) : selectedId && clip ? (
          <>
            <button className="tool !min-w-[48px]" onClick={() => { useProject.getState().select(null); setPanel(null); }} aria-label="Zurück" data-testid="tool-back"><I id="back" />Zurück</button>
            <div className="w-px h-8 bg-ink-600 mx-1 shrink-0" />
            <button className="tool !text-cut" onClick={() => { haptic('tap'); splitAtPlayhead(); }} data-testid="split"><I id="split" />Teilen</button>
            {(() => {
              // Nur die wichtigsten Werkzeuge direkt – alles andere unter „Alle“ (gruppiert)
              const kind = getAsset(clip.assetId)?.kind;
              const all = clipTools(clip, kind);
              const quick = quickTools(clip, kind, all, wide ? 7 : 3);
              const shown = panel && panel !== 'clip-all' && !quick.some((t) => t.id === panel) ? [...quick, ...all.filter((t) => t.id === panel)] : quick;
              return shown.map((t) => (
                <button key={t.id} className={`${panel === t.id ? 'tool-on' : 'tool'} ${panel === t.id ? '' : toneClass(t.tone)}`} onClick={() => { rememberTool(t.id); t.action ? t.action(clip) : open(t.id as PanelId); }} data-testid={`tool-${t.id}`}>
                  <I id={t.id} fb={t.icon} />{t.label}
                </button>
              ));
            })()}
            <button className={panel === 'clip-all' ? 'tool-on' : 'tool'} onClick={() => open('clip-all')} data-testid="tool-all"><I id="all" />Alle</button>
            {wide && <button className="tool" onClick={() => { haptic('tap'); duplicateSelected(); }}><I id="duplicate" />Kopie</button>}
            <button className="tool !text-hot" onClick={() => { haptic('heavy'); deleteSelected(); setPanel(null); }} data-testid="delete"><I id="delete" />Löschen</button>
          </>
        ) : (
          <>
          <button className="tool" onClick={() => { haptic('tap'); useUI.getState().setModal('ki'); }} data-testid="main-ki"><I id="ki" />KI</button>
          {MAIN.map((t) => (
            <button key={t.id} className={`${panel === t.id ? 'tool-on' : 'tool'} flex-1`} onClick={() => open(t.id)} data-testid={`main-${t.id}`}>
              <I id={t.id} />{t.label}
            </button>
          ))}
          </>
        )}
      </div>
    </nav>
  );
}
