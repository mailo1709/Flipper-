// Download-Center: verbindet Warteschlange, APIs, OPFS und Mediathek
import { create } from 'zustand';
import { db, getSetting, setSetting, type DlItemRow } from '../db/db';
import { DownloadQueue, type QueueStore, type QueueItem, type Counts, type QueueDeps } from './queue';
import { CATALOG, type PackageDef } from './catalog';
import { SEARCH, HttpError, limiters, type ApiKeys } from './sources';
import { openFileWriter, deleteFile, writeFile, readFile } from '../storage/files';
import { saveAsset } from '../library/assetStore';
import { makeImageThumb, makeVideoThumb } from '../library/thumbs';
import { storageInfo } from '../storage/persist';
import type { Asset } from '../types';

// ── Persistenz in IndexedDB ──
class DexieQueueStore implements QueueStore {
  async add(items: QueueItem[]) {
    if (!items.length) return 0;
    const existing = await db.dlItems.bulkGet(items.map((i) => i.key));
    const fresh = items.filter((_, i) => !existing[i]);
    if (fresh.length) await db.dlItems.bulkAdd(fresh as DlItemRow[]).catch(() => {});
    return fresh.length;
  }
  async nextQueued(pkgs: string[], limit: number, exclude: Set<string>) {
    const out: QueueItem[] = [];
    // Reihum über die Pakete, damit alle gleichmäßig wachsen
    for (const pkg of pkgs) {
      const rows = await db.dlItems.where('[pkg+status]').equals([pkg, 'queued']).limit(limit + exclude.size).toArray();
      for (const r of rows) if (!exclude.has(r.key)) { out.push(r as QueueItem); break; }
      if (out.length >= limit) break;
    }
    if (out.length < limit) {
      for (const pkg of pkgs) {
        const rows = await db.dlItems.where('[pkg+status]').equals([pkg, 'queued']).limit(limit * 2 + exclude.size).toArray();
        for (const r of rows) if (!exclude.has(r.key) && !out.some((o) => o.key === r.key)) { out.push(r as QueueItem); if (out.length >= limit) break; }
        if (out.length >= limit) break;
      }
    }
    return out.sort((a, b) => a.addedAt - b.addedAt);
  }
  async update(key: string, patch: Partial<QueueItem>) { await db.dlItems.update(key, patch as any); }
  async counts(pkg: string): Promise<Counts> { return pkgCounts(pkg); }
  async resetActive() { return db.dlItems.where('status').equals('active').modify({ status: 'queued' }); }
  async hasHash(hash: string) { return (await db.dlItems.where('hash').equals(hash).filter((r) => r.status === 'done').count()) > 0; }
  async getCursor(pkg: string) { return getSetting(`dl.cursor.${pkg}`, null); }
  async setCursor(pkg: string, c: any) { await setSetting(`dl.cursor.${pkg}`, c); }
}

export async function pkgCounts(pkg: string): Promise<Counts> {
  const c: Counts = { queued: 0, active: 0, done: 0, failed: 0, dup: 0, skipped: 0, bytes: 0 };
  for (const st of ['queued', 'active', 'done', 'failed', 'dup', 'skipped'] as const) {
    c[st] = await db.dlItems.where('[pkg+status]').equals([pkg, st]).count();
  }
  await db.dlItems.where('[pkg+status]').equals([pkg, 'done']).each((r) => { c.bytes += r.bytes || 0; });
  return c;
}

const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, '_').slice(0, 80);
const pathFor = (item: QueueItem, def: PackageDef) => `media/${def.category}/${def.sub}/${slug(item.key)}${item.meta.ext || ''}`;
const thumbFor = (item: QueueItem, def: PackageDef) => `thumbs/${def.category}/${def.sub}/${slug(item.key)}.jpg`;
const defOf = (pkg: string) => CATALOG.find((p) => p.id === pkg)!;

async function sha256Hex(buf: ArrayBuffer) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ── Zustand für die Oberfläche ──
interface DlState {
  state: 'idle' | 'running' | 'paused' | 'done';
  message?: string;
  active: { key: string; title: string; bytes: number; expected?: number }[];
  log: string[];
  parallel: number;
  quality: 'large' | 'medium';
  /** Abweichende Zielmengen je Paket (z. B. 50-GB-Plan) */
  targets: Record<string, number>;
}
export const useDownloads = create<DlState>(() => ({ state: 'idle', active: [], log: [], parallel: 3, quality: 'large', targets: {} }));
getSetting<Record<string, number>>('dl.targets', {}).then((t) => useDownloads.setState({ targets: t })).catch(() => {});
export const targetOf = (p: PackageDef) => useDownloads.getState().targets[p.id] ?? p.target;
/** Zielmengen setzen (leer = volle Mengen) */
export async function setTargets(t: Record<string, number>) { useDownloads.setState({ targets: t }); await setSetting('dl.targets', t); }
const log = (s: string) => useDownloads.setState((st) => ({ log: [`${new Date().toLocaleTimeString('de-DE')} ${s}`, ...st.log].slice(0, 40) }));

let queue: DownloadQueue | null = null;

function makeDeps(keys: ApiKeys): QueueDeps {
  return {
    store: new DexieQueueStore(),
    async discover(pkg, cursor, signal) {
      const def = defOf(pkg);
      const lanes = def.sources.flatMap((s) => def.queries.map((q) => `${s}|${q}`));
      const cur = cursor ?? { lane: 0, pages: {} as Record<string, number>, done: [] as string[] };
      const open = lanes.filter((l) => !cur.done.includes(l));
      if (!open.length) return { items: [], next: null };
      const lane = open[cur.lane % open.length];
      const [src, query] = lane.split('|') as [keyof typeof SEARCH, string];
      const page = cur.pages[lane] ?? 1;
      let items: any[] = [], hasMore = false;
      try {
        const r = await SEARCH[src]({ kind: def.kind, query, page, keys, videoQuality: useDownloads.getState().quality, signal, minDuration: def.minDuration, maxDuration: def.maxDuration });
        items = r.items; hasMore = r.hasMore;
      } catch (e: any) {
        if (e?.name === 'AbortError') throw e;
        log(`⚠️ ${src} „${query}“: ${e.message}`);
        if (e instanceof HttpError && e.status === 401) cur.done.push(...lanes.filter((l) => l.startsWith(src + '|'))); // ohne Key: Quelle überspringen
        else if (e?.daily) cur.done.push(...lanes.filter((l) => l.startsWith(src + '|')));
        else hasMore = page < 3;
      }
      const next = { lane: cur.lane + 1, pages: { ...cur.pages, [lane]: page + 1 }, done: hasMore ? cur.done : [...cur.done, lane] };
      const stillOpen = lanes.filter((l) => !next.done.includes(l));
      return { items, next: stillOpen.length ? next : null };
    },
    async download(item, signal, onBytes) {
      if (!navigator.onLine) { queue?.pause('Keine Internetverbindung – pausiert'); throw Object.assign(new Error('offline'), { name: 'AbortError' }); }
      const def = defOf(item.pkg);
      let res: Response;
      try {
        res = await fetch(item.url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      } catch (e: any) {
        if (signal.aborted) throw e;
        // Netzwerkfehler oder Server ohne CORS-Freigabe (kann der Browser nicht unterscheiden)
        throw new Error(navigator.onLine ? 'Server erlaubt keinen Browser-Download (CORS) oder Netzwerkfehler' : 'offline');
      }
      if (!res.ok || !res.body) throw new HttpError(res.status, `HTTP ${res.status}`);
      const path = pathFor(item, def);
      const w = await openFileWriter(path);
      const reader = res.body.getReader();
      let bytes = 0;
      const head: Uint8Array[] = [];
      let headLen = 0;
      let tail: Uint8Array[] = [];
      let tailLen = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          // Kopie behalten: der Block wird gleich an den Speicher-Worker übertragen (und dabei geleert)
          if (headLen < 262144) { head.push(value.slice(0, 262144 - headLen)); headLen += Math.min(value.length, 262144 - headLen); }
          // Letzte ≥ 64 KB ebenfalls (als Kopie) merken
          tail.push(value.slice());
          tailLen += value.length;
          while (tail.length > 1 && tailLen - tail[0].length >= 65536) { tailLen -= tail[0].length; tail.shift(); }
          bytes += value.length;
          await w.write(value);
          onBytes(bytes);
        }
        await w.close();
      } catch (e) {
        await w.abort().catch(() => {});
        throw e;
      }
      if (bytes < 256) { await deleteFile(path); throw new HttpError(422, 'Datei leer', true); }
      // Inhalts-Hash: erste 256 KB + letzte 64 KB + Größe (schnell, auch bei großen Videos)
      const parts = [...head, ...tail];
      const h = new Uint8Array(parts.reduce((n, c) => n + c.length, 0));
      let o = 0;
      for (const c of parts) { h.set(c, o); o += c.length; }
      return { bytes, hash: (await sha256Hex(h.buffer)) + ':' + bytes };
    },
    async discard(item) {
      await deleteFile(pathFor(item, defOf(item.pkg))).catch(() => {});
    },
    async finalize(item) {
      const def = defOf(item.pkg);
      const m = item.meta;
      const a: Asset = {
        id: `dl:${item.key}`, kind: m.kind, category: def.category, sub: def.sub, title: m.title || def.label, tags: m.tags || [], search: '',
        duration: m.duration, width: m.width, height: m.height, path: pathFor(item, def), size: item.bytes,
        source: m.source, sourceUrl: m.sourceUrl, author: m.author, license: m.license, licenseUrl: m.licenseUrl,
        favorite: 0, pack: `dl-${def.category}`, createdAt: Date.now(),
      };
      // Vorschaubild: kleines Bild der API, sonst aus der Datei erzeugen (Videos: nur Metadaten + 1 Bild)
      if (m.kind !== 'audio') {
        const tp = thumbFor(item, def);
        try {
          if (m.thumbUrl) {
            const r = await fetch(m.thumbUrl, { credentials: 'omit', referrerPolicy: 'no-referrer' });
            if (!r.ok) throw new Error('thumb');
            await writeFile(tp, await r.blob());
          } else {
            const f = await readFile(a.path);
            const t = m.kind === 'video' ? await makeVideoThumb(f) : await makeImageThumb(f);
            await writeFile(tp, t.blob);
            a.width ??= t.width; a.height ??= t.height;
          }
          a.thumbPath = tp;
        } catch { /* ohne Vorschau */ }
      }
      await saveAsset(a);
      const id = `dl-${def.category}`;
      const p = await db.packs.get(id);
      await db.packs.put({ id, name: `Download: ${def.group}`, importedAt: Date.now(), count: (p?.count ?? 0) + 1, bytes: (p?.bytes ?? 0) + (item.bytes ?? 0), source: 'download' });
    },
    async hasSpace() {
      const s = await storageInfo();
      return !s.quota || s.quota - s.usage > 1.5 * 1024 ** 3;
    },
  };
}

export async function loadKeys(): Promise<ApiKeys> { return getSetting<ApiKeys>('apiKeys', {}); }
export async function saveKeys(k: ApiKeys) { await setSetting('apiKeys', k); }

export async function startDownloads(pkgIds: string[]) {
  const keys = await loadKeys();
  const st = useDownloads.getState();
  // Freesound-Tageszähler über Neustarts hinweg erhalten
  const fu = await getSetting<{ day: string; count: number } | null>('dl.freesoundUsage', null);
  if (fu) limiters.freesound.restore(fu.day, fu.count);
  queue = new DownloadQueue(makeDeps(keys), { parallel: st.parallel, maxAttempts: 3, retryDelayMs: 3000 });
  const sync = () => {
    const q = queue!;
    useDownloads.setState({
      state: q.state, message: q.message,
      active: [...q.active.entries()].map(([key, bytes]) => ({ key, bytes, title: key })),
    });
  };
  queue.onChange(sync);
  await setSetting('dl.selected', pkgIds);
  await setSetting('dl.running', true);
  log(`▶ Start: ${pkgIds.length} Pakete, ${st.parallel} parallel`);
  const specs = pkgIds.map((id) => ({ id, target: targetOf(defOf(id)) }));
  const iv = setInterval(() => setSetting('dl.freesoundUsage', limiters.freesound.usage()), 10000);
  try {
    await queue.start(specs);
  } finally {
    clearInterval(iv);
    await setSetting('dl.freesoundUsage', limiters.freesound.usage());
    sync();
    if (queue.state === 'done') { await setSetting('dl.running', false); log('✓ Alle ausgewählten Pakete fertig'); }
    if (queue.message) log('⏸ ' + queue.message);
  }
}

export function pauseDownloads() { queue?.pause('Pausiert'); setSetting('dl.running', false); }
export function setParallel(n: number) { useDownloads.setState({ parallel: n }); queue?.setParallel(n); }
export async function resetFailed(pkg?: string) {
  const coll = pkg ? db.dlItems.where('[pkg+status]').equals([pkg, 'failed']) : db.dlItems.where('status').equals('failed');
  await coll.modify({ status: 'queued', attempts: 0, error: undefined });
}
/** Beim App-Start: wurde ein Download unterbrochen? */
export async function interruptedDownloads(): Promise<string[] | null> {
  if (!(await getSetting('dl.running', false))) return null;
  await new DexieQueueStore().resetActive();
  return getSetting<string[]>('dl.selected', []);
}
