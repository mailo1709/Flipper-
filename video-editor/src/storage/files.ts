// Dateispeicher: OPFS (bevorzugt) mit IndexedDB-Fallback.
import { db } from '../db/db';

let opfsOk: boolean | null = null;
let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { res: () => void; rej: (e: any) => void }>();

export async function hasOpfs(): Promise<boolean> {
  if (opfsOk !== null) return opfsOk;
  try {
    if (!navigator.storage?.getDirectory) return (opfsOk = false);
    const root = await navigator.storage.getDirectory();
    await root.getDirectoryHandle('media', { create: true });
    opfsOk = true;
  } catch {
    opfsOk = false;
  }
  return opfsOk;
}

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./opfs.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      e.data.ok ? p.res() : p.rej(new Error(e.data.error));
    };
  }
  return worker;
}

function callWorker(msg: any): Promise<void> {
  const id = ++seq;
  return new Promise((res, rej) => {
    pending.set(id, { res, rej });
    getWorker().postMessage({ ...msg, id });
  });
}

export async function writeFile(path: string, blob: Blob): Promise<void> {
  urlCache.delete(path);
  if (await hasOpfs()) return callWorker({ op: 'write', path, blob });
  await db.blobs.put({ path, blob });
}

async function getHandle(path: string): Promise<FileSystemFileHandle> {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop()!;
  let dir = await navigator.storage.getDirectory();
  for (const p of parts) dir = await dir.getDirectoryHandle(p);
  return dir.getFileHandle(name);
}

export async function readFile(path: string): Promise<File | Blob> {
  if (await hasOpfs()) {
    try {
      return await (await getHandle(path)).getFile();
    } catch {
      /* evtl. im Fallback gespeichert */
    }
  }
  const row = await db.blobs.get(path);
  if (!row) throw new Error('Datei nicht gefunden: ' + path);
  return row.blob;
}

export async function deleteFile(path: string) {
  urlCache.delete(path);
  if (await hasOpfs()) await callWorker({ op: 'delete', path });
  await db.blobs.delete(path);
}

const urlCache = new Map<string, Promise<string>>();
/** Object-URL für eine gespeicherte Datei (gecacht) */
export function fileUrl(path: string): Promise<string> {
  let p = urlCache.get(path);
  if (!p) {
    p = readFile(path).then((b) => URL.createObjectURL(b));
    p.catch(() => urlCache.delete(path));
    urlCache.set(path, p);
  }
  return p;
}
