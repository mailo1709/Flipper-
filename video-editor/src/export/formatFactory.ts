// Format-Fabrik: Personen im Bild finden (MediaPipe-Freistellung, lokal) und Export-Kopien je Format bauen
import type { Clip, ProjectData } from '../types';
import { getAsset } from '../engine/assets';
import { sampleFrames } from '../library/ai/sources';
import { segment } from '../engine/segment';
import { canReframe, variantData, type Center, type FactoryFormat, type VariantOpts } from './formatFactoryCore';

type Progress = (p: number, label: string) => void;

/** Personen-Mitte je Bild (2 pro Sekunde, höchstens 40 Bilder je Clip) */
export async function personCenters(c: Clip, signal?: AbortSignal): Promise<Center[]> {
  const a = getAsset(c.assetId);
  if (!a || (a.kind !== 'video' && a.kind !== 'image')) return [];
  const n = a.kind === 'image' ? 1 : Math.max(2, Math.min(40, Math.round(c.duration * 2)));
  const local = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i / (n - 1)) * c.duration));
  const frames = await sampleFrames(a, local.map((t) => c.inPoint + t * (c.speed || 1)), 160, undefined, signal);
  const cv = document.createElement('canvas');
  const out: Center[] = [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    cv.width = f.w; cv.height = f.h;
    cv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(f.px), f.w, f.h), 0, 0);
    const m = await segment(cv, f.w, f.h);
    const g = m.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, m.width, m.height).data;
    let sx = 0, sy = 0, sw = 0;
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) { const al = g[(y * m.width + x) * 4 + 3] / 255; if (al > 0.5) { sx += x * al; sy += y * al; sw += al; } }
    const cover = sw / (m.width * m.height);
    out.push(cover > 0.02 ? { t: local[i], u: sx / sw / m.width, v: sy / sw / m.height } : { t: local[i], u: null, v: null });
  }
  if (a.kind === 'image' && out[0]?.u !== null) out.push({ ...out[0], t: c.duration });
  return out;
}

/** Alle verschiebbaren Clips einmal analysieren (gilt für alle Formate) */
export async function analyzePeople(d: ProjectData, onP?: Progress, signal?: AbortSignal): Promise<Map<string, Center[]>> {
  const clips = d.clips.filter(canReframe);
  const map = new Map<string, Center[]>();
  for (let i = 0; i < clips.length; i++) {
    onP?.(i / Math.max(1, clips.length), `Suche Personen im Bild … (${i + 1}/${clips.length})`);
    try { map.set(clips[i].id, await personCenters(clips[i], signal)); }
    catch (e: any) { if (e?.name === 'AbortError') throw e; console.warn('Personensuche', e); }
  }
  return map;
}

export function buildVariant(d: ProjectData, f: FactoryFormat, opts: VariantOpts, centers: Map<string, Center[]>) {
  return variantData(d, f, opts, centers, (c) => { const a = getAsset(c.assetId); return a?.width && a?.height ? a.width / a.height : null; });
}
