import { getAudioContext } from '../engine/audioContext';

export async function canvasToBlob(cv: HTMLCanvasElement, type = 'image/jpeg', q = 0.75): Promise<Blob> {
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), type, q));
}

export async function makeImageThumb(blob: Blob, max = 320) {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(bmp.width * s));
  cv.height = Math.max(1, Math.round(bmp.height * s));
  cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
  const out = { blob: await canvasToBlob(cv), width: bmp.width, height: bmp.height };
  bmp.close?.();
  return out;
}

export function loadVideoMeta(url: string): Promise<HTMLVideoElement> {
  return new Promise((res, rej) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('playsinline', '');
    v.onloadeddata = () => res(v);
    v.onerror = () => rej(new Error('Video kann nicht gelesen werden'));
    v.src = url;
    v.load();
  });
}

export async function makeVideoThumb(blob: Blob, max = 320) {
  const url = URL.createObjectURL(blob);
  try {
    const v = await loadVideoMeta(url);
    await new Promise<void>((res) => {
      v.onseeked = () => res();
      v.currentTime = Math.min(1, (v.duration || 2) / 2);
      setTimeout(res, 3000);
    });
    const s = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(v.videoWidth * s));
    cv.height = Math.max(1, Math.round(v.videoHeight * s));
    cv.getContext('2d')!.drawImage(v, 0, 0, cv.width, cv.height);
    return { blob: await canvasToBlob(cv), width: v.videoWidth, height: v.videoHeight, duration: v.duration };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function computePeaks(buf: AudioBuffer, bins = 400): number[] {
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  const per = Math.max(1, Math.floor(ch0.length / bins));
  const out: number[] = [];
  let max = 0.0001;
  for (let b = 0; b < bins; b++) {
    let m = 0;
    const s = b * per;
    const e = Math.min(ch0.length, s + per);
    for (let i = s; i < e; i += 16) {
      const v = Math.max(Math.abs(ch0[i]), Math.abs(ch1[i]));
      if (v > m) m = v;
    }
    out.push(m);
    if (m > max) max = m;
  }
  return out.map((v) => Math.round((v / max) * 100) / 100);
}

export async function probeAudio(blob: Blob) {
  const ab = await blob.arrayBuffer();
  const buf = await new Promise<AudioBuffer>((res, rej) => getAudioContext().decodeAudioData(ab, res, rej));
  return { duration: buf.duration, peaks: computePeaks(buf) };
}
