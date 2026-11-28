/// <reference lib="webworker" />
// Schreibt Dateien ins OPFS über createSyncAccessHandle (funktioniert in Safari ab 15.2,
// auch wo createWritable() fehlt).
import { writeToOpfs, deleteFromOpfs } from './opfsWorkerCore';

self.onmessage = async (e: MessageEvent) => {
  const { id, op, path, blob } = e.data;
  try {
    if (op === 'write') {
      await writeToOpfs(path, blob as Blob);
      (self as any).postMessage({ id, ok: true });
    } else if (op === 'delete') {
      await deleteFromOpfs(path);
      (self as any).postMessage({ id, ok: true });
    }
  } catch (err: any) {
    (self as any).postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
