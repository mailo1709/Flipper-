// Berechnet fehlende Waveforms, Dauern und (bei Musik) BPM im Hintergrund – nacheinander, um RAM zu sparen
import { db } from '../db/db';
import { readFile } from '../storage/files';
import { getAudioContext } from '../engine/audioContext';
import { computePeaks } from './thumbs';
import { bpmFromBuffer } from './bpm';
import { setPeaks } from './assetStore';

const queued = new Set<string>();
const queue: string[] = [];
let running = false;
const listeners = new Set<(id: string) => void>();
export const onPeaksReady = (fn: (id: string) => void) => { listeners.add(fn); return () => listeners.delete(fn); };

export function ensurePeaks(assetId: string) {
  if (queued.has(assetId)) return;
  queued.add(assetId);
  queue.push(assetId);
  if (!running) run();
}

async function run() {
  running = true;
  while (queue.length) {
    const id = queue.shift()!;
    try {
      const a = await db.assets.get(id);
      if (!a || a.kind !== 'audio') continue;
      const have = await db.peaks.get(id);
      const needBpm = a.category === 'music' && !a.bpm;
      if (have && a.duration && !needBpm) continue;
      const ab = await (await readFile(a.path)).arrayBuffer();
      const buf = await new Promise<AudioBuffer>((res, rej) => getAudioContext().decodeAudioData(ab, res, rej));
      const patch: Record<string, number> = {};
      if (!a.duration) patch.duration = buf.duration;
      if (needBpm) { const b = bpmFromBuffer(buf); if (b) patch.bpm = b; }
      await setPeaks(id, have?.peaks ?? computePeaks(buf), patch);
      listeners.forEach((f) => f(id));
    } catch (e) {
      console.warn('Waveform fehlgeschlagen', id, e);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  running = false;
}
