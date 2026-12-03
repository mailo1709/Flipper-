// Vorlesen lassen: Skript → Voiceover-Datei (offline) mit genauen Satz-Zeiten
import type { Voice } from './voices';
import { voiceUrls } from './voices';
import type { Segment } from '../ai/script';

let worker: Worker | null = null;
const getWorker = () => (worker ??= new Worker(new URL('./piper.worker.ts', import.meta.url), { type: 'module' }));

function call<T>(msg: any, onStatus?: (t: string, p: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const w = getWorker();
    const on = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'status') { onStatus?.(m.text, m.p ?? 0); return; }
      w.removeEventListener('message', on);
      if (m.type === 'error') reject(new Error(m.message)); else resolve(m as T);
    };
    w.addEventListener('message', on);
    w.postMessage(msg);
  });
}

/** Nur Lautschrift (Selbsttest: funktioniert der Sprach-Baustein ohne Stimme?) */
export async function phonemeTest(text: string): Promise<number[]> {
  const r = await call<{ ids: number[] }>({ type: 'speak', url: '', sentences: [text], phonemesOnly: true });
  return r.ids;
}

/** Ganze Sätze sprechen; Pausen dazwischen; liefert WAV + Zeiten je Satz */
export async function speak(v: Voice, sentences: string[], o: { speed?: number; pause?: number } = {}, onStatus?: (t: string, p: number) => void): Promise<{ wav: Blob; segs: Segment[]; duration: number }> {
  const [url] = voiceUrls(v);
  const r = await call<{ sr: number; parts: Float32Array[] }>({ type: 'speak', url, sentences, speed: o.speed ?? 1 }, onStatus);
  const pause = Math.round((o.pause ?? 0.35) * r.sr);
  const lead = Math.round(0.15 * r.sr);
  const total = lead + r.parts.reduce((n, p) => n + p.length + pause, 0);
  const x = new Float32Array(total);
  const segs: Segment[] = [];
  let pos = lead;
  r.parts.forEach((p, i) => {
    x.set(p, pos);
    segs.push({ text: sentences[i], start: +(pos / r.sr).toFixed(3), end: +((pos + p.length) / r.sr).toFixed(3) });
    pos += p.length + pause;
  });
  return { wav: new Blob([wavBytes(x, r.sr)], { type: 'audio/wav' }), segs, duration: total / r.sr };
}

export function wavBytes(x: Float32Array, sr: number): ArrayBuffer {
  const n = x.length, v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(x[i]));
  const g = peak > 0 ? Math.min(4, 0.89 / peak) : 1; // auf ca. −1 dB normalisieren
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * g)) * 32767, true);
  return v.buffer;
}
