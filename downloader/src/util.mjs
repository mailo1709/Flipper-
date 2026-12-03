import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function loadEnv() {
  const p = resolve(ROOT, '.env');
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export function loadConfig(file = 'config.json') {
  return JSON.parse(readFileSync(resolve(ROOT, file), 'utf8'));
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function writeJsonAtomic(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(data, null, 1));
  renameSync(tmp, path);
}

export function readJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}

/** Einfacher Rate-Limiter: mindestens `minIntervalMs` zwischen zwei Aufrufen */
export class Limiter {
  constructor(minIntervalMs) { this.min = minIntervalMs; this.next = 0; this.chain = Promise.resolve(); }
  wait() {
    this.chain = this.chain.then(async () => {
      const now = Date.now();
      if (now < this.next) await sleep(this.next - now);
      this.next = Date.now() + this.min;
    });
    return this.chain;
  }
  pause(ms) { this.next = Math.max(this.next, Date.now() + ms); }
}

/** fetch mit Wiederholung, 429-/Retry-After-Behandlung */
export async function fetchRetry(url, opts = {}, { limiter, tries = 5, label = '' } = {}) {
  let delay = 2000;
  for (let i = 0; i < tries; i++) {
    if (limiter) await limiter.wait();
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), opts.timeout ?? 120000);
      const res = await fetch(url, { ...opts, signal: ctl.signal, headers: { 'User-Agent': 'easyCut-Asset-Downloader/1.0', ...(opts.headers || {}) } });
      clearTimeout(to);
      if (res.status === 429 || res.status === 503) {
        const ra = Number(res.headers.get('retry-after')) || delay / 1000;
        const wait = Math.min(15 * 60, Math.max(ra, delay / 1000)) * 1000;
        console.log(`   ⏳ ${label} Rate-Limit (HTTP ${res.status}) – warte ${Math.round(wait / 1000)} s`);
        limiter?.pause(wait);
        await sleep(wait);
        delay *= 2;
        continue;
      }
      if (res.status >= 500) throw new Error('HTTP ' + res.status);
      return res;
    } catch (e) {
      if (i === tries - 1) throw e;
      console.log(`   ↻ ${label} ${e.message} – neuer Versuch in ${delay / 1000} s`);
      await sleep(delay);
      delay *= 2;
    }
  }
  throw new Error('unreachable');
}

export function slug(s, max = 60) {
  return String(s || 'datei')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, max) || 'datei';
}

export function fmtBytes(n) {
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i >= 2 ? 1 : 0)} ${u[i]}`;
}

/** Parallele Abarbeitung mit begrenzter Anzahl */
export async function pool(items, n, fn) {
  let idx = 0;
  const workers = Array.from({ length: Math.max(1, n) }, async () => {
    while (idx < items.length) { const i = idx++; await fn(items[i], i); }
  });
  await Promise.all(workers);
}
