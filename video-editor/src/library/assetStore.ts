// Zentrale Stelle zum Speichern von Assets: Waveforms in eigene Tabelle, Such-Wörter berechnen
import { db } from '../db/db';
import type { Asset } from '../types';
import { tokenize } from './tokenize';

export function withWords(a: Asset): Asset {
  const words = tokenize([a.title, a.sub, a.author, a.genre, ...(a.tags || [])].filter(Boolean).join(' '));
  return { ...a, words, search: [a.title, a.sub, a.author, ...(a.tags || [])].filter(Boolean).join(' ').toLowerCase() };
}

export async function saveAssets(list: Asset[]) {
  const rows: Asset[] = [];
  const peaks: { id: string; peaks: number[] }[] = [];
  for (const a of list) {
    const { peaks: p, ...rest } = withWords(a);
    rows.push(rest as Asset);
    if (p?.length) peaks.push({ id: a.id, peaks: p });
  }
  await db.transaction('rw', db.assets, db.peaks, async () => {
    for (let i = 0; i < rows.length; i += 500) await db.assets.bulkPut(rows.slice(i, i + 500));
    if (peaks.length) await db.peaks.bulkPut(peaks);
  });
}

export const saveAsset = (a: Asset) => saveAssets([a]);

export async function setPeaks(id: string, peaks: number[], patch: Partial<Asset> = {}) {
  await db.transaction('rw', db.assets, db.peaks, async () => {
    await db.peaks.put({ id, peaks });
    if (Object.keys(patch).length) await db.assets.update(id, patch);
  });
}
