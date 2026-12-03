// Suche „Wohin willst du?“ – was beim Antippen eines Eintrags passiert
import { useProject } from '../store/projectStore';
import { useUI, toast, type PanelId } from '../store/uiStore';
import { splitAtPlayhead, addAdjustLayer } from '../store/actions';
import { pasteAtPlayhead } from '../store/editActions';
import { getAsset } from '../engine/assets';
import { clipTools } from '../components/editor/clipTools';
import { usePro } from './proStore';
import { usePlanner } from '../planner/planner';
import { COMMAND_INFO, searchCommands as search, type CommandInfo } from './commandList';

export interface Command extends CommandInfo { run: () => void }
const ui = () => useUI.getState();

/** Clip für ein Clip-Werkzeug: Auswahl, sonst passender Clip unter dem Abspielkopf (Hauptspur zuerst) */
function targetFor(tool: string) {
  const st = useProject.getState();
  const d = st.project?.data;
  if (!d) return null;
  const ok = (c: (typeof d.clips)[number]) => clipTools(c, getAsset(c.assetId)?.kind).some((t) => t.id === tool);
  const sel = d.clips.find((c) => c.id === st.selectedId);
  if (sel && ok(sel)) return sel;
  const under = d.clips.filter((c) => st.time >= c.start && st.time < c.start + c.duration).sort((a, b) => (a.track === 'video' ? -1 : 1) - (b.track === 'video' ? -1 : 1));
  return under.find(ok) ?? null;
}
function openTool(tool: PanelId, label: string) {
  const c = targetFor(tool);
  if (!c) { toast(`„${label}“ gibt es für den Clip am Abspielkopf nicht – tippe zuerst einen passenden Clip an`, 'error'); return; }
  const st = useProject.getState();
  if (st.selectedId !== c.id) st.select(c.id);
  ui().setPanel(tool);
}

const ACTIONS: Record<string, () => void> = {
  split: () => splitAtPlayhead(),
  adjust: () => { if (addAdjustLayer()) ui().setPanel('clip-filter'); },
  paste: () => pasteAtPlayhead(),
  record: () => ui().setModal('record'),
  draw: () => ui().setModal('draw'),
  multicam: () => ui().setModal('multicam'),
  'p-project-proxy': () => { useProject.getState().select(null); ui().setPanel('project'); },
  subs: () => ui().setModal('subtitles'),
  export: () => ui().setModal('export'),
  planner: () => usePlanner.getState().show(),
  keys: () => ui().setModal('keys'),
  pro: () => usePro.getState().setPro(!usePro.getState().pro),
};

export const COMMANDS: Command[] = COMMAND_INFO.map((c) => ({
  ...c,
  run: ACTIONS[c.id] ?? (c.id.startsWith('p-') ? () => { useProject.getState().select(null); ui().setPanel(c.id.slice(2) as PanelId); } : () => openTool(c.id as PanelId, c.label)),
}));

export const searchCommands = (q: string) => search(q, COMMANDS);
