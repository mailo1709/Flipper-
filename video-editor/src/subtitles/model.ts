// Whisper-Modell (tiny, 8-bit, ≈ 45 MB): wird einmalig im Download-Center geladen und im
// Browser-Cache abgelegt, unter genau den URLs, unter denen transformers.js danach sucht.
export const MODEL_ID = 'Xenova/whisper-tiny';
export const MODEL_HOST = 'https://huggingface.co';
export const CACHE_NAME = 'transformers-cache';
export const MODEL_FILES = [
  'config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx',
];
export const fileUrl = (f: string) => `${MODEL_HOST}/${MODEL_ID}/resolve/main/${f}`;

export async function modelStatus(): Promise<{ ready: boolean; missing: string[]; bytes: number }> {
  if (!('caches' in self)) return { ready: false, missing: MODEL_FILES, bytes: 0 };
  const c = await caches.open(CACHE_NAME);
  const missing: string[] = [];
  let bytes = 0;
  for (const f of MODEL_FILES) {
    const r = await c.match(fileUrl(f));
    if (!r) missing.push(f);
    else bytes += Number(r.headers.get('content-length')) || 0;
  }
  return { ready: !missing.length, missing, bytes };
}

/** Modell aus dem Internet laden (nur im Download-Center, mit Fortschritt) */
export async function downloadModel(onProgress: (done: number, total: number, file: string) => void, signal?: AbortSignal) {
  const c = await caches.open(CACHE_NAME);
  const TOTAL = 45_000_000;
  let done = 0;
  for (const f of MODEL_FILES) {
    const url = fileUrl(f);
    if (await c.match(url)) continue;
    const res = await fetch(url, { signal, credentials: 'omit' });
    if (!res.ok || !res.body) throw new Error(`${f}: HTTP ${res.status}`);
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    for (;;) {
      const { value, done: d } = await reader.read();
      if (d) break;
      parts.push(value);
      done += value.length;
      onProgress(done, TOTAL, f);
    }
    const blob = new Blob(parts as BlobPart[]);
    await c.put(url, new Response(blob, { headers: { 'content-type': f.endsWith('.json') ? 'application/json' : 'application/octet-stream', 'content-length': String(blob.size) } }));
  }
}

/** Modell offline aus einer ZIP-Datei übernehmen (vom PC-Downloader erzeugt) */
export async function importModelZip(file: File): Promise<number> {
  const { unzipSync } = await import('fflate');
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const c = await caches.open(CACHE_NAME);
  let n = 0;
  for (const f of MODEL_FILES) {
    const key = Object.keys(files).find((k) => k.endsWith(f));
    if (!key) continue;
    const data = files[key];
    await c.put(fileUrl(f), new Response(new Blob([data as BlobPart]), { headers: { 'content-length': String(data.length) } }));
    n++;
  }
  return n;
}

export async function deleteModel() { await caches.delete(CACHE_NAME); }
