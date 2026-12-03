// KI-Regie: Medien analysieren (im Browser, lokal) – Ergebnisse werden zwischengespeichert
import type { Asset } from '../types';
import { db } from '../db/db';
import { frameDiff, sceneCuts } from '../library/ai/analysis';
import { monoSamples, sampleFrames } from '../library/ai/sources';
import type { MediaProfile, Sample } from './director';
import { frameStats, speechLike } from './signal';

const VERSION = 1;
/** Größere Videos: Ton nicht ganz entschlüsseln (Speicher schonen) */
const MAX_AUDIO_SEC = 15 * 60;

export async function analyzeAsset(a: Asset, order: number, onP?: (p: number) => void, signal?: AbortSignal): Promise<MediaProfile> {
  const cached = await db.aiProfiles.get(a.id);
  if (cached && cached.v === VERSION) return { ...cached.profile, order };
  const words = [a.title, a.sub, ...(a.tags ?? [])].filter(Boolean).map((w) => String(w).toLowerCase());
  let profile: MediaProfile;
  if (a.kind === 'image') {
    const [f] = await sampleFrames(a, [0], 96);
    const st = frameStats(f.px, f.w, f.h);
    profile = { assetId: a.id, kind: 'image', duration: 0, order, samples: [{ t: 0, ...st, motion: 0 }], cuts: [], speech: [], words };
  } else {
    const dur = a.duration ?? 0;
    // ca. 2 Bilder pro Sekunde, höchstens 360 (lange Videos dünner)
    const n = Math.max(8, Math.min(360, Math.round(dur * 2)));
    const times = Array.from({ length: n }, (_, i) => +((i + 0.5) * (dur / n)).toFixed(3));
    const frames = await sampleFrames(a, times, 80, (p) => onP?.(p * 0.8), signal);
    const samples: Sample[] = [];
    const diffs: number[] = [];
    frames.forEach((f, i) => {
      const d = i ? frameDiff(frames[i - 1].px, f.px) : 0;
      diffs.push(d);
      samples.push({ t: f.t, ...frameStats(f.px, f.w, f.h), motion: d });
    });
    const cuts = sceneCuts(diffs, times, { sensitivity: 0.5, minGap: 0.8 });
    let speech: [number, number][] = [];
    if (dur > 0 && dur <= MAX_AUDIO_SEC) {
      try { const { x, sr } = await monoSamples(a); speech = speechLike(x, sr); } catch { /* ohne Tonspur */ }
    }
    onP?.(1);
    profile = { assetId: a.id, kind: 'video', duration: dur, order, samples, cuts, speech, words };
  }
  await db.aiProfiles.put({ assetId: a.id, v: VERSION, profile, at: Date.now() });
  return profile;
}
