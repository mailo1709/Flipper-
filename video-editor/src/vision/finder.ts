// Smart Asset Finder: Medien einmal analysieren (Bild-KI, offline), dann mit Sätzen suchen oder Ähnliches finden.
// Gespeichert werden nur Fingerabdrücke (512 Zahlen je Medium) – Dateien werden nie verändert.
import type { Asset } from '../types';
import { db } from '../db/db';
import { sampleFrames } from '../library/ai/sources';
import { putAsset } from '../engine/assets';
import { clipWorker } from './tagger';
import { CLIP_ID } from './clipModel';
import { deToEn, mean, normalize, rank } from '../ai/semantic';

type Px = { px: Uint8ClampedArray; w: number; h: number };
type Progress = (p: number, label: string) => void;

function ask(images: Px[], texts: string[], onP?: Progress): Promise<{ img: number[][]; txt: number[][] }> {
  const w = clipWorker();
  return new Promise((resolve, reject) => {
    const on = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'status') { onP?.(m.p ?? 0, m.text); return; }
      w.removeEventListener('message', on);
      if (m.type === 'error') reject(new Error(m.message)); else resolve(m);
    };
    w.addEventListener('message', on);
    w.postMessage({ kind: 'embed', images, texts });
  });
}

// Selbst erzeugte Pakete (Hintergründe, Masken …) nicht – nur echte Aufnahmen und Downloads
const searchable = (a: Asset) => (a.kind === 'image' || a.kind === 'video') && !a.pack?.startsWith('gen-');

export async function indexStatus(): Promise<{ done: number; total: number }> {
  const [all, done] = await Promise.all([db.assets.filter(searchable).primaryKeys(), db.embeds.count()]);
  return { done: Math.min(done, all.length), total: all.length };
}

/** Alle noch nicht analysierten Bilder/Videos analysieren. Abbrechen jederzeit möglich, es geht später dort weiter. */
export async function indexAssets(onP?: Progress, signal?: AbortSignal, only?: string[]): Promise<number> {
  const have = new Set(await db.embeds.toCollection().primaryKeys());
  const ids = only ?? (await db.assets.filter(searchable).primaryKeys());
  const todo = ids.filter((id) => !have.has(id));
  let n = 0;
  for (let i = 0; i < todo.length; i += 6) {
    if (signal?.aborted) break;
    const batch = (await db.assets.bulkGet(todo.slice(i, i + 6))).filter((a): a is Asset => !!a);
    const frames: Px[] = [], owner: string[] = [];
    for (const a of batch) {
      onP?.(i / todo.length, `Analysiere ${i + 1}–${Math.min(todo.length, i + 6)} von ${todo.length}: ${a.title}`);
      putAsset(a);
      const d = a.duration ?? 0;
      const times = a.kind === 'video' && d > 2 ? [d * 0.2, d * 0.5, d * 0.8] : [a.kind === 'video' ? d * 0.4 : 0];
      try { for (const f of await sampleFrames(a, times, 224)) { frames.push({ px: f.px, w: f.w, h: f.h }); owner.push(a.id); } } catch { /* nicht lesbar */ }
    }
    if (!frames.length) continue;
    const { img } = await ask(frames, [], (p, t) => onP?.((i + p * batch.length) / todo.length, t));
    const rows = batch.map((a) => ({ a, vs: img.filter((_, k) => owner[k] === a.id).map(normalize) })).filter((x) => x.vs.length);
    await db.embeds.bulkPut(rows.map((x) => ({ assetId: x.a.id, v: mean(x.vs), model: CLIP_ID, at: Date.now() })));
    n += rows.length;
  }
  onP?.(1, 'Fertig');
  return n;
}

export interface Hit { asset: Asset; score: number }
async function hits(list: { id: string; score: number }[]): Promise<Hit[]> {
  const as = await db.assets.bulkGet(list.map((x) => x.id));
  return list.map((x, i) => ({ asset: as[i]!, score: x.score })).filter((x) => x.asset);
}

/** Suche mit einem deutschen Satz, z. B. „Autos bei Nacht mit Regen“ */
export async function searchBySentence(q: string, onP?: Progress): Promise<{ hits: Hit[]; en: string; unknown: string[] }> {
  const { en, unknown } = deToEn(q);
  if (!en) return { hits: [], en, unknown };
  const all = await db.embeds.toArray();
  if (!all.length) throw new Error('Noch keine Medien analysiert – tippe zuerst auf „Medien analysieren“.');
  const { txt } = await ask([], [en], onP);
  return { hits: await hits(rank(normalize(txt[0]), all.map((x) => ({ id: x.assetId, v: x.v })), 'text')), en, unknown };
}

/** Ähnliche Aufnahmen wie ein bestimmtes Medium – braucht nur die gespeicherten Fingerabdrücke */
export async function similarTo(assetId: string): Promise<Hit[]> {
  const me = await db.embeds.get(assetId);
  if (!me) throw new Error('Dieses Medium ist noch nicht analysiert');
  const all = await db.embeds.toArray();
  return hits(rank(me.v, all.map((x) => ({ id: x.assetId, v: x.v })), 'image', 40, assetId));
}
