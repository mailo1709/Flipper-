// Download-Warteschlange (ohne DOM/IndexedDB-Abhängigkeit → per Vitest testbar).
// - parallel (einstellbar), Pause/Fortsetzen, Wiederaufnahme nach App-Neustart
// - Duplikat-Erkennung über Schlüssel (Quelle+ID) und Inhalts-Hash
// - holt neue Kandidaten („Discovery“) nur, wenn für ein Paket zu wenig in der Warteschlange ist

export type ItemStatus = 'queued' | 'active' | 'done' | 'failed' | 'dup' | 'skipped';

export interface QueueItem {
  key: string;
  pkg: string;
  status: ItemStatus;
  url: string;
  meta: Record<string, any>;
  bytes?: number;
  expectedBytes?: number;
  attempts: number;
  error?: string;
  hash?: string;
  addedAt: number;
}

export interface Candidate { key: string; url: string; meta: Record<string, any>; expectedBytes?: number }

export interface PackageSpec { id: string; target: number }

export interface Counts { queued: number; active: number; done: number; failed: number; dup: number; skipped: number; bytes: number }

/** Persistenz (App: IndexedDB, Tests: Speicher) */
export interface QueueStore {
  /** Fügt nur neue Schlüssel hinzu; liefert Anzahl tatsächlich neuer */
  add(items: QueueItem[]): Promise<number>;
  nextQueued(pkgs: string[], limit: number, exclude: Set<string>): Promise<QueueItem[]>;
  update(key: string, patch: Partial<QueueItem>): Promise<void>;
  counts(pkg: string): Promise<Counts>;
  /** Nach Neustart/Pause: „active“ → „queued“ */
  resetActive(): Promise<number>;
  hasHash(hash: string): Promise<boolean>;
  getCursor(pkg: string): Promise<any>;
  setCursor(pkg: string, cursor: any): Promise<void>;
}

export interface QueueDeps {
  store: QueueStore;
  /** Neue Kandidaten für ein Paket; next = null → keine weiteren Treffer */
  discover(pkg: string, cursor: any, signal: AbortSignal): Promise<{ items: Candidate[]; next: any | null }>;
  /** Datei laden und speichern; liefert Größe und Inhalts-Hash */
  download(item: QueueItem, signal: AbortSignal, onBytes: (n: number) => void): Promise<{ bytes: number; hash: string }>;
  /** Nach erfolgreichem Download: Mediathek-Eintrag anlegen usw. */
  finalize(item: QueueItem): Promise<void>;
  /** Duplikat/Fehler: gespeicherte Datei wieder löschen */
  discard?(item: QueueItem): Promise<void>;
  /** Vor jedem Download: noch genug Speicher? (false → Pause) */
  hasSpace?(): Promise<boolean>;
  sleep?(ms: number): Promise<void>;
  now?(): number;
}

export interface QueueOptions { parallel: number; maxAttempts?: number; retryDelayMs?: number }

export type QueueState = 'idle' | 'running' | 'paused' | 'done';
export interface QueueSnapshot { state: QueueState; active: Map<string, number>; message?: string }

export class DownloadQueue {
  state: QueueState = 'idle';
  message?: string;
  /** Laufende Downloads: Schlüssel → bisher geladene Bytes */
  active = new Map<string, number>();
  private pkgs: PackageSpec[] = [];
  private parallel: number;
  private ctrl = new Map<string, AbortController>();
  private discovering = new Set<string>();
  private exhausted = new Set<string>();
  private listeners = new Set<() => void>();
  private loopPromise: Promise<void> | null = null;
  private wake: (() => void) | null = null;
  /** Streng steigende Reihenfolge-Nummer (FIFO), auch wenn mehrere Seiten in derselben Millisekunde kommen */
  private lastAdded = 0;

  constructor(private deps: QueueDeps, private opts: QueueOptions) {
    this.parallel = Math.max(1, opts.parallel);
  }

  onChange(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit() { this.listeners.forEach((f) => f()); }
  private sleep(ms: number) { return this.deps.sleep ? this.deps.sleep(ms) : new Promise<void>((r) => setTimeout(r, ms)); }
  private now() { return this.deps.now ? this.deps.now() : Date.now(); }

  setParallel(n: number) { this.parallel = Math.max(1, Math.min(8, n)); this.poke(); this.emit(); }
  getParallel() { return this.parallel; }

  /** Nach App-Start: unterbrochene Downloads wieder einreihen */
  async recover() { return this.deps.store.resetActive(); }

  async start(pkgs: PackageSpec[]) {
    this.pkgs = pkgs;
    this.exhausted.clear();
    this.message = undefined;
    await this.deps.store.resetActive();
    this.state = 'running';
    this.emit();
    if (!this.loopPromise) this.loopPromise = this.loop().finally(() => { this.loopPromise = null; });
    return this.loopPromise;
  }

  pause(message?: string) {
    if (this.state !== 'running') return;
    this.state = 'paused';
    this.message = message;
    for (const c of this.ctrl.values()) c.abort();
    this.emit();
    this.poke();
  }

  resume() {
    if (this.state !== 'paused') return;
    return this.start(this.pkgs);
  }

  private poke() { this.wake?.(); }

  private async need(pkg: PackageSpec): Promise<{ missing: number; queued: number }> {
    const c = await this.deps.store.counts(pkg.id);
    return { missing: pkg.target - c.done - c.queued - c.active, queued: c.queued };
  }

  private async discoverFor(pkg: PackageSpec) {
    if (this.discovering.has(pkg.id) || this.exhausted.has(pkg.id)) return;
    this.discovering.add(pkg.id);
    const ac = new AbortController();
    this.ctrl.set('discover:' + pkg.id, ac);
    try {
      let rounds = 0;
      // Solange suchen, bis genug Kandidaten da sind (max. 5 Seiten am Stück)
      while (this.state === 'running' && rounds++ < 5) {
        const { missing } = await this.need(pkg);
        if (missing <= 0) break;
        const cursor = await this.deps.store.getCursor(pkg.id);
        if (cursor?.exhausted) { this.exhausted.add(pkg.id); break; }
        const res = await this.deps.discover(pkg.id, cursor, ac.signal);
        const fresh = res.items.slice(0, Math.max(0, missing) + 4).map<QueueItem>((c) => {
          this.lastAdded = Math.max(this.now(), this.lastAdded + 1);
          return { key: c.key, pkg: pkg.id, status: 'queued', url: c.url, meta: c.meta, expectedBytes: c.expectedBytes, attempts: 0, addedAt: this.lastAdded };
        });
        await this.deps.store.add(fresh);
        await this.deps.store.setCursor(pkg.id, res.next ?? { exhausted: true });
        if (res.next === null) { this.exhausted.add(pkg.id); break; }
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') { this.message = `Suche (${pkg.id}): ${e?.message || e}`; this.emit(); }
    } finally {
      this.discovering.delete(pkg.id);
      this.ctrl.delete('discover:' + pkg.id);
      this.poke();
    }
  }

  private async runItem(item: QueueItem) {
    const { store } = this.deps;
    const ac = new AbortController();
    this.ctrl.set(item.key, ac);
    this.active.set(item.key, 0);
    await store.update(item.key, { status: 'active', attempts: item.attempts + 1 });
    this.emit();
    try {
      const r = await this.deps.download(item, ac.signal, (n) => { this.active.set(item.key, n); this.emit(); });
      const done = { ...item, bytes: r.bytes, hash: r.hash };
      if (await store.hasHash(r.hash)) {
        await this.deps.discard?.(done);
        await store.update(item.key, { status: 'dup', bytes: 0, hash: r.hash });
      } else {
        // Erst Mediathek-Eintrag anlegen, dann als fertig markieren – ein Abbruch dazwischen
        // (App geschlossen) führt so nur zu einem erneuten Download, nie zu einer „Leiche“
        await this.deps.finalize(done);
        await store.update(item.key, { status: 'done', bytes: r.bytes, hash: r.hash });
      }
    } catch (e: any) {
      if (ac.signal.aborted) {
        await store.update(item.key, { status: 'queued', attempts: item.attempts }); // Pause: später erneut
      } else {
        const attempts = item.attempts + 1;
        const max = this.opts.maxAttempts ?? 3;
        const permanent = e?.permanent === true;
        await store.update(item.key, { status: permanent || attempts >= max ? 'failed' : 'queued', attempts, error: String(e?.message || e) });
        await this.deps.discard?.(item);
        if (!permanent && attempts < max) await this.sleep((this.opts.retryDelayMs ?? 2000) * attempts);
      }
    } finally {
      this.ctrl.delete(item.key);
      this.active.delete(item.key);
      this.emit();
      this.poke();
    }
  }

  private async loop() {
    const running = new Set<Promise<void>>();
    while (this.state === 'running') {
      // Discovery für Pakete mit zu wenigen Kandidaten anstoßen
      let open = 0;
      for (const p of this.pkgs) {
        const { missing, queued } = await this.need(p);
        if (missing > 0 && queued < this.parallel * 2) this.discoverFor(p);
        if (missing > 0 || queued > 0) open++;
      }
      // Freie Plätze füllen
      if (running.size < this.parallel) {
        if (this.deps.hasSpace && !(await this.deps.hasSpace())) { this.pause('Speicher fast voll – Downloads pausiert'); break; }
        const ids = this.pkgs.map((p) => p.id);
        const next = await this.deps.store.nextQueued(ids, this.parallel - running.size, new Set(this.active.keys()));
        // Nicht mehr laden als das Ziel des Pakets erlaubt
        for (const item of next) {
          const spec = this.pkgs.find((p) => p.id === item.pkg)!;
          const c = await this.deps.store.counts(item.pkg);
          if (c.done + c.active >= spec.target) { await this.deps.store.update(item.key, { status: 'skipped' }); continue; }
          const pr = this.runItem(item);
          running.add(pr);
          pr.finally(() => running.delete(pr));
        }
      }
      const allDone = open === 0 || this.pkgs.every((p) => this.exhausted.has(p.id));
      if (!running.size && !this.discovering.size) {
        const anyQueued = (await Promise.all(this.pkgs.map((p) => this.deps.store.counts(p.id)))).some((c) => c.queued > 0);
        if (allDone && !anyQueued) { this.state = 'done'; this.emit(); break; }
      }
      // Warten, bis etwas passiert (Download fertig, Discovery fertig, Pause)
      await new Promise<void>((r) => { this.wake = r; setTimeout(r, 250); });
      this.wake = null;
    }
    await Promise.allSettled([...running]);
    this.emit();
  }
}

/** Einfache In-Memory-Implementierung (Tests, Vorschau) */
export class MemoryStore implements QueueStore {
  items = new Map<string, QueueItem>();
  cursors = new Map<string, any>();
  async add(items: QueueItem[]) {
    let n = 0;
    for (const it of items) if (!this.items.has(it.key)) { this.items.set(it.key, { ...it }); n++; }
    return n;
  }
  async nextQueued(pkgs: string[], limit: number, exclude: Set<string>) {
    return [...this.items.values()].filter((i) => i.status === 'queued' && pkgs.includes(i.pkg) && !exclude.has(i.key)).sort((a, b) => a.addedAt - b.addedAt).slice(0, limit).map((i) => ({ ...i }));
  }
  async update(key: string, patch: Partial<QueueItem>) { const i = this.items.get(key); if (i) Object.assign(i, patch); }
  async counts(pkg: string): Promise<Counts> {
    const c: Counts = { queued: 0, active: 0, done: 0, failed: 0, dup: 0, skipped: 0, bytes: 0 };
    for (const i of this.items.values()) if (i.pkg === pkg) { c[i.status]++; if (i.status === 'done') c.bytes += i.bytes || 0; }
    return c;
  }
  async resetActive() { let n = 0; for (const i of this.items.values()) if (i.status === 'active') { i.status = 'queued'; n++; } return n; }
  async hasHash(hash: string) { for (const i of this.items.values()) if (i.status === 'done' && i.hash === hash) return true; return false; }
  async getCursor(pkg: string) { return this.cursors.get(pkg) ?? null; }
  async setCursor(pkg: string, c: any) { this.cursors.set(pkg, c); }
}
