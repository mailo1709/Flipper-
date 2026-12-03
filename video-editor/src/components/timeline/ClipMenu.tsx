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
  // Klicks direkt nach dem Loslassen ignorieren (sonst löst der Finger sofort einen Menüpunkt aus)
  const fresh = () => Date.now() - m.at < 400;
  const run = (fn: () => void) => () => { if (fresh()) return; haptic('tap'); fn(); close(); };
  const tools = clipTools(clip, getAsset(clip.assetId)?.kind).slice(0, 6);
  const W = 230;
  const H = (tools.length + 5) * 44 + 12;
  const x = Math.min(window.innerWidth - W - 8, Math.max(8, m.x - W / 2));
  // Menü nie unter den Finger legen: bevorzugt darüber, sonst darunter
  let y = m.y - 28 - H;
  if (y < 56) y = Math.min(window.innerHeight - H - 8, m.y + 28);
  return (
    <div className="fixed inset-0 z-50" onClick={(e) => { if (e.target === e.currentTarget && !fresh()) close(); }} data-testid="clip-menu">
      <div className="absolute panel shadow-2xl p-1.5 flex flex-col" style={{ left: x, top: y, width: W }}>
        <button className="opt !justify-start bg-transparent !text-cut" onClick={run(splitAtPlayhead)}>✂︎ Teilen am Abspielkopf</button>
        <button className="opt !justify-start bg-transparent" onClick={run(duplicateSelected)}>⧉ Duplizieren</button>
        {tools.map((t) => (
          <button key={t.id} className="opt !justify-start bg-transparent" onClick={run(() => (t.action ? t.action(clip) : useUI.getState().setPanel(t.id as PanelId)))}>{t.icon} {t.label}</button>
        ))}
        <button className="opt !justify-start bg-transparent" onClick={run(() => { useProject.getState().select(clip.id); useUI.getState().setMulti(true); })} data-testid="menu-multi">☑ Mehrfachauswahl</button>
        <button className="opt !justify-start bg-transparent !text-hot" onClick={run(() => { useProject.getState().select(clip.id); deleteSelected(); })} data-testid="menu-delete">🗑 Löschen</button>
        <button className="opt !justify-start bg-transparent !text-hot" onClick={run(() => { useProject.getState().select(clip.id); deleteSelected(true); })} data-testid="menu-ripple">⇤ Löschen + Lücke schließen</button>
      </div>
    </div>
  );
}
