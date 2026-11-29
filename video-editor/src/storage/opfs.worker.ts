/// <reference lib="webworker" />
// Schreibt Dateien ins OPFS über createSyncAccessHandle (Safari ab 15.2, auch ohne createWritable).
// Unterstützt ganze Blobs und Streaming in Stücken (große Downloads ohne RAM-Spitzen).
import { writeToOpfs, deleteFromOpfs, openSyncWriter, type SyncWriter } from './opfsWorkerCore';

const sessions = new Map<number, SyncWriter>();

self.onmessage = async (e: MessageEvent) => {
  const { id, op, path, blob, sid, chunk } = e.data;
  const reply = (ok: boolean, error?: string) => (self as any).postMessage({ id, ok, error });
  try {
    if (op === 'write') await writeToOpfs(path, blob as Blob);
    else if (op === 'delete') await deleteFromOpfs(path);
    else if (op === 'open') sessions.set(sid, await openSyncWriter(path));
    else if (op === 'chunk') sessions.get(sid)!.write(new Uint8Array(chunk));
    else if (op === 'close') { await sessions.get(sid)?.close(); sessions.delete(sid); }
    else if (op === 'abort') { sessions.get(sid)?.abort(); sessions.delete(sid); }
    reply(true);
  } catch (err: any) {
    reply(false, String(err?.message || err));
  }
};
