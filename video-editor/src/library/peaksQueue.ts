// Berechnet fehlende Waveforms/Dauern im Hintergrund, nacheinander (spart RAM)
import { db } from '../db/db';
import { readFile } from '../storage/files';
import { probeAudio } from './thumbs';

const queued = new Set<string>();
const queue: string[] = [];
let running = false;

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
      if (!a || a.kind !== 'audio' || (a.peaks && a.duration)) continue;
      const blob = await readFile(a.path);
      const p = await probeAudio(blob);
      await db.assets.update(id, { peaks: p.peaks, duration: p.duration });
    } catch (e) {
      console.warn('Waveform fehlgeschlagen', id, e);
    }
    await new Promise((r) => setTimeout(r, 30));
  }
  running = false;
}
