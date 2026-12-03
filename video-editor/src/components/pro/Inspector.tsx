// Rechter Bereich im Profi-Modus: Werkzeuge des ausgewählten Clips, sonst Projekt-Einstellungen
import { useEffect } from 'react';
import { useProject } from '../../store/projectStore';
import { useUI, type PanelId } from '../../store/uiStore';
import { getAsset } from '../../engine/assets';
import { clipTools, toneClass } from '../editor/clipTools';
import PanelContent, { panelTitle } from '../panels/PanelContent';
import { copySelected, groupSelection } from '../../store/editActions';
import { deleteSelected, splitAtPlayhead, duplicateSelected } from '../../store/actions';

export default function Inspector() {
  const clip = useProject((s) => s.project?.data.clips.find((c) => c.id === s.selectedId));
  const ids = useProject((s) => s.selectedIds);
  const panel = useUI((s) => s.panel);
  const tools = clip ? clipTools(clip, getAsset(clip.assetId)?.kind) : [];
  const toolIds = tools.filter((t) => !t.action).map((t) => t.id);
  // Beim Wechsel des Clips das erste passende Werkzeug zeigen
  useEffect(() => {
    if (clip && (!panel || !toolIds.includes(panel))) useUI.getState().setPanel((toolIds.at(0) ?? 'clip-basic') as PanelId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip?.id]);
  if (ids.length > 1) {
    return (
      <div className="p-3 flex flex-col gap-2" data-testid="inspector-multi">
        <div className="text-sm font-semibold">{ids.length} Clips ausgewählt</div>
        <button className="opt !justify-start" onClick={() => copySelected()}>⎘ Kopieren (⌘C)</button>
        <button className="opt !justify-start" onClick={() => groupSelection(ids)}>🔗 Gruppieren</button>
        <button className="opt !justify-start" onClick={() => useUI.getState().setPanel('my-library')}>⭐ Preset/Animation anwenden · Als Vorlage speichern</button>
        <button className="opt !justify-start !text-hot" onClick={() => deleteSelected(false)}>🗑 Löschen (⌫)</button>
        <button className="opt !justify-start !text-hot" onClick={() => deleteSelected(true)}>⇤ Löschen + Lücke schließen (⇧⌫)</button>
      </div>
    );
  }
  if (!clip) {
    return (
      <div className="flex flex-col h-full min-h-0" data-testid="inspector-project">
        <div className="px-3 h-10 flex items-center text-xs text-slate-400 shrink-0">Kein Clip ausgewählt – Projekt-Einstellungen</div>
        <div className="flex-1 min-h-0 overflow-y-auto"><PanelContent panel="project" /></div>
      </div>
    );
  }
  const current = (panel && toolIds.includes(panel) ? panel : toolIds.at(0)) as PanelId | undefined;
  return (
    <div className="flex flex-col h-full min-h-0" data-testid="pro-inspector">
      <div className="flex flex-wrap gap-1 p-2 border-b border-ink-700 shrink-0">
        {tools.map((t) => (
          <button key={t.id} title={t.label} data-testid={`insp-${t.id}`}
            className={`h-8 px-2 rounded-lg text-xs whitespace-nowrap ${current === t.id ? 'bg-accent text-ink-950 font-semibold' : `bg-ink-700 text-slate-200 ${toneClass(t.tone) || 'emoji-mono'}`}`}
            onClick={() => (t.action ? t.action(clip) : useUI.getState().setPanel(t.id as PanelId))}>{t.icon} {t.label}</button>
        ))}
        <span className="w-full h-0" />
        <button className="h-8 px-2 rounded-lg text-xs bg-ink-700 text-cut" onClick={splitAtPlayhead}>✂︎ Teilen</button>
        <button className="h-8 px-2 rounded-lg text-xs bg-ink-700" onClick={duplicateSelected}>⧉ Kopie</button>
        <button className="h-8 px-2 rounded-lg text-xs bg-ink-700 text-hot" onClick={() => deleteSelected(false)}>🗑 Löschen</button>
      </div>
      {current && <div className="px-3 pt-2 text-xs font-semibold text-slate-400 shrink-0">{panelTitle(current)}</div>}
      <div className="flex-1 min-h-0 overflow-y-auto">{current && <PanelContent panel={current} />}</div>
    </div>
  );
}
