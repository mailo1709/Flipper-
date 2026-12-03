// Lädt Bilder und verwaltet Video-Elemente pro Clip
import { fileUrl, freshFileUrl, readFile } from '../storage/files';
import { getAsset } from './assets';
import type { Clip } from '../types';

export type ImgSource = ImageBitmap | HTMLCanvasElement;

const MAX_DIM = 2048;
const images = new Map<string, { img?: ImgSource; p: Promise<ImgSource | null> }>();
const listeners = new Set<() => void>();
export function onMediaReady(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); }
export const notify = () => listeners.forEach((f) => f());

export function getImage(assetId: string): ImgSource | undefined {
  let e = images.get(assetId);
  if (!e) {
    const a = getAsset(assetId);
    if (!a) return undefined;
    const entry: { img?: ImgSource; p: Promise<ImgSource | null> } = { p: Promise.resolve(null) };
    entry.p = readFile(a.path)
      .then((b) => createImageBitmap(b))
      .then((bmp) => {
        let out: ImgSource = bmp;
        if (Math.max(bmp.width, bmp.height) > MAX_DIM) {
          const s = MAX_DIM / Math.max(bmp.width, bmp.height);
          const cv = document.createElement('canvas');
          cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
          cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
          bmp.close();
          out = cv;
        }
        entry.img = out;
        notify();
        return out;
      })
      .catch((err) => { console.warn('Bild konnte nicht geladen werden', a.path, err); return null; });
    images.set(assetId, entry);
    e = entry;
  }
  return e.img;
}
export function imageReady(assetId: string): Promise<ImgSource | null> {
  getImage(assetId);
  return images.get(assetId)?.p ?? Promise.resolve(null);
}

// ───── Videos ─────
// iPadOS dekodiert Videobilder zuverlässiger, wenn die Elemente im DOM hängen (unsichtbar).
let host: HTMLDivElement | null = null;
function mediaHost() {
  if (!host) {
    host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
  }
  return host;
}
interface VidEntry { el: HTMLVideoElement; assetId: string; clipId: string; path: string; ready: Promise<void>; seekToken: number }
/** Schlüssel: Clip + Datei (Vorschau mit Proxy und Export mit Original haben eigene Elemente) */
const videos = new Map<string, VidEntry>();
let proxyOn: () => boolean = () => true;
/** Vorschau-Einstellung „Proxys verwenden“ (gesetzt von library/proxy) */
export const setProxyCheck = (fn: () => boolean) => { proxyOn = fn; };

/** Video-Element für einen Clip. original = Originaldatei (Export), sonst Proxy, falls vorhanden (Vorschau) */
export function getVideo(clip: Clip, original = false): VidEntry | undefined {
  const a = getAsset(clip.assetId);
  if (!a) return undefined;
  const path = !original && a.proxyPath && proxyOn() ? a.proxyPath : a.path;
  const key = `${clip.id}|${path}`;
  let e = videos.get(key);
  if (!e) for (const [k, x] of videos) if (x.clipId === clip.id && x.assetId !== a.id) { disposeKey(k); } // Clip zeigt jetzt anderes Medium
  if (!e) {
    const el = document.createElement('video');
    el.muted = true; // Ton läuft über Web Audio
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.style.cssText = 'width:2px;height:2px';
    el.dataset.asset = a.id;
    el.dataset.proxy = path === a.path ? '0' : '1';
    el.dataset.clip = clip.id;
    mediaHost().appendChild(el);
    const ready = fileUrl(path).then(
      (url) =>
        new Promise<void>((res) => {
          el.onloadeddata = () => { res(); notify(); };
          let tries = 0;
          el.onerror = () => {
            // Lesefehler: Datei-Link kann veraltet sein → bis zu 3× mit frischem Link an derselben Stelle neu laden
            if (tries++ < 3) {
              const t = el.currentTime;
              freshFileUrl(path).then((u) => {
                console.warn('[media] Video mit frischem Datei-Link neu geladen', path);
                el.addEventListener('loadedmetadata', () => { if (t) el.currentTime = t; }, { once: true });
                el.src = u;
                el.load();
              }, (e) => { console.error('[media] Video-Datei nicht lesbar', path, String(e)); res(); });
            } else res();
          };
          el.src = url;
          el.load();
        }),
    );
    e = { el, assetId: a.id, clipId: clip.id, path, ready, seekToken: 0 };
    videos.set(key, e);
  }
  return e;
}

function disposeKey(key: string) {
  const e = videos.get(key);
  if (!e) return;
  e.el.pause();
  e.el.removeAttribute('src');
  e.el.load();
  e.el.remove();
  videos.delete(key);
}
/** Alle Video-Elemente eines Clips freigeben */
export function disposeVideo(clipId: string) {
  for (const [k, e] of [...videos]) if (e.clipId === clipId) disposeKey(k);
}

/** Alle Video-Elemente entfernen, deren Clip nicht mehr existiert */
export function gcVideos(clipIds: Set<string>) {
  for (const [k, e] of [...videos]) if (!clipIds.has(e.clipId)) disposeKey(k);
}

export function pauseAllVideos(except?: Set<string>) {
  for (const e of videos.values()) if (!except?.has(e.clipId) && !e.el.paused) e.el.pause();
}

/** Exakt suchen und warten, bis das Bild da ist (Export / Standbild) */
export async function seekExact(e: VidEntry, time: number): Promise<void> {
  await e.ready;
  const el = e.el;
  // Wird gerade mit frischem Link neu geladen? Kurz auf Daten warten (höchstens 3 s)
  if (el.readyState < 1 && el.src) await new Promise<void>((res) => { const f = () => { el.removeEventListener('loadedmetadata', f); res(); }; el.addEventListener('loadedmetadata', f); setTimeout(f, 3000); });
  if (!el.paused) el.pause();
  if (Math.abs(el.currentTime - time) < 0.002 && el.readyState >= 2) return;
  await new Promise<void>((res) => {
    let done = false;
    const finish = () => { if (done) return; done = true; el.removeEventListener('seeked', onSeeked); res(); };
    const onSeeked = () => finish();
    el.addEventListener('seeked', onSeeked);
    el.currentTime = time;
    setTimeout(finish, 3000);
  });
}
