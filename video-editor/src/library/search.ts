// Suche & Listen über IndexedDB-Indizes – auch bei 30.000+ Einträgen schnell.
// Liefert nur Primärschlüssel; Zeilen werden für den sichtbaren Bereich nachgeladen.
import Dexie from 'dexie';
import { db } from '../db/db';
import type { Asset, AssetCategory } from '../types';
import { queryTokens } from './tokenize';

export interface AssetQuery {
  category: AssetCategory;
  sub?: string | null;
  text?: string;
  favOnly?: boolean;
  bpmMin?: number; bpmMax?: number;
  durMin?: number; durMax?: number;
}

const hasRowFilter = (q: AssetQuery) => !!(q.favOnly || q.bpmMin || q.bpmMax || q.durMin || q.durMax);

function rowMatches(a: Asset, q: AssetQuery, tokens: string[]) {
  if (a.category !== q.category) return false;
  if (q.sub && a.sub !== q.sub) return false;
  if (q.favOnly && !a.favorite) return false;
  if (q.bpmMin && (!a.bpm || a.bpm < q.bpmMin)) return false;
  if (q.bpmMax && (!a.bpm || a.bpm > q.bpmMax)) return false;
  if (q.durMin && (a.duration ?? 0) < q.durMin) return false;
  if (q.durMax && (a.duration ?? Infinity) > q.durMax) return false;
  // Alle Suchwörter müssen als Präfix eines Wortes vorkommen
  const words = a.words ?? [];
  return tokens.every((t) => words.some((w) => w.startsWith(t)));
}

export async function searchKeys(q: AssetQuery): Promise<string[]> {
  const tokens = queryTokens(q.text ?? '');
  if (tokens.length) {
    // Seltenstes Wort zuerst wäre ideal; das längste ist eine gute Näherung
    const lead = [...tokens].sort((a, b) => b.length - a.length)[0];
    const rows = await db.assets.where('words').startsWith(lead).distinct().toArray();
    return rows.filter((a) => rowMatches(a, q, tokens)).sort(byFavTitle).map((a) => a.id);
  }
  if (hasRowFilter(q)) {
    const coll = q.sub ? db.assets.where('[category+sub]').equals([q.category, q.sub]) : db.assets.where('category').equals(q.category);
    const rows = await coll.toArray();
    return rows.filter((a) => rowMatches(a, q, [])).sort(byFavTitle).map((a) => a.id);
  }
  // Ohne Filter: nur Schlüssel, nach Titel sortiert, Favoriten vorne
  const keys = q.sub
    ? await db.assets.where('[category+sub+title]').between([q.category, q.sub, Dexie.minKey], [q.category, q.sub, Dexie.maxKey]).primaryKeys()
    : await db.assets.where('[category+title]').between([q.category, Dexie.minKey], [q.category, Dexie.maxKey]).primaryKeys();
  const favs = await db.assets.where('favorite').equals(1).filter((a) => a.category === q.category && (!q.sub || a.sub === q.sub)).primaryKeys();
  if (!favs.length) return keys as string[];
  const fs = new Set(favs as string[]);
  return [...(favs as string[]), ...(keys as string[]).filter((k) => !fs.has(k))];
}

function byFavTitle(a: Asset, b: Asset) {
  return b.favorite - a.favorite || a.title.localeCompare(b.title);
}

export async function countByCategory(): Promise<Record<string, { n: number; bytes: number }>> {
  const out: Record<string, { n: number; bytes: number }> = {};
  await db.assets.each((a) => {
    const k = a.category;
    (out[k] ??= { n: 0, bytes: 0 }).n++;
    out[k].bytes += a.size || 0;
  });
  return out;
}
