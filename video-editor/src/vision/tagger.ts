// Medien automatisch verschlagworten (Bild-KI, offline). Ändert nur die Stichwörter,
// nie die Datei selbst; die KI-Stichwörter sind gekennzeichnet und wieder entfernbar.
import type { Asset } from '../types';
import { db } from '../db/db';
import { sampleFrames } from '../library/ai/sources';
import { withWords } from '../library/assetStore';
import { putAsset } from '../engine/assets';
import { LABELS } from './clipModel';

let worker: Worker | null = null;
/** Gemeinsamer Bild-KI-Worker (Verschlagwortung und Satzsuche laden das Modell nur einmal) */
export function clipWorker(): Worker { return (worker ??= new Worker(new URL('./clip.worker.ts', import.meta.url), { type: 'module' })); }

/** Aus Bild-KI-Wahrscheinlichkeiten die Stichwörter wählen (rein, testbar) */
export function pickTags(scores: { label: string; score: number }[], max = 3, min = 0.12): string[] {
  const map = new Map(LABELS);
  const s = [...scores].sort((a, b) => b.score - a.score);
  const out: string[] = [];
  for (const x of s) {
    if (out.length >= max) break;
    if (x.score < min && out.length) break;
    const t = map.get(x.label);
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

export async function autoTag(assets: Asset[], onP?: (p: number, label: string) => void): Promise<{ tagged: number; tags: Record<string, string[]> }> {
  const list = assets.filter((a) => a.kind === 'image' || a.kind === 'video');
  if (!list.length) return { tagged: 0, tags: {} };
  const images: { id: string; px: Uint8ClampedArray; w: number; h: number }[] = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    onP?.((i / list.length) * 0.3, `Bild aus ${a.title} …`);
    putAsset(a);
    const t = a.kind === 'video' ? Math.max(0, (a.duration ?? 0) * 0.4) : 0;
    try { const [f] = await sampleFrames(a, [t], 224); images.push({ id: a.id, px: f.px, w: f.w, h: f.h }); } catch { /* nicht lesbar → überspringen */ }
  }
  const w = clipWorker();
  const res = await new Promise<{ id: string; scores: { label: string; score: number }[] }[]>((resolve, reject) => {
    const on = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'status') { onP?.(0.3 + (m.p ?? 0) * 0.65, m.text); return; }
      w.removeEventListener('message', on);
      if (m.type === 'error') reject(new Error(m.message)); else resolve(m.out);
    };
    w.addEventListener('message', on);
    w.postMessage({ images, labels: LABELS.map((l) => l[0]) });
  });
  const tags: Record<string, string[]> = {};
  for (const r of res) {
    const a = list.find((x) => x.id === r.id);
    if (!a) continue;
    const t = pickTags(r.scores);
    tags[a.id] = t;
    // alte KI-Stichwörter ersetzen, eigene bleiben unangetastet
    const prevAi = new Set(a.aiTags ?? []);
    const own = (a.tags ?? []).filter((x) => !prevAi.has(x));
    const next = withWords({ ...a, tags: [...own, ...t.filter((x) => !own.includes(x))], aiTags: t.filter((x) => !own.includes(x)) });
    await db.assets.update(a.id, { tags: next.tags, aiTags: next.aiTags, words: next.words, search: next.search });
    putAsset(next);
  }
  onP?.(1, 'Fertig');
  return { tagged: Object.keys(tags).length, tags };
}
