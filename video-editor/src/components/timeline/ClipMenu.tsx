// Kontextmenü nach Long-Press auf einen Clip
import { useUI, type PanelId } from '../../store/uiStore';
import { useProject } from '../../store/projectStore';
import { splitAtPlayhead, deleteSelected, duplicateSelected } from '../../store/actions';
import { clipTools } from '../editor/clipTools';
import { getAsset } from '../../engine/assets';
import { haptic } from '../../ui/haptics';

export default function ClipMenu() {
  const m = useUI((s) => s.menuClip);
  const clip = useProject((s) => s.project?.data.clips.find((c) => c.id === m?.id));
  if (!m || !clip) return null;
  const close = () => useUI.getState().setMenuClip(null);
  const run = (fn: () => void) => () => { haptic('tap'); fn(); close(); };
  const tools = clipTools(clip, getAsset(clip.assetId)?.kind).slice(0, 6);
  const W = 230;
  const x = Math.min(window.innerWidth - W - 8, Math.max(8, m.x - W / 2));
  const y = Math.max(60, m.y - 300);
  return (
    <div className="fixed inset-0 z-50" onClick={(e) => { if (e.target === e.currentTarget && Date.now() - m.at > 400) close(); }} data-testid="clip-menu">
      <div className="absolute panel shadow-2xl p-1.5 flex flex-col" style={{ left: x, top: y, width: W }}>
        <button className="opt !justify-start bg-transparent" onClick={run(splitAtPlayhead)}>✂︎ Teilen am Abspielkopf</button>
        <button className="opt !justify-start bg-transparent" onClick={run(duplicateSelected)}>⧉ Duplizieren</button>
        {tools.map((t) => (
          <button key={t.id} className="opt !justify-start bg-transparent" onClick={run(() => (t.action ? t.action(clip) : useUI.getState().setPanel(t.id as PanelId)))}>{t.icon} {t.label}</button>
        ))}
        <button className="opt !justify-start bg-transparent !text-hot" onClick={run(() => { useProject.getState().select(clip.id); deleteSelected(); })} data-testid="menu-delete">🗑 Löschen</button>
      </div>
    </div>
  );
}
