// Kodieren der erzeugten Inhalte: Ton als AAC (.m4a, klein) mit WAV als Ersatz, bewegte Loops als H.264-Video
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { encodeWav, SR, type Stereo } from './synth';
import { pickVideoConfig } from '../../export/exporter';
import { LOOP_FPS, LOOP_H, LOOP_SEC, LOOP_W } from './loops';

let aacOk: boolean | null = null;
async function canAac() {
  if (aacOk !== null) return aacOk;
  try { aacOk = typeof (window as any).AudioEncoder !== 'undefined' && !!(await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 160000 })).supported; }
  catch { aacOk = false; }
  return aacOk;
}

/** Ton speichern: AAC in .m4a (ca. 10× kleiner), sonst WAV */
export async function encodeAudio(s: Stereo): Promise<{ blob: Blob; ext: string }> {
  if (await canAac()) {
    try {
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({ target, audio: { codec: 'aac', numberOfChannels: 2, sampleRate: SR }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
      let err: any = null;
      const enc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m as any), error: (e) => { err = e; } });
      enc.configure({ codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 160000 });
      const block = 4096;
      for (let i = 0; i < s.L.length; i += block) {
        const n = Math.min(block, s.L.length - i);
        const data = new Float32Array(n * 2);
        data.set(s.L.subarray(i, i + n), 0); data.set(s.R.subarray(i, i + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / SR) * 1e6), data });
        enc.encode(ad); ad.close();
      }
      await enc.flush(); enc.close();
      if (err) throw err;
      muxer.finalize();
      return { blob: new Blob([target.buffer], { type: 'audio/mp4' }), ext: '.m4a' };
    } catch (e) { console.warn('AAC nicht möglich, nehme WAV', e); aacOk = false; }
  }
  return { blob: encodeWav(s), ext: '.wav' };
}

/** Bewegten Loop als MP4 kodieren; liefert auch ein Vorschaubild */
export async function encodeLoop(paint: (g: CanvasRenderingContext2D, t: number) => void, signal?: AbortSignal): Promise<{ blob: Blob; thumb: Blob }> {
  const cfg = await pickVideoConfig(LOOP_W, LOOP_H, LOOP_FPS, 4_000_000, 'h264');
  if (!cfg) throw new Error('Dieses Gerät kann keine Videos erzeugen (WebCodecs fehlt)');
  const cv = document.createElement('canvas'); cv.width = LOOP_W; cv.height = LOOP_H;
  const g = cv.getContext('2d')!;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width: LOOP_W, height: LOOP_H, frameRate: LOOP_FPS }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let err: any = null;
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { err = e; } });
  enc.configure(cfg);
  const n = LOOP_FPS * LOOP_SEC;
  let thumb: Blob | null = null;
  for (let i = 0; i < n; i++) {
    if (signal?.aborted) { enc.close(); throw new DOMException('abgebrochen', 'AbortError'); }
    paint(g, i / LOOP_FPS);
    const vf = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / LOOP_FPS), duration: Math.round(1e6 / LOOP_FPS) });
    enc.encode(vf, { keyFrame: i % LOOP_FPS === 0 });
    vf.close();
    if (i === Math.floor(n / 4)) {
      const t = document.createElement('canvas'); t.width = 180; t.height = 320;
      t.getContext('2d')!.drawImage(cv, 0, 0, 180, 320);
      thumb = await new Promise<Blob | null>((res) => t.toBlob(res, 'image/jpeg', 0.75));
    }
    if (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
  }
  await enc.flush(); enc.close();
  if (err) throw err;
  muxer.finalize();
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), thumb: thumb! };
}
