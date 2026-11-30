// Marker, In/Out-Punkte, Sprünge, Auswahl – für Tastatur und Werkzeugleiste
import { uid } from '../types';
import { useProject, projectDuration } from './projectStore';
import { toast } from './uiStore';
import { nextPoint, clipTrackState } from '../timeline/tracks';
import { seek } from '../engine/player';

const COLORS = ['#facc15', '#22d3ee', '#f472b6', '#34d399', '#f97316', '#a78bfa'];

export function addMarker() {
  const st = useProject.getState();
  if (!st.project) return;
  const t = Math.round(st.time * 1000) / 1000;
  const ms = st.project.data.markers ?? [];
  if (ms.some((m) => Math.abs(m.t - t) < 0.05)) { removeMarkerAt(); return; }
  st.commit((d) => { d.markers = [...(d.markers ?? []), { id: uid(), t, label: `Marker ${ms.length + 1}`, color: COLORS[ms.length % COLORS.length] }].sort((a, b) => a.t - b.t); });
  toast(`Marker bei ${t.toFixed(1)} s`, 'ok');
}
export function removeMarkerAt() {
  const st = useProject.getState();
  st.commit((d) => { d.markers = (d.markers ?? []).filter((m) => Math.abs(m.t - st.time) >= 0.05); });
  toast('Marker entfernt');
}
export function setRangePoint(which: 'in' | 'out') {
  const st = useProject.getState();
  if (!st.project) return;
  const t = Math.round(st.time * 1000) / 1000;
  st.commit((d) => {
    const r = { ...(d.range ?? {}) };
    r[which] = t;
    if (r.in !== undefined && r.out !== undefined && r.out <= r.in) { if (which === 'in') r.out = undefined; else r.in = undefined; }
    d.range = r;
  });
  toast(which === 'in' ? `In-Punkt ${t.toFixed(1)} s` : `Out-Punkt ${t.toFixed(1)} s`, 'ok');
}
export function clearRange() { useProject.getState().commit((d) => { d.range = undefined; }); toast('In/Out entfernt'); }
/** Bereich für den Export: In/Out oder ganzes Projekt */
export function exportRange(): { from: number; to: number } | null {
  const d = useProject.getState().project?.data;
  if (!d?.range || (d.range.in === undefined && d.range.out === undefined)) return null;
  return { from: d.range.in ?? 0, to: d.range.out ?? projectDuration(d) };
}
export function jumpPoint(dir: 1 | -1) {
  const st = useProject.getState();
  if (st.project) seek(nextPoint(st.project.data, st.time, dir));
}
export function selectAll() {
  const st = useProject.getState();
  if (!st.project) return;
  const d = st.project.data;
  st.selectMany(d.clips.filter((c) => !clipTrackState(d, c).locked).map((c) => c.id));
  toast(`${st.project.data.clips.length} Clips ausgewählt`);
}
