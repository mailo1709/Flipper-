// Proxys: kleine Arbeitskopien (540p) großer Videos für flüssige Vorschau. Export nutzt immer das Original.
import { create } from 'zustand';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import type { Asset } from '../types';
import { db } from '../db/db';
import { fileUrl, writeFile, deleteFile } from '../storage/files';
import { getAsset, putAsset } from '../engine/assets';
import { pickVideoConfig } from '../export/exporter';
import { proxyDims, needsProxy } from './proxyCore';
import { setProxyCheck } from '../engine/media';

export { proxyDims, needsProxy };

interface ProxyState { running: boolean; done: number; total: number; current: string; progress: number; set(p: Partial<Omit<ProxyState, 'set'>>): void }
export const useProxy = create<ProxyState>((set) => ({ running: false, done: 0, total: 0, current: '', progress: 0, set: (p) => set(p) }));
let cancelled = false;
export const cancelProxies = () => { cancelled = true; };

/** Einen Proxy erstellen: Video abspielen (stumm, ggf. schneller), Bilder abgreifen, als H.264 540p speichern */
export async function makeProxy(a: Asset, onProgress: (p: number) => void): Promise<string> {
  if (typeof (window as any).VideoEncoder === 'undefined') throw new Error('Dieses Gerät kann keine Videos kodieren (WebCodecs fehlt)');
  const url = await fileUrl(a.path);
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  v.src = url;
  await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('Video kann nicht gelesen werden')); });
  const { W, H } = proxyDims(v.videoWidth, v.videoHeight);
  const fps = 30;
  const cfg = await pickVideoConfig(W, H, fps, 1_500_000, 'h264');
  if (!cfg) throw new Error('H.264-Kodierung wird nicht unterstützt');
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: fps }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let err: any = null;
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { err = e; } });
  enc.configure(cfg);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  const dur = v.duration || a.duration || 0;
  let n = 0, lastTs = -1;
  const grab = (mediaTime: number) => {
    const ts = Math.round(mediaTime * 1e6);
    if (ts <= lastTs) return;
    lastTs = ts;
    ctx.drawImage(v, 0, 0, W, H);
    const vf = new VideoFrame(cv, { timestamp: ts, duration: Math.round(1e6 / fps) });
    enc.encode(vf, { keyFrame: n % fps === 0 });
    vf.close();
    n++;
    onProgress(dur ? Math.min(0.99, mediaTime / dur) : 0);
  };
  const rvfc = (v as any).requestVideoFrameCallback?.bind(v);
  if (rvfc) {
    // Schnell: Abspielen und jedes angezeigte Bild nehmen (Zeitstempel = echte Medienzeit)
    v.playbackRate = 2;
    await new Promise<void>((res, rej) => {
      const step = (_now: number, meta: { mediaTime: number }) => {
        if (cancelled) { v.pause(); rej(new Error('abgebrochen')); return; }
        grab(meta.mediaTime);
        if (!v.ended) rvfc(step);
      };
      v.onended = () => res();
      v.onerror = () => rej(new Error('Lesefehler'));
      rvfc(step);
      v.play().catch(rej);
    });
  } else {
    // Ersatz: Bild für Bild suchen
    for (let t = 0; t < dur; t += 1 / fps) {
      if (cancelled) throw new Error('abgebrochen');
      await new Promise<void>((res) => { v.onseeked = () => res(); v.currentTime = t; setTimeout(res, 2000); });
      grab(t);
    }
  }
  await enc.flush();
  enc.close();
  if (err) throw err;
  muxer.finalize();
  v.removeAttribute('src'); v.load();
  const path = `media/proxy/${a.id}.mp4`;
  await writeFile(path, new Blob([target.buffer], { type: 'video/mp4' }));
  await db.assets.update(a.id, { proxyPath: path });
  putAsset({ ...a, proxyPath: path });
  onProgress(1);
  return path;
}

/** Proxys für mehrere Videos nacheinander (im Hintergrund, mit Fortschritt) */
export async function makeProxies(ids: string[]): Promise<number> {
  const st = useProxy.getState();
  if (st.running) return 0;
  cancelled = false;
  const list = ids.map((id) => getAsset(id)).filter((a): a is Asset => !!a && a.kind === 'video' && !a.proxyPath);
  st.set({ running: true, done: 0, total: list.length, progress: 0 });
  let ok = 0;
  try {
    for (const a of list) {
      useProxy.getState().set({ current: a.title, progress: 0 });
      try { await makeProxy(a, (p) => useProxy.getState().set({ progress: p })); ok++; } catch (e: any) { if (cancelled) break; console.warn('Proxy', a.title, e); }
      useProxy.getState().set({ done: useProxy.getState().done + 1 });
    }
  } finally { useProxy.getState().set({ running: false, current: '' }); }
  return ok;
}

export async function deleteProxies(ids: string[]) {
  for (const id of ids) {
    const a = getAsset(id);
    if (!a?.proxyPath) continue;
    await deleteFile(a.proxyPath).catch(() => {});
    await db.assets.update(id, { proxyPath: undefined });
    putAsset({ ...a, proxyPath: undefined });
  }
}

// Vorschau mit oder ohne Proxys (pro Gerät)
const KEY = 'seacut.useProxy';
export const proxyEnabled = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
setProxyCheck(proxyEnabled);
export const setProxyEnabled = (on: boolean) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* privat */ } };
