/// <reference lib="webworker" />
// Offline-Vorlesestimme: Text → Laute (espeak-ng/piper-phonemize, WASM) → Sprache (Piper-VITS, ONNX).
// Macht KEINE Netzwerkanfrage: Stimme aus dem Cache, Programmdateien sind Teil der App.
import * as ort from 'onnxruntime-web';
import ortWasm from '../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url';
import ortMjs from '../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url';
import phonWasm from '../../node_modules/@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url';
import phonData from '../../node_modules/@diffusionstudio/piper-wasm/build/piper_phonemize.data?url';
import { createPiperPhonemize } from './vendor/piper-phonemize.js';
import { TTS_CACHE } from './voices';

ort.env.wasm.wasmPaths = { wasm: new URL(ortWasm, self.location.href).href, mjs: new URL(ortMjs, self.location.href).href } as any;
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;

let session: { url: string; s: ort.InferenceSession; cfg: any } | null = null;

async function fromCache(url: string): Promise<Response> {
  const c = await caches.open(TTS_CACHE);
  const r = await c.match(url);
  if (!r) throw new Error('Stimme fehlt – bitte im Download-Center laden');
  return r;
}

/** Text → Phonem-IDs (eine Emscripten-Instanz je Satz, wie vorgesehen) */
async function phonemize(text: string, voice: string): Promise<number[]> {
  return new Promise<number[]>((resolve, reject) => {
    createPiperPhonemize({
      print: (l: string) => { try { resolve(JSON.parse(l).phoneme_ids); } catch (e) { reject(e); } },
      printErr: (l: string) => { if (/error/i.test(l)) reject(new Error(l)); },
      locateFile: (f: string) => (f.endsWith('.wasm') ? new URL(phonWasm, self.location.href).href : f.endsWith('.data') ? new URL(phonData, self.location.href).href : f),
    }).then((m: any) => m.callMain(['-l', voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data'])).catch(reject);
  });
}

self.onmessage = async (e: MessageEvent) => {
  const { type, url, sentences, speed, phonemesOnly } = e.data as { type: string; url: string; sentences: string[]; speed?: number; phonemesOnly?: boolean };
  const post = (m: any, t?: Transferable[]) => (self as any).postMessage(m, t ?? []);
  if (type !== 'speak') return;
  try {
    if (phonemesOnly) {
      // Selbsttest ohne Stimme: nur Lautschrift (für Tests/Diagnose)
      const ids = await phonemize(sentences[0], 'de');
      post({ type: 'phonemes', ids });
      return;
    }
    if (!session || session.url !== url) {
      post({ type: 'status', text: 'Stimme wird geladen …', p: 0 });
      const cfg = await (await fromCache(url + '.json')).json();
      const s = await ort.InferenceSession.create(new Uint8Array(await (await fromCache(url)).arrayBuffer()), { executionProviders: ['wasm'] });
      session = { url, s, cfg };
    }
    const { s, cfg } = session;
    const sr: number = cfg.audio.sample_rate;
    const inf = cfg.inference ?? {};
    const parts: Float32Array[] = [];
    for (let i = 0; i < sentences.length; i++) {
      post({ type: 'status', text: `Satz ${i + 1}/${sentences.length} wird gesprochen …`, p: i / sentences.length });
      const ids = await phonemize(sentences[i], cfg.espeak?.voice ?? 'de');
      const feeds: Record<string, ort.Tensor> = {
        input: new ort.Tensor('int64', BigInt64Array.from(ids.map((x) => BigInt(x))), [1, ids.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale ?? 0.667, (inf.length_scale ?? 1) / (speed ?? 1), inf.noise_w ?? 0.8]), [3]),
      };
      if (cfg.num_speakers > 1 || Object.keys(cfg.speaker_id_map ?? {}).length) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
      const out = await s.run(feeds);
      parts.push(new Float32Array((out.output ?? Object.values(out)[0]).data as Float32Array));
    }
    post({ type: 'done', sr, parts }, parts.map((p) => p.buffer));
  } catch (err: any) {
    post({ type: 'error', message: String(err?.message || err) });
  }
};
