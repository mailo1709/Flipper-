/// <reference lib="webworker" />
// Entpackt ZIP-Pakete streamend (fflate) direkt ins OPFS – auch 2-GB-Pakete,
// ohne alles in den Arbeitsspeicher zu laden. Erzeugt fehlende Bild-Thumbnails.
import { Unzip, UnzipInflate } from 'fflate';
import { openSyncWriter, type SyncWriter } from '../storage/opfsWorkerCore';

const MEDIA_RE = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|aif|aiff|caf|webm|mp4|mov|m4v|3gp|jpg|jpeg|png|webp|gif|avif|heic|heif|bmp)$/i;

interface Written { name: string; path: string; size: number }

self.onmessage = async (e: MessageEvent) => {
  const { file, packId, makeThumbs } = e.data as { file: File; packId: string; makeThumbs: boolean };
  const post = (m: any) => (self as any).postMessage(m);
  try {
    const written: Written[] = [];
    let libraryJson = '';
    const total = file.size;
    let readBytes = 0;
    let lastPost = 0;
    const pendingDone: Promise<any>[] = [];

    const unzip = new Unzip();
    unzip.register(UnzipInflate);
    unzip.onfile = (f) => {
      const name = f.name;
      if (name.endsWith('/') || name.includes('__MACOSX') || /(^|\/)\./.test(name)) return;
      if (/(^|\/)library\.json$/i.test(name)) {
        const dec = new TextDecoder();
        f.ondata = (err, chunk, final) => {
          if (err) throw err;
          libraryJson += dec.decode(chunk, { stream: !final });
        };
        f.start();
        return;
      }
      if (!MEDIA_RE.test(name)) return;
      const path = `media/${packId}/${name}`;
      let writer: SyncWriter | null = null;
      let size = 0;
      const queue: Uint8Array[] = [];
      let finalSeen = false;
      // Handle-Erzeugung ist async; bis dahin puffern
      const ready = openSyncWriter(path).then((w) => {
        writer = w;
        for (const c of queue) w.write(c);
        queue.length = 0;
        if (finalSeen) { written.push({ name, path, size }); return w.close(); }
      });
      pendingDone.push(ready);
      f.ondata = (err, chunk, final) => {
        if (err) throw err;
        size += chunk.length;
        if (writer) {
          writer.write(chunk);
          if (final) { written.push({ name, path, size }); pendingDone.push(writer.close()); }
        } else {
          queue.push(chunk.slice());
          if (final) finalSeen = true;
        }
      };
      f.start();
    };

    const reader = (file.stream() as ReadableStream<Uint8Array>).getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) { unzip.push(new Uint8Array(0), true); break; }
      readBytes += value.length;
      // Große Blöcke stückeln, damit Puffer klein bleiben
      // Kleine Blöcke: fflate verarbeitet alle Dateien eines Blocks rekursiv – bei hunderten
      // winzigen Dateien (Thumbnails) pro MB liefe sonst der (im Worker kleinere) Stack über
      const STEP = 1 << 16;
      for (let o = 0; o < value.length; o += STEP) unzip.push(value.subarray(o, Math.min(value.length, o + STEP)));
      // Auf ausstehende Handle-Öffnungen warten (Backpressure)
      if (pendingDone.length > 8) { await Promise.all(pendingDone); pendingDone.length = 0; }
      const now = Date.now();
      if (now - lastPost > 200) { lastPost = now; post({ type: 'progress', phase: 'unzip', done: readBytes, total }); }
    }
    await Promise.all(pendingDone);

    // Thumbnails für Bilder ohne mitgelieferte Vorschau
    const thumbs: Record<string, { thumb: string; width: number; height: number }> = {};
    let lib: any = null;
    try { lib = libraryJson ? JSON.parse(libraryJson) : null; } catch { lib = null; }
    if (makeThumbs && typeof OffscreenCanvas !== 'undefined') {
      const haveThumb = new Set<string>();
      if (lib?.items) for (const it of lib.items) if (it.thumb) haveThumb.add(it.file);
      const imgs = written.filter((w) => /\.(jpe?g|png|webp|gif|avif)$/i.test(w.name) && !/(^|\/)thumbs\//.test(w.name) && !haveThumb.has(w.name));
      const root = await navigator.storage.getDirectory();
      let i = 0;
      for (const w of imgs) {
        i++;
        try {
          const parts = w.path.split('/');
          const fname = parts.pop()!;
          let dir = root;
          for (const p of parts) dir = await dir.getDirectoryHandle(p);
          const blob = await (await dir.getFileHandle(fname)).getFile();
          const bmp = await createImageBitmap(blob);
          const s = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
          const cv = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * s)), Math.max(1, Math.round(bmp.height * s)));
          cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
          const out = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
          const tpath = `thumbs/${packId}/${w.name.replace(/\.[^.]+$/, '')}.jpg`;
          const tw = await openSyncWriter(tpath);
          tw.write(new Uint8Array(await out.arrayBuffer()));
          await tw.close();
          thumbs[w.name] = { thumb: tpath, width: bmp.width, height: bmp.height };
          bmp.close();
        } catch {}
        if (i % 10 === 0) post({ type: 'progress', phase: 'thumbs', done: i, total: imgs.length });
      }
    }
    post({ type: 'done', written, libraryJson, thumbs });
  } catch (err: any) {
    post({ type: 'error', error: String(err?.message || err) });
  }
};
