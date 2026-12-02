// Farbkorrektur ändern, kopieren, einfügen, auf alle Clips anwenden
import type { Clip, ColorGrade } from '../types';
import { useProject } from '../store/projectStore';
import { updateClip } from '../store/actions';
import { toast } from '../store/uiStore';
import { COLOR_KEYS } from './grade';

const fresh = (id: string) => useProject.getState().project?.data.clips.find((c) => c.id === id);

/** Teil der Farbkorrektur ändern (immer auf dem aktuellen Stand, auch während eines Drags) */
export function setGrade(id: string, patch: Partial<ColorGrade>, live = false) {
  const c = fresh(id);
  if (!c) return;
  updateClip(id, { grade: { ...c.grade, ...patch } }, live);
}

type ColorData = Pick<Clip, (typeof COLOR_KEYS)[number]>;
let clipboard: ColorData | null = null;
const pick = (c: Clip): ColorData => JSON.parse(JSON.stringify(Object.fromEntries(COLOR_KEYS.map((k) => [k, c[k]]))));
const visual = (c: Clip) => (c.track === 'video' || c.track === 'overlay') && !c.text;

export const hasColorClipboard = () => !!clipboard;

export function copyColor(c: Clip) {
  clipboard = pick(c);
  toast('Farbe kopiert – bei einem anderen Clip „Einfügen“ tippen', 'ok');
}

/** Kopierte Farbe auf die ausgewählten Clips (oder den angegebenen) übertragen */
export function pasteColor(target: Clip) {
  if (!clipboard) { toast('Zuerst bei einem Clip „Farbe kopieren“ tippen', 'error'); return; }
  const st = useProject.getState();
  const ids = st.selectedIds.length > 1 ? st.selectedIds : [target.id];
  const data = clipboard;
  st.commit((d) => { for (const c of d.clips) if (ids.includes(c.id) && visual(c)) Object.assign(c, JSON.parse(JSON.stringify(data))); });
  toast(ids.length > 1 ? `Farbe auf ${ids.length} Clips übertragen` : 'Farbe eingefügt', 'ok');
}

export function colorToAll(src: Clip) {
  const data = pick(src);
  let n = 0;
  useProject.getState().commit((d) => { for (const c of d.clips) if (visual(c) && c.id !== src.id) { Object.assign(c, JSON.parse(JSON.stringify(data))); n++; } });
  toast(`Farbe auf ${n} weitere Clips übertragen`, 'ok');
}

export function resetColor(c: Clip) {
  useProject.getState().commit((d) => { const x = d.clips.find((y) => y.id === c.id); if (x) for (const k of COLOR_KEYS) delete (x as any)[k]; });
  toast('Farbe zurückgesetzt');
}
