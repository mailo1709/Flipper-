// Kern: Ziele aus config.json abarbeiten, fortsetzbar über output/state.json
import { createWriteStream, existsSync, mkdirSync, rmSync, statSync, renameSync, unlinkSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { join, relative, dirname } from 'node:path';
import { fetchRetry, writeJsonAtomic, readJson, slug, pool, Limiter } from './util.mjs';
import { processAudio, processImage, processVideo, probe, peaks, sha1File, bpm } from './media.mjs';
import * as pixabay from './sources/pixabay.mjs';
import * as freesound from './sources/freesound.mjs';
import * as openverse from './sources/openverse.mjs';

const SOURCES = { pixabay, freesound, openverse };
const dlLimiter = new Limiter(150);

export class Store {
  constructor(outDir) {
    this.out = outDir;
    this.mediaDir = join(outDir, 'media');
    this.tmp = join(outDir, 'tmp');
    this.statePath = join(outDir, 'state.json');
    this.catalogPath = join(outDir, 'catalog.json');
    this.state = readJson(this.statePath, { seen: {}, cursors: {}, hashes: {} });
    this.catalog = readJson(this.catalogPath, { items: [] });
    mkdirSync(this.mediaDir, { recursive: true });
    rmSync(this.tmp, { recursive: true, force: true }); // Reste eines Abbruchs entfernen
    mkdirSync(this.tmp, { recursive: true });
    this.dirty = 0;
  }
  save(force = false) {
    if (!force && ++this.dirty % 5) return;
    writeJsonAtomic(this.statePath, this.state);
    writeJsonAtomic(this.catalogPath, this.catalog);
  }
  count(category, sub) {
    return this.catalog.items.filter((i) => i.category === category && (sub == null || i.sub === sub)).length;
  }
}

function targets(cfg) {
  const t = [];
  for (const [mood, m] of Object.entries(cfg.music?.moods || {}))
    t.push({ kind: 'music', category: 'music', sub: mood, count: m.count, queries: m.queries, sources: cfg.music.sources, minDuration: cfg.music.minDuration, maxDuration: cfg.music.maxDuration });
  for (const [type, s] of Object.entries(cfg.sfx?.types || {}))
    t.push({ kind: 'sfx', category: 'sfx', sub: type, count: s.count, queries: s.queries, sources: cfg.sfx.sources, minDuration: 0, maxDuration: cfg.sfx.maxDuration });
  // Stock-Videos/B-Roll (neu): Kategorie „video“ mit Unterkategorien
  for (const [sub, v] of Object.entries(cfg.videos?.subs || {}))
    t.push({ kind: 'video', category: 'video', sub, count: v.count, queries: v.queries, sources: v.sources || cfg.videos.sources, quality: cfg.videos.quality, video: { maxSeconds: cfg.videos.maxSeconds ?? 60, max: cfg.videos.maxSize ?? 1920, keepAudio: cfg.videos.keepAudio !== false } });
  // Bilder: entweder alte Form (count/queries) oder Unterkategorien (subs)
  if (cfg.images?.subs) {
    for (const [sub, im] of Object.entries(cfg.images.subs))
      t.push({ kind: 'image', category: 'image', sub, count: im.count, queries: im.queries, sources: im.sources || cfg.images.sources, orientation: sub === 'sticker' ? 'all' : cfg.images.orientation, imageType: im.imageType });
  } else if (cfg.images) t.push({ kind: 'image', category: 'image', count: cfg.images.count, queries: cfg.images.queries, sources: cfg.images.sources, orientation: cfg.images.orientation });
  if (cfg.overlays) t.push({ kind: cfg.overlays.images ? 'image' : 'overlay', category: 'overlay', count: cfg.overlays.count, queries: cfg.overlays.queries, sources: cfg.overlays.sources });
  return t;
}

async function downloadTo(url, file) {
  const res = await fetchRetry(url, { timeout: 300000 }, { limiter: dlLimiter, label: 'Download' });
  if (!res.ok || !res.body) throw new Error(`Download HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
  if (statSync(file).size < 512) throw new Error('Datei zu klein / leer');
}

/** Lädt, prüft auf Duplikate, konvertiert und trägt einen Eintrag in den Katalog ein */
export async function processCandidate(store, cfg, target, c, localFile) {
  const id = `${slug(c.source, 12)}-${slug(c.sourceId, 40)}`;
  const raw = localFile ?? join(store.tmp, id + (c.ext || ''));
  let claimed = null;
  try {
    if (!localFile) await downloadTo(c.downloadUrl, raw);
    const hash = await sha1File(raw);
    if (store.state.hashes[hash]) { store.state.seen[c.key] = 'dup'; return 'dup'; }
    // Sofort reservieren – sonst rutschen parallel geladene, inhaltsgleiche Dateien durch
    store.state.hashes[hash] = id;
    claimed = hash;

    const sub = target.sub ? `${target.sub}/` : '';
    const folder = target.category === 'image' ? 'images' : target.category === 'overlay' ? 'overlays' : target.category === 'video' ? 'videos' : target.category;
    const base = `${folder}/${sub}${slug(c.title, 40)}-${id}`;
    let rel, thumbRel, meta = {};
    if (c.type === 'audio') {
      rel = `${base}.${cfg.audioFormat === 'mp3' ? 'mp3' : 'm4a'}`;
      const outFile = join(store.mediaDir, rel);
      mkdirSync(dirname(outFile), { recursive: true });
      await processAudio(raw, outFile + '.part', { bitrate: cfg.audioBitrateKbps ?? 160, format: cfg.audioFormat, loudness: target.kind === 'music' ? -16 : -18 });
      renameSync(outFile + '.part', outFile);
      const p = await probe(outFile);
      meta = { duration: Math.round(p.duration * 100) / 100, peaks: await peaks(outFile) };
      if (target.kind === 'music') { const b = await bpm(outFile).catch(() => undefined); if (b) meta.bpm = b; }
      if (target.kind === 'music' && target.minDuration && p.duration < target.minDuration - 1) { unlinkSync(outFile); delete store.state.hashes[claimed]; store.state.seen[c.key] = 'short'; return 'skip'; }
    } else if (c.type === 'image') {
      rel = `${base}.${target.sub === 'sticker' || c.ext === '.png' ? 'png' : 'jpg'}`;
      thumbRel = `thumbs/${base}.jpg`;
      const outFile = join(store.mediaDir, rel);
      mkdirSync(dirname(outFile), { recursive: true });
      mkdirSync(dirname(join(store.mediaDir, thumbRel)), { recursive: true });
      await processImage(raw, outFile, join(store.mediaDir, thumbRel), { max: cfg.maxImageSize ?? 1920, png: target.sub === 'sticker' || c.ext === '.png' });
      const p = await probe(outFile);
      meta = { width: p.width, height: p.height };
    } else {
      rel = `${base}.mp4`;
      thumbRel = `thumbs/${base}.jpg`;
      const outFile = join(store.mediaDir, rel);
      mkdirSync(dirname(outFile), { recursive: true });
      mkdirSync(dirname(join(store.mediaDir, thumbRel)), { recursive: true });
      await processVideo(raw, outFile + '.part.mp4', join(store.mediaDir, thumbRel), target.video ?? {});
      renameSync(outFile + '.part.mp4', outFile);
      const p = await probe(outFile);
      meta = { width: p.width, height: p.height, duration: Math.round(p.duration * 100) / 100 };
    }
    const size = statSync(join(store.mediaDir, rel)).size + (thumbRel ? statSync(join(store.mediaDir, thumbRel)).size : 0);
    store.catalog.items.push({
      id, file: rel, thumb: thumbRel, type: c.type, category: target.category, sub: target.sub,
      title: c.title, tags: [...new Set((c.tags || []).map((t) => String(t).toLowerCase()))].slice(0, 20),
      ...meta, source: c.source, sourceUrl: c.sourceUrl, author: c.author, license: c.license, licenseUrl: c.licenseUrl,
      size, addedAt: new Date().toISOString(),
    });
    store.state.seen[c.key] = 'ok';
    return 'ok';
  } catch (e) {
    if (claimed) delete store.state.hashes[claimed];
    store.state.seen[c.key] = 'fail';
    console.log(`   ✗ ${c.title?.slice(0, 40)} (${c.source}): ${e.message.slice(0, 160)}`);
    return 'fail';
  } finally {
    if (!localFile) rmSync(raw, { force: true });
    store.save();
  }
}

export async function runDownload(cfg, outDir, { only } = {}) {
  const store = new Store(outDir);
  let stop = false;
  const onSig = () => { if (stop) process.exit(1); stop = true; console.log('\n⏸  Stoppe nach dem aktuellen Element … (nochmal Strg+C = sofort)'); };
  process.on('SIGINT', onSig);
  try {
    for (const t of targets(cfg)) {
      if (stop) break;
      if (only && !only.split(',').some((o) => o === t.category || o === `${t.category}/${t.sub}`)) continue;
      const label = t.sub ? `${t.category}/${t.sub}` : t.category;
      const srcs = (t.sources || []).map((s) => SOURCES[s]).filter((s) => s && s.supports(t.kind));
      const usable = srcs.filter((s) => s.available());
      for (const s of srcs) if (!s.available()) console.log(`   ⚠️  ${s.name}: kein API-Key in .env – Quelle wird übersprungen`);
      let have = store.count(t.category, t.sub);
      console.log(`\n▶ ${label}: ${have}/${t.count}`);
      if (!usable.length) { console.log('   keine nutzbare Quelle'); continue; }
      // Cursor pro Quelle+Suchbegriff → Round-Robin, fortsetzbar
      const lanes = [];
      for (const s of usable) for (const q of t.queries) {
        const k = `${label}|${s.name}|${q}`;
        store.state.cursors[k] ??= { page: 1, done: false };
        lanes.push({ s, q, cur: store.state.cursors[k] });
      }
      let li = 0;
      while (have < t.count && !stop) {
        const open = lanes.filter((l) => !l.cur.done && !l.skip);
        if (!open.length) { console.log(`   ⚠️  Keine weiteren Treffer – ${have}/${t.count}. Tipp: mehr Suchbegriffe in config.json eintragen.`); break; }
        const lane = open[li++ % open.length];
        let res;
        try {
          res = await lane.s.search({ kind: t.kind, query: lane.q, page: lane.cur.page, minDuration: t.minDuration, maxDuration: t.maxDuration, orientation: t.orientation, quality: t.quality, imageType: t.imageType });
        } catch (e) {
          // Nur für diesen Lauf aussetzen (z. B. Tageslimit) – beim nächsten Start erneut versuchen
          console.log(`   ✗ Suche ${lane.s.name} „${lane.q}“: ${e.message.slice(0, 160)} – später erneut`);
          lane.skip = true;
          continue;
        }
        lane.cur.page++;
        if (!res.hasMore) lane.cur.done = true;
        const fresh = res.items.filter((c) => !store.state.seen[c.key]);
        const need = t.count - have;
        const batch = fresh.slice(0, Math.max(0, need + 2));
        let n = 0;
        let inflight = 0;
        await pool(batch, cfg.concurrency ?? 3, async (c) => {
          // Plätze reservieren, damit parallele Downloads das Ziel nicht überschreiten
          if (stop || store.count(t.category, t.sub) + inflight >= t.count) return;
          inflight++;
          const r = await processCandidate(store, cfg, t, c).finally(() => inflight--);
          if (r === 'ok') { n++; process.stdout.write(`   ✓ ${String(store.count(t.category, t.sub)).padStart(4)}/${t.count} ${c.title.slice(0, 50)} [${c.source}]\n`); }
        });
        have = store.count(t.category, t.sub);
        store.save(true);
        if (!n && !fresh.length && !res.items.length) lane.cur.done = true;
      }
    }
  } finally {
    store.save(true);
    rmSync(store.tmp, { recursive: true, force: true });
    process.off('SIGINT', onSig);
  }
  return store;
}

export function relMedia(store, abs) { return relative(store.mediaDir, abs).split('\\').join('/'); }
export { existsSync };
