// Projektpaket (.seacut = ZIP): Projekt + Metadaten aller benutzten Medien + eigene Mediendateien.
// Mediathek-Dateien aus Paketen/Downloads werden nur referenziert (sie liegen ohnehin in der Mediathek).
import { Zip, ZipPassThrough, Unzip, UnzipInflate } from 'fflate';
import { db } from '../db/db';
import { readFile, openFileWriter } from '../storage/files';
import { saveAssets } from './assetStore';
import type { Asset, Project } from '../types';
import { uid } from '../types';

const OWN = new Set(['user', 'voice']);

export async function exportProjectPackage(id: string, withAllMedia = false): Promise<File> {
  const p = await db.projects.get(id);
  if (!p) throw new Error('Projekt nicht gefunden');
  const ids = [...new Set(p.data.clips.map((c) => c.assetId).filter(Boolean) as string[])];
  const assets = (await db.assets.bulkGet(ids)).filter(Boolean) as Asset[];
  const peaks = await db.peaks.bulkGet(assets.map((a) => a.id));
  const parts: BlobPart[] = [];
  const zip = new Zip((err, chunk) => { if (err) throw err; parts.push(chunk.slice()); });
  const add = (name: string, data: Uint8Array) => { const f = new ZipPassThrough(name); zip.add(f); f.push(data, true); };
  add('project.json', new TextEncoder().encode(JSON.stringify({
    format: 'seacut-project', version: 1, exportedAt: new Date().toISOString(),
    project: p, assets, peaks: peaks.filter(Boolean),
  })));
  let missing = 0;
  for (const a of assets) {
    if (!withAllMedia && !OWN.has(a.category)) continue;
    for (const path of [a.path, a.thumbPath].filter(Boolean) as string[]) {
      try { add(path, new Uint8Array(await (await readFile(path)).arrayBuffer())); } catch { missing++; }
    }
  }
  zip.end();
  const safe = p.name.replace(/[^\wäöüÄÖÜß -]+/g, '').trim() || 'projekt';
  return new File(parts, `${safe}.seacut`, { type: 'application/zip' });
}

/** Importiert ein Projektpaket als NEUES Projekt (nichts wird überschrieben) */
export async function importProjectPackage(file: File, onProgress?: (s: string) => void): Promise<Project> {
  let json = '';
  let files = 0;
  const dec = new TextDecoder();
  let chain: Promise<void> = Promise.resolve();
  const uz = new Unzip();
  uz.register(UnzipInflate);
  uz.onfile = (f) => {
    if (f.name === 'project.json') { f.ondata = (e, d, fin) => { if (e) throw e; json += dec.decode(d, { stream: !fin }); }; f.start(); return; }
    if (!/^(media|thumbs)\//.test(f.name)) return;
    const wp = openFileWriter(f.name);
    f.ondata = (e, d, fin) => {
      if (e) throw e;
      const copy = d.slice();
      chain = chain.then(async () => { const w = await wp; await w.write(copy); if (fin) { await w.close(); files++; } });
    };
    f.start();
  };
  const reader = (file.stream() as ReadableStream<Uint8Array>).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) { uz.push(new Uint8Array(0), true); break; }
    for (let o = 0; o < value.length; o += 65536) uz.push(value.subarray(o, o + 65536));
    await chain;
    onProgress?.(`Importiere … ${files} Dateien`);
  }
  await chain;
  const j = JSON.parse(json || '{}');
  if (j.format !== 'seacut-project') throw new Error('Keine easyCut-Projektdatei');
  const peaks = new Map<string, number[]>((j.peaks || []).map((x: any) => [x.id, x.peaks]));
  // Nur fehlende Mediathek-Einträge ergänzen
  const incoming: Asset[] = j.assets || [];
  const existing = await db.assets.bulkGet(incoming.map((a) => a.id));
  await saveAssets(incoming.filter((_, i) => !existing[i]).map((a) => ({ ...a, peaks: peaks.get(a.id) })));
  const p: Project = { ...j.project, id: uid(), name: j.project.name + ' (Import)', createdAt: Date.now(), updatedAt: Date.now(), archived: false };
  await db.projects.put(p);
  return p;
}
