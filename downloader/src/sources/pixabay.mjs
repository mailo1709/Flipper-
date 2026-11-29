// Pixabay API (offiziell): Bilder und Videos. Lizenz: Pixabay Content License.
// Hinweis: Die öffentliche Pixabay-API bietet KEINE Musik/Soundeffekte an – nur Bilder & Videos.
import { Limiter, fetchRetry } from '../util.mjs';

const BASE = () => process.env.PIXABAY_API_BASE || 'https://pixabay.com/api/';
const limiter = new Limiter(700); // Limit: 100 Anfragen / 60 s
const LICENSE = { license: 'Pixabay Content License', licenseUrl: 'https://pixabay.com/service/license-summary/' };

export const name = 'pixabay';
export const available = () => !!process.env.PIXABAY_API_KEY;
export const supports = (kind) => kind === 'image' || kind === 'overlay' || kind === 'video';

export async function search({ kind, query, page, orientation, quality, imageType }) {
  const isVideo = kind === 'overlay' || kind === 'video';
  const u = new URL(isVideo ? BASE() + 'videos/' : BASE());
  u.searchParams.set('key', process.env.PIXABAY_API_KEY);
  u.searchParams.set('q', query.slice(0, 100));
  u.searchParams.set('page', String(page));
  u.searchParams.set('per_page', isVideo ? '50' : '200');
  u.searchParams.set('safesearch', 'true');
  if (!isVideo) {
    u.searchParams.set('image_type', imageType || 'photo');
    if (orientation && orientation !== 'all') u.searchParams.set('orientation', orientation);
  }
  const res = await fetchRetry(u, {}, { limiter, label: 'Pixabay' });
  if (res.status === 400) return { items: [], hasMore: false }; // Seite jenseits der Trefferzahl
  if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  const hits = j.hits || [];
  const items = hits.map((h) => {
    const base = {
      source: 'Pixabay', sourceId: String(h.id), key: `pixabay:${isVideo ? 'v' : 'i'}:${h.id}`,
      title: titleFromTags(h.tags, query), tags: String(h.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
      author: h.user, sourceUrl: h.pageURL, ...LICENSE,
    };
    if (isVideo) {
      const v = quality === 'large' && h.videos?.large?.url ? h.videos.large : h.videos?.medium?.url ? h.videos.medium : h.videos?.small?.url ? h.videos.small : h.videos?.large;
      return { ...base, type: 'video', downloadUrl: v?.url, ext: '.mp4', duration: h.duration, width: v?.width, height: v?.height };
    }
    return { ...base, type: 'image', downloadUrl: h.largeImageURL || h.webformatURL, ext: imageType === 'vector' ? '.png' : '.jpg', width: h.imageWidth, height: h.imageHeight };
  }).filter((x) => x.downloadUrl);
  const total = Math.min(j.totalHits || 0, 500);
  return { items, hasMore: page * (isVideo ? 50 : 200) < total && hits.length > 0 };
}

function titleFromTags(tags, q) {
  const t = String(tags || q).split(',').slice(0, 3).map((s) => s.trim()).filter(Boolean).join(', ');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : q;
}
