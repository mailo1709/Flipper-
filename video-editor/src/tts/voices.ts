// Offline-Vorlesestimmen (Piper, MIT/ freie Stimmen). Einmal im Download-Center laden,
// danach liegen sie im Browser-Cache und funktionieren ohne Internet.
export const VOICE_HOST = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0';
export const TTS_CACHE = 'tts-cache';

export interface Voice { id: string; label: string; path: string; mb: number; note: string }
export const VOICES: Voice[] = [
  { id: 'de_DE-thorsten-medium', label: 'Thorsten (männlich)', path: 'de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx', mb: 63, note: 'beste Qualität, empfohlen' },
  { id: 'de_DE-kerstin-low', label: 'Kerstin (weiblich)', path: 'de/de_DE/kerstin/low/de_DE-kerstin-low.onnx', mb: 63, note: 'klar, etwas einfacher' },
  { id: 'de_DE-ramona-low', label: 'Ramona (weiblich)', path: 'de/de_DE/ramona/low/de_DE-ramona-low.onnx', mb: 63, note: 'weiche Stimme' },
  { id: 'de_DE-eva_k-x_low', label: 'Eva (weiblich, klein)', path: 'de/de_DE/eva_k/x_low/de_DE-eva_k-x_low.onnx', mb: 21, note: 'spart Speicher, robotischer' },
];
export const voiceUrls = (v: Voice) => [`${VOICE_HOST}/${v.path}`, `${VOICE_HOST}/${v.path}.json`];

export async function voiceReady(v: Voice): Promise<boolean> {
  if (!('caches' in self)) return false;
  const c = await caches.open(TTS_CACHE);
  for (const u of voiceUrls(v)) if (!(await c.match(u))) return false;
  return true;
}
export async function readyVoices(): Promise<Voice[]> {
  const out: Voice[] = [];
  for (const v of VOICES) if (await voiceReady(v)) out.push(v);
  return out;
}

export async function downloadVoice(v: Voice, onProgress: (done: number, total: number) => void, signal?: AbortSignal) {
  const c = await caches.open(TTS_CACHE);
  const total = v.mb * 1_000_000;
  let done = 0;
  for (const url of voiceUrls(v)) {
    if (await c.match(url)) continue;
    const res = await fetch(url, { signal, credentials: 'omit' });
    if (!res.ok || !res.body) throw new Error(`${url.split('/').pop()}: HTTP ${res.status}`);
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    for (;;) {
      const { value, done: d } = await reader.read();
      if (d) break;
      parts.push(value); done += value.length; onProgress(done, total);
    }
    const blob = new Blob(parts as BlobPart[]);
    await c.put(url, new Response(blob, { headers: { 'content-length': String(blob.size) } }));
  }
}

/** Stimme(n) aus ZIP übernehmen (z. B. am PC geladen): enthält *.onnx + *.onnx.json */
export async function importVoiceZip(file: File): Promise<number> {
  const { unzipSync } = await import('fflate');
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const c = await caches.open(TTS_CACHE);
  let n = 0;
  for (const v of VOICES) {
    const name = v.path.split('/').pop()!;
    const onnx = Object.keys(files).find((k) => k.endsWith(name));
    const json = Object.keys(files).find((k) => k.endsWith(name + '.json'));
    if (!onnx || !json) continue;
    const [u1, u2] = voiceUrls(v);
    await c.put(u1, new Response(new Blob([files[onnx] as BlobPart]), { headers: { 'content-length': String(files[onnx].length) } }));
    await c.put(u2, new Response(new Blob([files[json] as BlobPart])));
    n++;
  }
  return n;
}

export async function deleteVoice(v: Voice) {
  const c = await caches.open(TTS_CACHE);
  for (const u of voiceUrls(v)) await c.delete(u);
}
