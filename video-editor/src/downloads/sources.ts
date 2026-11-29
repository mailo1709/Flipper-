// Offizielle APIs: Pixabay (Bilder/Videos, Pixabay Content License), Freesound (nur CC0), Openverse (nur CC0).
// Nur diese Module machen Netzwerkanfragen – und nur, wenn das Download-Center läuft.
import { Limiter } from './limiter';
import type { Candidate } from './queue';

export interface ApiKeys { pixabay?: string; freesound?: string }
export type SourceId = 'pixabay' | 'freesound' | 'openverse';
export type Kind = 'video' | 'image' | 'music' | 'sfx' | 'sticker';

export const limiters: Record<SourceId, Limiter> = {
  pixabay: new Limiter(700),            // 100 Anfragen / 60 s
  freesound: new Limiter(1100, 1900),   // 60 / min, 2000 / Tag
  openverse: new Limiter(1600),         // anonym: zurückhaltend
};

export class HttpError extends Error {
  constructor(public status: number, msg: string, public permanent = status >= 400 && status < 500 && status !== 429) { super(msg); }
}

async function getJson(src: SourceId, url: string, signal: AbortSignal) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await limiters[src].wait();
    const res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (res.status === 429) {
      const ra = Number(res.headers.get('retry-after')) || 30 * (attempt + 1);
      limiters[src].backoff(ra * 1000);
      continue;
    }
    if (!res.ok) throw new HttpError(res.status, `${src}: HTTP ${res.status}`);
    return res.json();
  }
  throw new HttpError(429, `${src}: Rate-Limit`);
}

const PIXABAY_LICENSE = { license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/' };
const CC0 = { license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };

function cap(s: string) { s = String(s || '').trim(); return s ? s[0].toUpperCase() + s.slice(1) : s; }

export interface SearchArgs { kind: Kind; query: string; page: number; keys: ApiKeys; videoQuality?: 'large' | 'medium'; signal: AbortSignal; minDuration?: number; maxDuration?: number }
export interface SearchResult { items: Candidate[]; hasMore: boolean }

export async function searchPixabay(a: SearchArgs): Promise<SearchResult> {
  if (!a.keys.pixabay) throw new HttpError(401, 'Pixabay: kein API-Key (Einstellungen)');
  const video = a.kind === 'video';
  const u = new URL(video ? 'https://pixabay.com/api/videos/' : 'https://pixabay.com/api/');
  u.searchParams.set('key', a.keys.pixabay);
  u.searchParams.set('q', a.query.slice(0, 100));
  u.searchParams.set('page', String(a.page));
  u.searchParams.set('per_page', video ? '100' : '200');
  u.searchParams.set('safesearch', 'true');
  if (!video) {
    u.searchParams.set('image_type', a.kind === 'sticker' ? 'vector' : 'photo');
    if (a.kind === 'image') u.searchParams.set('orientation', 'vertical');
  }
  let j: any;
  try { j = await getJson('pixabay', u.toString(), a.signal); } catch (e: any) { if (e.status === 400) return { items: [], hasMore: false }; throw e; }
  const hits: any[] = j.hits || [];
  const items: Candidate[] = [];
  for (const h of hits) {
    const tags = String(h.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
    const base = { source: 'Pixabay', sourceUrl: h.pageURL, author: h.user, title: cap(tags.slice(0, 3).join(', ') || a.query), tags, ...PIXABAY_LICENSE };
    if (video) {
      const v = (a.videoQuality === 'medium' ? h.videos?.medium : h.videos?.large?.url ? h.videos.large : h.videos?.medium) || h.videos?.small;
      if (!v?.url) continue;
      items.push({ key: `pixabay:v:${h.id}`, url: v.url, expectedBytes: v.size, meta: { ...base, kind: 'video', ext: '.mp4', duration: h.duration, width: v.width, height: v.height, thumbUrl: v.thumbnail || h.videos?.tiny?.thumbnail } });
    } else {
      const url = h.largeImageURL || h.webformatURL;
      if (!url) continue;
      items.push({ key: `pixabay:i:${h.id}`, url, expectedBytes: Math.min(h.imageSize || 400_000, 900_000), meta: { ...base, kind: 'image', ext: a.kind === 'sticker' ? '.png' : '.jpg', width: h.imageWidth, height: h.imageHeight, thumbUrl: h.previewURL } });
    }
  }
  const total = Math.min(j.totalHits || 0, 500); // Pixabay liefert max. 500 Treffer pro Suche
  return { items, hasMore: hits.length > 0 && a.page * (video ? 100 : 200) < total };
}

export async function searchFreesound(a: SearchArgs): Promise<SearchResult> {
  if (!a.keys.freesound) throw new HttpError(401, 'Freesound: kein API-Key (Einstellungen)');
  const u = new URL('https://freesound.org/apiv2/search/text/');
  u.searchParams.set('query', a.query);
  const dur = `duration:[${a.minDuration ?? 0} TO ${a.maxDuration ?? (a.kind === 'music' ? 600 : 30)}]`;
  u.searchParams.set('filter', `license:"Creative Commons 0" ${dur}`);
  u.searchParams.set('fields', 'id,name,tags,duration,license,username,previews,url,filesize');
  u.searchParams.set('page_size', '150');
  u.searchParams.set('page', String(a.page));
  u.searchParams.set('sort', 'rating_desc');
  u.searchParams.set('token', a.keys.freesound);
  let j: any;
  try { j = await getJson('freesound', u.toString(), a.signal); } catch (e: any) { if (e.status === 404) return { items: [], hasMore: false }; throw e; }
  const items: Candidate[] = (j.results || [])
    .filter((r: any) => /publicdomain\/zero|Creative Commons 0/i.test(r.license || ''))
    .filter((r: any) => r.previews?.['preview-hq-mp3'])
    .map((r: any) => ({
      key: `freesound:${r.id}`, url: r.previews['preview-hq-mp3'], expectedBytes: Math.round((r.duration || 2) * 16_000),
      meta: { kind: 'audio', ext: '.mp3', source: 'Freesound', sourceUrl: r.url, author: r.username, title: cap(String(r.name).replace(/\.(wav|mp3|aiff?|flac|ogg)$/i, '').replace(/_+/g, ' ')), tags: (r.tags || []).slice(0, 20), duration: r.duration, ...CC0 },
    }));
  return { items, hasMore: !!j.next };
}

export async function searchOpenverse(a: SearchArgs): Promise<SearchResult> {
  const audio = a.kind === 'music' || a.kind === 'sfx';
  const u = new URL(`https://api.openverse.org/v1/${audio ? 'audio' : 'images'}/`);
  u.searchParams.set('q', a.query);
  u.searchParams.set('license', 'cc0');
  u.searchParams.set('page', String(a.page));
  u.searchParams.set('page_size', '20');
  if (audio) u.searchParams.set('category', a.kind === 'music' ? 'music' : 'sound_effect');
  else { u.searchParams.set('aspect_ratio', 'tall'); u.searchParams.set('size', 'large'); }
  let j: any;
  try { j = await getJson('openverse', u.toString(), a.signal); } catch (e: any) { if ([400, 401, 404].includes(e.status)) return { items: [], hasMore: false }; throw e; }
  const items: Candidate[] = (j.results || [])
    .filter((r: any) => String(r.license).toLowerCase() === 'cc0' && r.url)
    .filter((r: any) => !audio || !r.duration || ((a.minDuration == null || r.duration / 1000 >= a.minDuration) && (a.maxDuration == null || r.duration / 1000 <= a.maxDuration)))
    .map((r: any) => {
      const ext = '.' + String(r.filetype || r.url.match(/\.([a-z0-9]{2,4})(\?|$)/i)?.[1] || (audio ? 'mp3' : 'jpg')).toLowerCase();
      return {
        key: `openverse:${r.id}`, url: r.url, expectedBytes: r.filesize || (audio ? 3_000_000 : 500_000),
        meta: { kind: audio ? 'audio' : 'image', ext, source: `Openverse/${r.source || r.provider}`, sourceUrl: r.foreign_landing_url, author: r.creator, title: cap(r.title || a.query), tags: (r.tags || []).map((t: any) => t.name).filter(Boolean).slice(0, 15), duration: r.duration ? r.duration / 1000 : undefined, width: r.width, height: r.height, thumbUrl: r.thumbnail, ...CC0, licenseUrl: r.license_url || CC0.licenseUrl },
      };
    });
  return { items, hasMore: a.page < (j.page_count || 0) };
}

export const SEARCH: Record<SourceId, (a: SearchArgs) => Promise<SearchResult>> = {
  pixabay: searchPixabay, freesound: searchFreesound, openverse: searchOpenverse,
};
