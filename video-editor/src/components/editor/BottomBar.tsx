// Untere Werkzeugleiste: Haupt-Reiter oder – bei Auswahl – Clip-Werkzeuge
import { useProject } from '../../store/projectStore';
import { useUI, type PanelId } from '../../store/uiStore';
import { splitAtPlayhead, deleteSelected, duplicateSelected } from '../../store/actions';
import { getAsset } from '../../engine/assets';
import { haptic } from '../../ui/haptics';
import { clipTools } from './clipTools';

const MAIN: { id: PanelId; icon: string; label: string }[] = [
  { id: 'edit', icon: '✂︎', label: 'Bearbeiten' },
  { id: 'audio', icon: '♪', label: 'Audio' },
  { id: 'text', icon: 'T', label: 'Text' },
  { id: 'effects', icon: '✦', label: 'Effekte' },
  { id: 'transitions', icon: '⧉', label: 'Übergänge' },
  { id: 'library', icon: '▦', label: 'Mediathek' },
];

export default function BottomBar() {
  const panel = useUI((s) => s.panel);
  const setPanel = useUI((s) => s.setPanel);
  const selectedId = useProject((s) => s.selectedId);
  const clip = useProject((s) => s.project?.data.clips.find((c) => c.id === s.selectedId));
  const open = (p: PanelId) => { haptic('tap'); setPanel(p); };

  return (
    <nav className="shrink-0 bg-ink-900 border-t border-ink-700" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} data-testid="bottombar">
      <div className="flex items-center gap-0.5 px-1 py-1 overflow-x-auto scroll-thin">
        {selectedId && clip ? (
          <>
            <button className="tool !min-w-[48px]" onClick={() => { useProject.getState().select(null); setPanel(null); }} aria-label="Zurück" data-testid="tool-back"><span className="ico">‹</span>Zurück</button>
            <div className="w-px h-8 bg-ink-600 mx-1 shrink-0" />
            <button className="tool" onClick={() => { haptic('tap'); splitAtPlayhead(); }} data-testid="split"><span className="ico">✂︎</span>Teilen</button>
            {clipTools(clip, getAsset(clip.assetId)?.kind).map((t) => (
              <button key={t.id} className={panel === t.id ? 'tool-on' : 'tool'} onClick={() => (t.action ? t.action(clip) : open(t.id as PanelId))} data-testid={`tool-${t.id}`}>
                <span className="ico">{t.icon}</span>{t.label}
              </button>
            ))}
            <button className="tool" onClick={() => { haptic('tap'); duplicateSelected(); }}><span className="ico">⧉</span>Kopie</button>
            <button className="tool !text-hot" onClick={() => { haptic('heavy'); deleteSelected(); setPanel(null); }} data-testid="delete"><span className="ico">🗑</span>Löschen</button>
          </>
        ) : (
          MAIN.map((t) => (
            <button key={t.id} className={`${panel === t.id ? 'tool-on' : 'tool'} flex-1`} onClick={() => open(t.id)} data-testid={`main-${t.id}`}>
              <span className="ico">{t.icon}</span>{t.label}
            </button>
          ))
        )}
      </div>
    </nav>
  );
}
