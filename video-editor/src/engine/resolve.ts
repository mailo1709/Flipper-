// Bestimmt, was zur Zeit t sichtbar ist (rein funktional, für Vorschau UND Export).
import type { Clip, ProjectData, Transition } from '../types';
import { getAsset } from './assets';
import { sourceTime } from './motion';
import { clipTrackState, laneOf } from '../timeline/tracks';
import { effectiveData } from './activeFx';

export interface VisualRef { clip: Clip; srcTime: number; progress: number; local: number }
export interface Frame {
  main: { a: VisualRef; b?: VisualRef; p?: number; type?: string } | null;
  overlays: VisualRef[];
  texts: VisualRef[];
  /** Effekt-Ebenen (Einstellungsebenen), unterste zuerst */
  adjust: VisualRef[];
}

export function srcTimeFor(clip: Clip, t: number): number {
  const a = getAsset(clip.assetId);
  let s = sourceTime(clip, t); // Tempo, Tempokurve, Rückwärts
  if (a?.duration) s = Math.min(a.duration - 0.03, s);
  return Math.max(0, s);
}

function ref(clip: Clip, t: number): VisualRef {
  const local = t - clip.start;
  return { clip, srcTime: srcTimeFor(clip, t), local, progress: Math.max(0, Math.min(1, local / clip.duration)) };
}

const EPS = 0.06;

/** Fortschritt eines Übergangs je nach Bewegungsart */
export function easeTransition(e: Transition['ease'], p: number): number {
  p = Math.max(0, Math.min(1, p));
  switch (e) {
    case 'smooth': return p * p * (3 - 2 * p);
    case 'fast': return 1 - Math.pow(1 - p, 3);
    case 'slow': return p * p * p;
    case 'bounce': { const c1 = 1.70158, c3 = c1 + 1; return Math.min(1.08, 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)); }
    default: return p;
  }
}

export function resolveFrame(d: ProjectData, t: number): Frame {
  d = effectiveData(d); // ausgeschaltete Effekte wirken nicht
  const visible = (c: Clip) => !clipTrackState(d, c).hidden;
  const vids = d.clips.filter((c) => c.track === 'video' && visible(c));
  let main: Frame['main'] = null;
  // Übergang: Fenster [B.start - dur/2, B.start + dur/2], wenn A direkt an B grenzt
  for (let i = 0; i < vids.length && !main; i++) {
    const b = vids[i];
    const tr = b.transitionIn;
    if (!tr || tr.duration <= 0) continue;
    const prev = vids.filter((c) => c !== b && Math.abs(c.start + c.duration - b.start) < EPS).pop();
    if (!prev) continue;
    const half = Math.min(tr.duration / 2, prev.duration / 2, b.duration / 2);
    if (t >= b.start - half && t < b.start + half) {
      main = { a: ref(prev, t), b: ref(b, t), p: easeTransition(tr.ease, (t - (b.start - half)) / (half * 2)), type: tr.type };
    }
  }
  if (!main) {
    const c = [...vids].reverse().find((c) => t >= c.start && t < c.start + c.duration);
    if (c) main = { a: ref(c, t) };
  }
  // Höhere Spur = weiter vorne (wie V1/V2/V3 in Profi-Programmen)
  const byLane = (a: Clip, b: Clip) => laneOf(a) - laneOf(b);
  const overlays = d.clips.filter((c) => c.track === 'overlay' && visible(c) && t >= c.start && t < c.start + c.duration).sort(byLane).map((c) => ref(c, t));
  const texts = d.clips.filter((c) => c.track === 'text' && visible(c) && t >= c.start && t < c.start + c.duration).sort(byLane).map((c) => ref(c, t));
  const adjust = d.clips.filter((c) => c.track === 'adjust' && visible(c) && t >= c.start && t < c.start + c.duration).sort(byLane).map((c) => ref(c, t));
  return { main, overlays, texts, adjust };
}

/** Deckkraft aus Fades für visuelle Clips */
export function visualFade(r: VisualRef): number {
  const c = r.clip;
  let o = c.opacity ?? 1;
  if (c.fadeIn > 0 && r.local < c.fadeIn) o *= Math.max(0, r.local / c.fadeIn);
  const rem = c.duration - r.local;
  if (c.fadeOut > 0 && rem < c.fadeOut) o *= Math.max(0, rem / c.fadeOut);
  return o;
}
