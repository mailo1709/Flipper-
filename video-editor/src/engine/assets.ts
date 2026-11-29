// Synchroner Zugriff auf Asset-Metadaten (inkl. Waveform), die im Projekt verwendet werden
import { db } from '../db/db';
import type { Asset } from '../types';

const map = new Map<string, Asset>();
export function getAsset(id?: string): Asset | undefined { return id ? map.get(id) : undefined; }
export function putAsset(a: Asset) { map.set(a.id, { ...map.get(a.id), ...a }); }
export async function loadAssets(ids: (string | undefined)[], force = false) {
  const want = [...new Set(ids.filter((x): x is string => !!x && (force || !map.has(x))))];
  if (!want.length) return;
  const [rows, peaks] = await Promise.all([db.assets.bulkGet(want), db.peaks.bulkGet(want)]);
  rows.forEach((r, i) => r && map.set(r.id, { ...r, peaks: peaks[i]?.peaks }));
}
