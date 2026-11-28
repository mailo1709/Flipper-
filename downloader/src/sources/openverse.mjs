// Openverse API (offiziell, WordPress). Nur license=cc0.
// Ohne Zugangsdaten anonym nutzbar (strengere Limits, max. 20 Treffer pro Seite).
import { Limiter, fetchRetry } from '../util.mjs';

const BASE = () => process.env.OPENVERSE_API_BASE || 'https://api.openverse.org/v1/';
let limiter = new Limiter(1500);
let token = null;
let tokenExp = 0;

export const name = 'openverse';
export const available = () => true;
export const supports = (kind) => kind === 'music' || kind === 'sfx' || kind === 'image';

async function auth() {
  if (!process.env.OPENVERSE_CLIENT_ID || !process.env.OPENVERSE_CLIENT_SECRET) return null;
  if (token && Date.now() < tokenExp) return token;
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.OPENVERSE_CLIENT_ID, client_secret: process.env.OPENVERSE_CLIENT_SECRET });
  const res = await fetchRetry(BASE() + 'auth_tokens/token/', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, { label: 'Openverse-Login' });
  if (!res.ok) { console.log('   ⚠️  Openverse-Login fehlgeschlagen – nutze anonymen Zugang'); return null; }
  const j = await res.json();
  token = j.access_token;
  tokenExp = Date.now() + (j.expires_in - 60) * 1000;
  limiter = new Limiter(600);
  return token;
}

export async function search({ kind, query, page, minDuration, maxDuration, orientation }) {
  const tk = await auth();
  const isAudio = kind === 'music' || kind === 'sfx';
  const u = new URL(BASE() + (isAudio ? 'audio/' : 'images/'));
  u.searchParams.set('q', query);
  u.searchParams.set('license', 'cc0');
  u.searchParams.set('page', String(page));
  u.searchParams.set('page_size', tk ? '100' : '20');
  if (isAudio) u.searchParams.set('category', kind === 'music' ? 'music' : 'sound_effect');
  else {
    if (orientation === 'vertical') u.searchParams.set('aspect_ratio', 'tall');
    u.searchParams.set('size', 'large');
  }
  const res = await fetchRetry(u, { headers: tk ? { Authorization: `Bearer ${tk}` } : {} }, { limiter, label: 'Openverse' });
  if (res.status === 400 || res.status === 401 || res.status === 404) return { items: [], hasMore: false };
  if (!res.ok) throw new Error(`Openverse HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  const items = (j.results || [])
    .filter((r) => String(r.license).toLowerCase() === 'cc0')
    .map((r) => {
      const ext = '.' + (r.filetype || (r.url.match(/\.([a-z0-9]{2,4})(\?|$)/i)?.[1] ?? (isAudio ? 'mp3' : 'jpg'))).toLowerCase();
      return {
        source: `Openverse/${r.source || r.provider}`, sourceId: String(r.id), key: `openverse:${r.id}`,
        type: isAudio ? 'audio' : 'image', title: r.title || query, tags: (r.tags || []).map((t) => t.name).filter(Boolean).slice(0, 15),
        author: r.creator, sourceUrl: r.foreign_landing_url, license: 'CC0 1.0', licenseUrl: r.license_url || 'https://creativecommons.org/publicdomain/zero/1.0/',
        downloadUrl: r.url, ext, duration: r.duration ? r.duration / 1000 : undefined, width: r.width, height: r.height,
      };
    })
    .filter((x) => x.downloadUrl)
    .filter((x) => !isAudio || !x.duration || ((minDuration == null || x.duration >= minDuration) && (maxDuration == null || x.duration <= maxDuration)));
  return { items, hasMore: page < (j.page_count || 0) };
}
