/// <reference lib="webworker" />
// Spracherkennung offline mit transformers.js (ONNX Runtime, WASM). Läuft im Worker,
// damit die Oberfläche flüssig bleibt. Lädt NICHTS aus dem Netz: Modell liegt im Cache,
// die ONNX-Runtime-Dateien sind Teil der App.
import { pipeline, env } from '@huggingface/transformers';
import ortWasm from '../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url';
import ortMjs from '../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url';
import { MODEL_ID } from './model';

// transformers.js sucht zuerst im Browser-Cache (dort liegt das Modell aus dem Download-Center).
// „Remote“ muss formal erlaubt sein – jede Anfrage an fremde Hosts wird hier aber blockiert,
// damit die Spracherkennung garantiert keine Netzwerkanfrage macht.
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true;
const origFetch = self.fetch.bind(self);
self.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith(self.location.origin) && !url.startsWith('blob:') && !url.startsWith('data:')) {
    return Promise.reject(new Error('Modelldatei fehlt – bitte im Download-Center laden'));
  }
  return origFetch(input, init);
}) as typeof fetch;
const onnx = (env.backends as any).onnx;
onnx.wasm.wasmPaths = { wasm: new URL(ortWasm, self.location.href).href, mjs: new URL(ortMjs, self.location.href).href };
onnx.wasm.numThreads = 1; // ohne SharedArrayBuffer (GitHub Pages)
onnx.wasm.proxy = false;

let asr: any = null;

self.onmessage = async (e: MessageEvent) => {
  const { audio, language } = e.data as { audio: Float32Array; language?: string };
  const post = (m: any) => (self as any).postMessage(m);
  try {
    if (!asr) {
      post({ type: 'status', text: 'Modell wird geladen …' });
      asr = await pipeline('automatic-speech-recognition', MODEL_ID, { dtype: 'q8', device: 'wasm' } as any);
    }
    post({ type: 'status', text: 'Sprache wird erkannt …' });
    const opts: any = { chunk_length_s: 30, stride_length_s: 5, task: 'transcribe' };
    if (language && language !== 'auto') opts.language = language;
    let out: any, level = 'word';
    try {
      out = await asr(audio, { ...opts, return_timestamps: 'word' });
    } catch {
      // Modell ohne Wort-Zeitstempel → Satz-Zeitstempel, Wörter werden verteilt
      level = 'segment';
      out = await asr(audio, { ...opts, return_timestamps: true });
    }
    post({ type: 'done', text: out.text, chunks: out.chunks ?? [], level });
  } catch (err: any) {
    post({ type: 'error', error: String(err?.message || err) });
  }
};
