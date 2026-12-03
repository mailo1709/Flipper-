// Timeline-Copilot: gezielte Änderungen an der bestehenden Timeline (rein rechnerisch, testbar)
import type { Clip, ProjectData, TransitionType } from '../types';
import { packMainTrack } from '../timeline/logic';

const r3 = (n: number) => +n.toFixed(3);
const HARSH = new Set(['glitch', 'flashwhite', 'whipleft', 'whipright', 'zoompunch', 'shake', 'flash']);

/** Zeitbereich [a, b) aus ALLEN Spuren herausschneiden, alles dahinter rückt nach vorne */
export function cutRange(d: ProjectData, a: number, b: number): number {
  const len = b - a;
  if (len <= 0) return 0;
  const out: Clip[] = [];
  for (const c of d.clips) {
    const s = c.start, e = c.start + c.duration;
    if (e <= a + 1e-4) { out.push(c); continue; }
    if (s >= b - 1e-4) { c.start = r3(s - len); out.push(c); continue; }
    if (s >= a && e <= b) continue; // komplett im Bereich → weg
    if (s < a && e > b) { c.duration = r3(c.duration - len); out.push(c); continue; } // Bereich liegt mitten im Clip
    if (s < a) { c.duration = r3(a - s); }
    else { const cut = b - s; c.inPoint = r3(c.inPoint + cut * c.speed); c.duration = r3(e - b); c.start = a; c.transitionIn = undefined; }
    if (c.keyframes?.length) c.keyframes = c.keyframes.filter((k) => k.t <= c.duration + 1e-3);
    if (c.volumeKeys?.length) c.volumeKeys = c.volumeKeys.filter((k) => k.t <= c.duration + 1e-3);
    if (c.duration > 0.05) out.push(c);
  }
  d.clips = out;
  packMainTrack(d);
  return len;
}

/** Übergänge der Hauptspur in Reihenfolge (1 = erster Übergang) */
export const transitionsOf = (d: ProjectData) => d.clips.filter((c) => c.track === 'video' && c.transitionIn).sort((a, b) => a.start - b.start);

export function editTransition(d: ProjectData, idx: number | 'all', op: 'softer' | 'harder' | 'remove'): number {
  const list = transitionsOf(d);
  const pick = idx === 'all' ? list : [idx === -1 ? list.at(-1) : list[idx - 1]];
  if (!pick[0]) throw new Error(list.length ? `Übergang ${idx} gibt es nicht (es sind ${list.length})` : 'Es gibt noch keine Übergänge');
  for (const c of pick) {
    if (!c?.transitionIn) continue;
    const t = c.transitionIn;
    if (op === 'remove') c.transitionIn = undefined;
    else if (op === 'softer') c.transitionIn = { ...t, type: (HARSH.has(t.type) ? 'crossfade' : t.type) as TransitionType, duration: r3(Math.min(c.duration / 2, 1.2, Math.max(0.6, t.duration * 1.6))) };
    else c.transitionIn = { ...t, duration: r3(Math.max(0.12, t.duration * 0.5)) };
  }
  return pick.length;
}

/** Untertitel (bzw. alle Texte) nach oben/unten schieben; y = 0 oben … 1 unten */
export function moveTexts(d: ProjectData, dy: number, onlySubs: boolean): number {
  const subs = d.clips.filter((c) => c.text && c.autoSub);
  const list = onlySubs && subs.length ? subs : d.clips.filter((c) => c.text);
  for (const c of list) c.text!.y = r3(Math.max(0.05, Math.min(0.95, c.text!.y + dy)));
  return list.length;
}
