/// <reference lib="webworker" />
// Gemeinsame OPFS-Helfer für Worker (Import-Worker + Schreib-Worker)

// Ordner-Handles cachen: bei zehntausenden Dateien pro Paket spart das die Pfad-Auflösung ab der Wurzel
const dirCache = new Map<string, Promise<FileSystemDirectoryHandle>>();
function dirHandle(parts: string[], create: boolean): Promise<FileSystemDirectoryHandle> {
  const key = parts.join('/');
  let p = dirCache.get(key);
  if (!p) {
    p = (parts.length ? dirHandle(parts.slice(0, -1), create).then((d) => d.getDirectoryHandle(parts[parts.length - 1], { create })) : navigator.storage.getDirectory());
    p.catch(() => dirCache.delete(key));
    dirCache.set(key, p);
  }
  return p;
}

export async function getDirFor(path: string, create = true): Promise<[FileSystemDirectoryHandle, string]> {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop()!;
  return [await dirHandle(parts, create), name];
}

export interface SyncWriter { write(chunk: Uint8Array): void; close(): Promise<void>; abort(): void }

/** Öffnet einen synchronen Schreib-Handle (nur im Worker). */
export async function openSyncWriter(path: string): Promise<SyncWriter> {
  const [dir, name] = await getDirFor(path);
  const fh = await dir.getFileHandle(name, { create: true });
  const anyFh = fh as any;
  if (anyFh.createSyncAccessHandle) {
    const h = await anyFh.createSyncAccessHandle();
    // Safari 15.2–16.x: truncate/flush/close sind dort noch asynchron → immer awaiten
    await h.truncate(0);
    let pos = 0;
    return {
      write(chunk) { pos += h.write(chunk, { at: pos }); },
      async close() { await h.flush(); await h.close(); },
      abort() { try { h.close(); } catch {} dir.removeEntry(name).catch(() => {}); },
    };
  }
  // Fallback: createWritable (async, wird gepuffert)
  const w = await anyFh.createWritable();
  let p: Promise<any> = Promise.resolve();
  return {
    write(chunk) { const c = chunk.slice(); p = p.then(() => w.write(c)); },
    close() { p = p.then(() => w.close()); return p; },
    abort() { p.then(() => w.abort()).catch(() => {}); },
  };
}

export async function writeToOpfs(path: string, blob: Blob) {
  const w = await openSyncWriter(path);
  const CH = 4 * 1024 * 1024;
  try {
    for (let o = 0; o < blob.size; o += CH) {
      const buf = new Uint8Array(await blob.slice(o, o + CH).arrayBuffer());
      w.write(buf);
    }
    await w.close();
  } catch (e) {
    w.abort();
    throw e;
  }
}

export async function deleteFromOpfs(path: string) {
  try {
    const [dir, name] = await getDirFor(path, false);
    await dir.removeEntry(name);
  } catch {}
}
