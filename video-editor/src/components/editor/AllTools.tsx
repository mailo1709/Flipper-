// „Alle Werkzeuge“: jedes Werkzeug des Clips in Gruppen – Antippen öffnet es direkt
import { useProject } from '../../store/projectStore';
import { useUI, type PanelId } from '../../store/uiStore';
import { getAsset } from '../../engine/assets';
import { splitAtPlayhead, deleteSelected, duplicateSelected } from '../../store/actions';
import { Icon } from '../../ui/icons';
import { clipTools, toneClass } from './clipTools';
import { groupedTools, rememberTool } from './toolGroups';

export default function AllTools() {
  const clip = useProject((s) => s.project?.data.clips.find((c) => c.id === s.selectedId));
  if (!clip) return <p className="p-4 text-sm text-slate-400">Tippe zuerst einen Clip in der Timeline an.</p>;
  // Aktionen (Kopieren, Standbild …) schließen das Fenster, damit die Timeline wieder frei ist
  const close = () => useUI.getState().setPanel(null);
  const groups = groupedTools(clipTools(clip, getAsset(clip.assetId)?.kind));
  const tile = (key: string, id: string, label: string, onClick: () => void, cls = '', fb?: string) => (
    <button key={key} className={`flex flex-col items-center justify-center gap-1.5 min-h-[72px] rounded-xl bg-ink-700 active:bg-ink-500 text-[11px] text-slate-200 px-1 ${cls}`} onClick={onClick} data-testid={`all-${id}`}>
      <Icon id={id} size={24} fallback={fb} />{label}
    </button>
  );
  return (
    <div className="p-3 flex flex-col gap-3 overflow-y-auto h-full scroll-thin" data-testid="all-tools">
      <div className="grid grid-cols-4 gap-2">
        {tile('split', 'split', 'Teilen', () => { splitAtPlayhead(); close(); }, '!text-cut')}
        {tile('dup', 'duplicate', 'Kopie', () => { duplicateSelected(); close(); })}
        {tile('del', 'delete', 'Löschen', () => { deleteSelected(); useUI.getState().setPanel(null); }, '!text-hot')}
      </div>
      {groups.map((g) => (
        <section key={g.id} className="flex flex-col gap-1.5">
          <div className="label">{g.label}</div>
          <div className="grid grid-cols-4 gap-2">
            {g.tools.map((t) => tile(t.id, t.id, t.label, () => { rememberTool(t.id); if (t.action) { t.action(clip); close(); } else useUI.getState().setPanel(t.id as PanelId); }, toneClass(t.tone), t.icon))}
          </div>
        </section>
      ))}
    </div>
  );
}
