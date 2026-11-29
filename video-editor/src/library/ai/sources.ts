// Quellen für die Analysen: Ton als Mono-Samples, Video-/Bildframes als kleine RGBA-Bilder
import type { Asset } from '../../types';
import { decodeAsset } from '../audioTools';
import { fileUrl } from '../../storage/files';
import { getImage, imageReady } from '../../engine/media';

export async function monoSamples(a: Asset): Promise<{ x: Float32Array; sr: number }> {
  const buf = await decodeAsset(a);
  const n = buf.length, chs = buf.numberOfChannels;
  const x = new Float32Array(n);
  for (let c = 0; c < chs; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / chs; }
  return { x, sr: buf.sampleRate };
}

export interface Frame { t: number; px: Uint8ClampedArray; w: number; h: number }

/** Bilder in festen Abständen aus einem Video (Quellzeiten) – oder einmal aus einem Bild */
export async function sampleFrames(a: Asset, times: number[], width: number, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<Frame[]> {
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  if (a.kind === 'image') {
    const img = getImage(a.id) ?? (await imageReady(a.id));
    if (!img) throw new Error('Bild nicht lesbar');
    cv.width = width; cv.height = Math.max(2, Math.round((width * img.height) / img.width));
    g.drawImage(img as CanvasImageSource, 0, 0, cv.width, cv.height);
    const px = g.getImageData(0, 0, cv.width, cv.height).data;
    return times.map((t) => ({ t, px, w: cv.width, h: cv.height }));
  }
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  v.src = await fileUrl(a.path);
  await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('Video nicht lesbar')); });
  cv.width = width; cv.height = Math.max(2, Math.round((width * v.videoHeight) / v.videoWidth));
  const out: Frame[] = [];
  try {
    for (let i = 0; i < times.length; i++) {
      if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
      const t = Math.min(times[i], (v.duration || times[i]) - 0.02);
      await new Promise<void>((res) => {
        const done = () => { v.removeEventListener('seeked', done); res(); };
        v.addEventListener('seeked', done);
        v.currentTime = Math.max(0, t);
        setTimeout(done, 2500);
      });
      g.drawImage(v, 0, 0, cv.width, cv.height);
      out.push({ t: times[i], px: g.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height });
      onProgress?.((i + 1) / times.length);
    }
  } finally { v.removeAttribute('src'); v.load(); }
  return out;
}
