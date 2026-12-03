// Bild-KI (CLIP, 8-bit, ≈ 150 MB): erkennt, was auf Bildern/Videos zu sehen ist → Stichwörter.
// Einmal im Download-Center laden; liegt dann im Browser-Cache, wo transformers.js sucht.
export const CLIP_ID = 'Xenova/clip-vit-base-patch32';
export const CLIP_CACHE = 'transformers-cache';
export const CLIP_FILES = ['config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'special_tokens_map.json', 'onnx/model_quantized.onnx'];
export const CLIP_MB = 152;
export const clipUrl = (f: string) => `https://huggingface.co/${CLIP_ID}/resolve/main/${f}`;

export async function clipStatus(): Promise<{ ready: boolean; bytes: number }> {
  if (!('caches' in self)) return { ready: false, bytes: 0 };
  const c = await caches.open(CLIP_CACHE);
  let bytes = 0;
  for (const f of CLIP_FILES) {
    const r = await c.match(clipUrl(f));
    if (!r) return { ready: false, bytes: 0 };
    bytes += Number(r.headers.get('content-length')) || 0;
  }
  return { ready: true, bytes };
}

export async function downloadClip(onProgress: (done: number, total: number, file: string) => void, signal?: AbortSignal) {
  const c = await caches.open(CLIP_CACHE);
  let done = 0;
  for (const f of CLIP_FILES) {
    const url = clipUrl(f);
    if (await c.match(url)) continue;
    const res = await fetch(url, { signal, credentials: 'omit' });
    if (!res.ok || !res.body) throw new Error(`${f}: HTTP ${res.status}`);
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    for (;;) { const { value, done: d } = await reader.read(); if (d) break; parts.push(value); done += value.length; onProgress(done, CLIP_MB * 1e6, f); }
    const blob = new Blob(parts as BlobPart[]);
    await c.put(url, new Response(blob, { headers: { 'content-type': f.endsWith('.json') ? 'application/json' : 'application/octet-stream', 'content-length': String(blob.size) } }));
  }
}

export async function importClipZip(file: File): Promise<number> {
  const { unzipSync } = await import('fflate');
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const c = await caches.open(CLIP_CACHE);
  let n = 0;
  for (const f of CLIP_FILES) {
    const key = Object.keys(files).find((k) => k.endsWith(f));
    if (!key) continue;
    await c.put(clipUrl(f), new Response(new Blob([files[key] as BlobPart]), { headers: { 'content-length': String(files[key].length) } }));
    n++;
  }
  return n;
}

export async function deleteClip() {
  const c = await caches.open(CLIP_CACHE);
  for (const f of CLIP_FILES) await c.delete(clipUrl(f));
}

/** Was die Bild-KI erkennen soll: englische Beschreibung → deutsches Stichwort */
export const LABELS: [string, string][] = [
  ['the open sea or ocean', 'meer'], ['waves and water', 'wellen'], ['a large cruise ship', 'schiff'], ['the deck of a ship', 'deck'],
  ['a harbor with boats', 'hafen'], ['a sandy beach', 'strand'], ['a tropical island with palm trees', 'insel'], ['a sunset or sunrise', 'sonnenuntergang'],
  ['a blue sky with clouds', 'himmel'], ['a city street with buildings', 'stadt'], ['an old town with historic buildings', 'altstadt'], ['food on a plate', 'essen'],
  ['a buffet with lots of food', 'buffet'], ['a restaurant', 'restaurant'], ['a swimming pool', 'pool'], ['people dancing at a party', 'party'],
  ['a bar with cocktails', 'bar'], ['a show on a stage', 'show'], ['the night with lights', 'nacht'], ['mountains and landscape', 'berge'],
  ['a forest or green nature', 'natur'], ['a group of people', 'menschen'], ['a selfie of a person', 'selfie'], ['a child playing', 'kinder'],
  ['an aerial drone view', 'drohne'], ['dolphins or fish in the water', 'tiere'], ['a bird', 'vogel'], ['a hotel room or cabin', 'kabine'],
  ['a car or bus or vehicle', 'fahrzeuge'], ['sports or fitness', 'sport'], ['a shopping street with shops', 'shopping'], ['a church or monument', 'sehenswürdigkeit'],
];
