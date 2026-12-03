// Doppelte Dateien finden: erst gleiche Größe + Art, dann SHA-256 über Anfang + Ende (schnell auch bei 4K-Videos)
import { db } from '../db/db';
import { readFile } from '../storage/files';
import { deleteAssets } from './manage';
import { useProject } from '../store/projectStore';
import type { Asset } from '../types';

const CHUNK = 1 << 20;

async function fingerprint(b: Blob): Promise<string> {
  const head = await b.slice(0, CHUNK).arrayBuffer();
  const tail = b.size > CHUNK ? await b.slice(Math.max(CHUNK, b.size - CHUNK)).arrayBuffer() : new ArrayBuffer(0);
  const all = new Uint8Array(head.byteLength + tail.byteLength);
  all.set(new Uint8Array(head), 0); all.set(new Uint8Array(tail), head.byteLength);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
  return b.size + ':' + Array.from(d.slice(0, 16), (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Gruppen gleicher Dateien; das erste Element jeder Gruppe ist das älteste (wird behalten). */
export async function findDuplicates(onP?: (done: number, total: number) => void): Promise<Asset[][]> {
  const all = await db.assets.toArray();
  const sized: { a: Asset; size: number }[] = [];
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    let size = a.size;
    if (!size) size = await readFile(a.path).then((b) => b.size).catch(() => 0);
    if (size) sized.push({ a, size });
    if (i % 200 === 0) onP?.(i, all.length * 2);
  }
  const bySize = new Map<string, { a: Asset; size: number }[]>();
  for (const x of sized) { const k = x.a.kind + ':' + x.size; (bySize.get(k) ?? bySize.set(k, []).get(k)!).push(x); }
  const cands = [...bySize.values()].filter((g) => g.length > 1).flat();
  const byHash = new Map<string, Asset[]>();
  let n = 0;
  for (const { a } of cands) {
    const fp = await readFile(a.path).then(fingerprint).catch(() => null);
    if (fp) (byHash.get(a.kind + fp) ?? byHash.set(a.kind + fp, []).get(a.kind + fp)!).push(a);
    onP?.(all.length + Math.round((++n / cands.length) * all.length), all.length * 2);
  }
  return [...byHash.values()]
    .map((g) => g.sort((x, y) => x.createdAt - y.createdAt))
    // gleicher Speicherpfad = derselbe Eintrag doppelt, Datei nicht löschen → nur echte Kopien
    .map((g) => g.filter((a, i) => i === 0 || a.path !== g[0].path))
    .filter((g) => g.length > 1);
}

function remap(json: string, map: Map<string, string>): string {
  let s = json;
  for (const [from, to] of map) s = s.split(`"${from}"`).join(`"${to}"`);
  return s;
}

/** Löscht die Kopien, behält jeweils das älteste Medium und biegt Projekte (auch Sicherungsstände) darauf um. */
export async function removeDuplicates(groups: Asset[][]): Promise<number> {
  const map = new Map<string, string>();
  for (const [keep, ...dups] of groups) {
    for (const d of dups) map.set(d.id, keep.id);
    const tags = [...new Set([...keep.tags, ...dups.flatMap((d) => d.tags)])];
    const folders = [...new Set([...(keep.folders ?? []), ...dups.flatMap((d) => d.folders ?? [])])];
    await db.assets.update(keep.id, { tags, folders, favorite: dups.some((d) => d.favorite) ? 1 : keep.favorite, search: [keep.title, ...tags].join(' ').toLowerCase() });
  }
  if (!map.size) return 0;
  const open = useProject.getState().project;
  for (const p of await db.projects.toArray()) {
    if (open && p.id === open.id) continue;
    const s = JSON.stringify(p.data), r = remap(s, map);
    if (r !== s) await db.projects.update(p.id, { data: JSON.parse(r) });
  }
  for (const v of await db.versions.toArray()) {
    const s = JSON.stringify(v.data), r = remap(s, map);
    if (r !== s && v.id != null) await db.versions.update(v.id, { data: JSON.parse(r) });
  }
  if (open) {
    const s = JSON.stringify(open.data);
    if (remap(s, map) !== s) useProject.getState().commit((d) => { Object.assign(d, JSON.parse(remap(JSON.stringify(d), map))); });
  }
  return deleteAssets([...map.keys()]);
}
