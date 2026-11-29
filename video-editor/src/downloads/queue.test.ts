import { describe, it, expect } from 'vitest';
import { DownloadQueue, MemoryStore, type QueueDeps, type Candidate } from './queue';
import { Limiter } from './limiter';

const tick = () => new Promise((r) => setTimeout(r, 1));

function setup(opts: { perPage?: number; pages?: number; dupEvery?: number; failKeys?: string[]; delay?: number } = {}) {
  const store = new MemoryStore();
  let concurrent = 0, maxConcurrent = 0, discoverCalls = 0;
  const finalized: string[] = [];
  const failCount = new Map<string, number>();
  const deps: QueueDeps = {
    store,
    sleep: () => tick() as Promise<void>,
    async discover(pkg, cursor) {
      discoverCalls++;
      const page = cursor?.page ?? 1;
      const per = opts.perPage ?? 5;
      const items: Candidate[] = Array.from({ length: per }, (_, i) => ({ key: `${pkg}:${(page - 1) * per + i}`, url: 'u', meta: {}, expectedBytes: 100 }));
      return { items, next: page < (opts.pages ?? 10) ? { page: page + 1 } : null };
    },
    async download(item, signal, onBytes) {
      concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
      try {
        for (let i = 0; i < 3; i++) {
          await new Promise((r) => setTimeout(r, opts.delay ?? 2));
          if (signal.aborted) throw Object.assign(new Error('abgebrochen'), { name: 'AbortError' });
          onBytes((i + 1) * 33);
        }
        if (opts.failKeys?.includes(item.key)) {
          const n = (failCount.get(item.key) ?? 0) + 1; failCount.set(item.key, n);
          throw new Error('HTTP 500');
        }
        const num = +item.key.split(':')[1];
        const hash = opts.dupEvery && num % opts.dupEvery === 1 ? 'same' : 'h' + item.key;
        return { bytes: 100, hash };
      } finally { concurrent--; }
    },
    async finalize(item) { finalized.push(item.key); },
  };
  return { store, deps, finalized, stats: () => ({ maxConcurrent, discoverCalls, failCount }) };
}

describe('DownloadQueue', () => {
  it('lädt genau die Zielmenge pro Paket und hält die Parallelität ein', async () => {
    const s = setup();
    const q = new DownloadQueue(s.deps, { parallel: 3 });
    await q.start([{ id: 'a', target: 12 }, { id: 'b', target: 4 }]);
    expect(q.state).toBe('done');
    expect((await s.store.counts('a')).done).toBe(12);
    expect((await s.store.counts('b')).done).toBe(4);
    expect(s.stats().maxConcurrent).toBeLessThanOrEqual(3);
    expect(s.stats().maxConcurrent).toBeGreaterThan(1);
    expect(s.finalized).toHaveLength(16);
  });

  it('erkennt Duplikate über den Inhalts-Hash', async () => {
    const s = setup({ dupEvery: 3 });
    const q = new DownloadQueue(s.deps, { parallel: 1 });
    await q.start([{ id: 'a', target: 6 }]);
    const c = await s.store.counts('a');
    expect(c.done).toBe(6);
    expect(c.dup).toBeGreaterThan(0);
    expect(new Set([...s.store.items.values()].filter((i) => i.status === 'done').map((i) => i.hash)).size).toBe(6);
  });

  it('überspringt bereits bekannte Schlüssel (kein doppelter Download)', async () => {
    const s = setup();
    await s.store.add([{ key: 'a:0', pkg: 'a', status: 'done', url: 'u', meta: {}, attempts: 1, addedAt: 0, bytes: 100, hash: 'ha:0' }]);
    const q = new DownloadQueue(s.deps, { parallel: 2 });
    await q.start([{ id: 'a', target: 5 }]);
    expect(s.finalized).not.toContain('a:0');
    expect((await s.store.counts('a')).done).toBe(5);
  });

  it('wiederholt Fehler und markiert nach maxAttempts als fehlgeschlagen', async () => {
    const s = setup({ failKeys: ['a:1'] });
    const q = new DownloadQueue(s.deps, { parallel: 2, maxAttempts: 3, retryDelayMs: 0 });
    await q.start([{ id: 'a', target: 5 }]);
    expect(s.stats().failCount.get('a:1')).toBe(3);
    expect(s.store.items.get('a:1')!.status).toBe('failed');
    expect((await s.store.counts('a')).done).toBe(5); // Ersatz aus weiteren Treffern
  });

  it('Pause bricht laufende Downloads ab und Fortsetzen macht weiter', async () => {
    const s = setup({ delay: 10 });
    const q = new DownloadQueue(s.deps, { parallel: 2 });
    const run = q.start([{ id: 'a', target: 10 }]);
    await new Promise((r) => setTimeout(r, 45));
    q.pause();
    await run;
    expect(q.state).toBe('paused');
    const mid = await s.store.counts('a');
    expect(mid.active).toBe(0);
    expect(mid.done).toBeLessThan(10);
    await q.resume();
    expect((await s.store.counts('a')).done).toBe(10);
  });

  it('setzt nach einem App-Neustart „aktive“ Einträge zurück und lädt sie erneut', async () => {
    const s = setup();
    await s.store.add([{ key: 'a:0', pkg: 'a', status: 'active', url: 'u', meta: {}, attempts: 1, addedAt: 0 }]);
    s.store.cursors.set('a', { page: 2 });
    const q = new DownloadQueue(s.deps, { parallel: 2 });
    expect(await q.recover()).toBe(1);
    await q.start([{ id: 'a', target: 3 }]);
    expect(s.finalized).toContain('a:0');
    expect([...s.store.items.keys()].some((k) => k === 'a:5')).toBe(true); // ab gespeicherter Seite 2 weiter
  });

  it('endet sauber, wenn die Quelle keine Treffer mehr hat', async () => {
    const s = setup({ pages: 1, perPage: 3 });
    const q = new DownloadQueue(s.deps, { parallel: 2 });
    await q.start([{ id: 'a', target: 50 }]);
    expect(q.state).toBe('done');
    expect((await s.store.counts('a')).done).toBe(3);
    expect(await s.store.getCursor('a')).toEqual({ exhausted: true });
  });

  it('pausiert, wenn der Speicher knapp wird', async () => {
    const s = setup();
    let n = 0;
    s.deps.hasSpace = async () => ++n < 4;
    const q = new DownloadQueue(s.deps, { parallel: 1 });
    await q.start([{ id: 'a', target: 20 }]);
    expect(q.state).toBe('paused');
    expect(q.message).toMatch(/Speicher/);
  });
});

it('lädt in Fund-Reihenfolge, auch wenn mehrere Seiten in derselben Millisekunde kommen', async () => {
  const s = setup({ perPage: 2 });
  const order: string[] = [];
  const fin = s.deps.finalize;
  s.deps.finalize = async (i) => { order.push(i.key); await fin(i); };
  s.deps.now = () => 1000; // eingefrorene Uhr
  const q = new DownloadQueue(s.deps, { parallel: 1 });
  await q.start([{ id: 'a', target: 6 }]);
  expect(order).toEqual(['a:0', 'a:1', 'a:2', 'a:3', 'a:4', 'a:5']);
});

describe('Limiter', () => {
  it('hält den Mindestabstand ein und respektiert das Tageslimit', async () => {
    let t = 1_000_000;
    const sleeps: number[] = [];
    const L = new Limiter(700, 3, () => t, async (ms) => { sleeps.push(ms); t += ms; });
    await L.wait(); await L.wait(); await L.wait();
    expect(sleeps).toEqual([700, 700]);
    await expect(L.wait()).rejects.toThrow(/Tageslimit/);
    L.backoff(5000);
    expect(L.usage().count).toBe(3);
  });
});
