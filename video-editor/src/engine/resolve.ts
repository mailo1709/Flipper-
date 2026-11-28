// Bestimmt, was zur Zeit t sichtbar ist (rein funktional, für Vorschau UND Export).
import type { Clip, ProjectData } from '../types';
import { getAsset } from './assets';

export interface VisualRef { clip: Clip; srcTime: number; progress: number; local: number }
export interface Frame {
  main: { a: VisualRef; b?: VisualRef; p?: number; type?: string } | null;
  overlays: VisualRef[];
  texts: VisualRef[];
}

export function srcTimeFor(clip: Clip, t: number): number {
  const a = getAsset(clip.assetId);
  let s = clip.inPoint + (t - clip.start) * clip.speed;
  const maxSrc = clip.inPoint + clip.duration * clip.speed;
  s = Math.max(clip.inPoint, Math.min(maxSrc - 0.001, s));
  if (a?.duration) s = Math.min(a.duration - 0.03, s);
  return Math.max(0, s);
}

function ref(clip: Clip, t: number): VisualRef {
  const local = t - clip.start;
  return { clip, srcTime: srcTimeFor(clip, t), local, progress: Math.max(0, Math.min(1, local / clip.duration)) };
}

const EPS = 0.06;

export function resolveFrame(d: ProjectData, t: number): Frame {
  const vids = d.clips.filter((c) => c.track === 'video');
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
      main = { a: ref(prev, t), b: ref(b, t), p: (t - (b.start - half)) / (half * 2), type: tr.type };
    }
  }
  if (!main) {
    const c = [...vids].reverse().find((c) => t >= c.start && t < c.start + c.duration);
    if (c) main = { a: ref(c, t) };
  }
  const overlays = d.clips.filter((c) => c.track === 'overlay' && t >= c.start && t < c.start + c.duration).map((c) => ref(c, t));
  const texts = d.clips.filter((c) => c.track === 'text' && t >= c.start && t < c.start + c.duration).map((c) => ref(c, t));
  return { main, overlays, texts };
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
