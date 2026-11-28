// Synchroner Zugriff auf Asset-Metadaten, die im Projekt verwendet werden
import { db } from '../db/db';
import type { Asset } from '../types';

const map = new Map<string, Asset>();
export function getAsset(id?: string): Asset | undefined { return id ? map.get(id) : undefined; }
export function putAsset(a: Asset) { map.set(a.id, a); }
export async function loadAssets(ids: (string | undefined)[]) {
  const missing = [...new Set(ids.filter((x): x is string => !!x && !map.has(x)))];
  if (!missing.length) return;
  const rows = await db.assets.bulkGet(missing);
  rows.forEach((r) => r && map.set(r.id, r));
}
