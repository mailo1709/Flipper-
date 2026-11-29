import type { Clip } from '../types';
import { useProject } from '../store/projectStore';
import { updateClip } from '../store/actions';
import { transformAt, upsertKeyframe } from '../engine/motion';

/** Ziehen in der Vorschau verschiebt Bild/Video (Bild-in-Bild); mit Keyframes am Abspielkopf */
export function previewDragHandler(c: Clip): ((dx: number, dy: number) => void) | undefined {
  if (c.track !== 'video' && c.track !== 'overlay') return undefined;
  const t = useProject.getState().time;
  const local = Math.max(0, Math.min(c.duration, t - c.start));
  const base = transformAt(c, local);
  const snap = (v: number) => (Math.abs(v - 0.5) < 0.015 ? 0.5 : v);
  return (dx, dy) => {
    const next = { ...base, x: snap(base.x + dx), y: snap(base.y + dy) };
    if (c.keyframes?.length) updateClip(c.id, { keyframes: upsertKeyframe(c.keyframes, local, next) }, true);
    else updateClip(c.id, { transform: next }, true);
  };
}
