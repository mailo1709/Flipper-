// Freesound API v2 (offiziell). Nur Lizenz "Creative Commons 0".
// Es werden die HQ-MP3-Vorschauen geladen (≈128 kbit/s) – dafür reicht der API-Key (kein OAuth nötig).
import { Limiter, fetchRetry } from '../util.mjs';

const BASE = () => process.env.FREESOUND_API_BASE || 'https://freesound.org/apiv2/';
const limiter = new Limiter(1100); // Limit: 60 Anfragen / Minute, 2000 / Tag

export const name = 'freesound';
export const available = () => !!process.env.FREESOUND_API_KEY;
export const supports = (kind) => kind === 'music' || kind === 'sfx';

export async function search({ kind, query, page, minDuration, maxDuration }) {
  const u = new URL(BASE() + 'search/text/');
  u.searchParams.set('query', query);
  const dur = `duration:[${minDuration ?? 0} TO ${maxDuration ?? (kind === 'music' ? 600 : 30)}]`;
  u.searchParams.set('filter', `license:"Creative Commons 0" ${dur}`);
  u.searchParams.set('fields', 'id,name,tags,duration,license,username,previews,url');
  u.searchParams.set('page_size', '100');
  u.searchParams.set('page', String(page));
  u.searchParams.set('sort', 'rating_desc');
  u.searchParams.set('token', process.env.FREESOUND_API_KEY);
  const res = await fetchRetry(u, {}, { limiter, label: 'Freesound' });
  if (res.status === 404) return { items: [], hasMore: false };
  if (!res.ok) throw new Error(`Freesound HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  const items = (j.results || [])
    .filter((r) => /publicdomain\/zero|Creative Commons 0/i.test(r.license || '')) // doppelte Absicherung
    .map((r) => ({
      source: 'Freesound', sourceId: String(r.id), key: `freesound:${r.id}`,
      type: 'audio', title: clean(r.name), tags: r.tags || [], author: r.username, duration: r.duration,
      sourceUrl: r.url, license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      downloadUrl: r.previews?.['preview-hq-mp3'] || r.previews?.['preview-lq-mp3'], ext: '.mp3',
    }))
    .filter((x) => x.downloadUrl);
  return { items, hasMore: !!j.next };
}

const clean = (s) => String(s || '').replace(/\.(wav|mp3|aiff?|flac|ogg)$/i, '').replace(/[_]+/g, ' ').trim();
