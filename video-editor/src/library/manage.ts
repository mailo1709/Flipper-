// Mediathek verwalten: löschen (auch mehrere), umbenennen, Datei ersetzen – mit Prüfung, welche Projekte etwas nutzen
import { db } from '../db/db';
import type { Asset } from '../types';
import { deleteFile, writeFile } from '../storage/files';
import { saveAsset, withWords } from './assetStore';
import { getAsset, putAsset } from '../engine/assets';
import { kindOf } from './importer';
import { makeImageThumb, makeVideoThumb, probeAudio } from './thumbs';

/** In welchen Projekten werden diese Medien benutzt? → Projektname je Asset-ID */
export async function usageOf(ids: string[]): Promise<Map<string, string[]>> {
  const want = new Set(ids);
  const out = new Map<string, string[]>();
  await db.projects.each((p) => {
    const seen = new Set<string>();
    for (const c of p.data?.clips ?? []) {
      for (const id of [c.assetId, c.transitionIn?.mask]) {
        if (id && want.has(id) && !seen.has(id)) { seen.add(id); out.set(id, [...(out.get(id) ?? []), p.name]); }
      }
    }
  });
  return out;
}

/** Medien endgültig löschen (Datei, Vorschaubild, Proxy, Waveform). Paket-Zähler werden angepasst. */
export async function deleteAssets(ids: string[], onProgress?: (done: number, total: number) => void): Promise<number> {
  const rows = (await db.assets.bulkGet(ids)).filter((a): a is Asset => !!a);
  let i = 0;
  for (const a of rows) {
    for (const p of [a.path, a.thumbPath, a.proxyPath]) if (p) await deleteFile(p).catch(() => {});
    if (++i % 20 === 0) onProgress?.(i, rows.length);
  }
  const gone = rows.map((a) => a.id);
  await db.transaction('rw', db.assets, db.peaks, async () => {
    await db.assets.bulkDelete(gone);
    await db.peaks.bulkDelete(gone);
  });
  // Paket-Übersicht aktuell halten
  const packs = new Set(rows.map((a) => a.pack).filter((x): x is string => !!x));
  for (const id of packs) {
    const left = await db.assets.where('pack').equals(id).toArray();
    if (!left.length) await db.packs.delete(id);
    else await db.packs.update(id, { count: left.length, bytes: left.reduce((n, a) => n + (a.size ?? 0), 0) });
  }
  onProgress?.(rows.length, rows.length);
  return rows.length;
}

/** Umbenennen (Suche wird mit aktualisiert) */
export async function renameAsset(id: string, title: string) {
  const a = await db.assets.get(id);
  const t = title.trim();
  if (!a || !t) return false;
  const next = withWords({ ...a, title: t });
  await db.assets.update(id, { title: next.title, words: next.words, search: next.search });
  if (getAsset(id)) putAsset({ ...getAsset(id)!, title: t });
  return true;
}

/**
 * Datei ersetzen – der Eintrag (und alle Projekte, die ihn nutzen) bekommt den neuen Inhalt.
 * Die Art muss passen (Bild ↔ Bild, Video ↔ Video, Ton ↔ Ton).
 */
export async function replaceAssetFile(id: string, file: File): Promise<Asset> {
  const a = await db.assets.get(id);
  if (!a) throw new Error('Eintrag nicht gefunden');
  const kind = kindOf(file.name, file.type);
  if (!kind) throw new Error('Dieses Dateiformat wird nicht unterstützt');
  if (kind !== a.kind) throw new Error(`Bitte eine Datei derselben Art wählen (${a.kind === 'audio' ? 'Ton' : a.kind === 'video' ? 'Video' : 'Bild'})`);
  const ext = (file.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase();
  const stamp = Date.now().toString(36);
  const base = a.path.replace(/\.[^./]+$/, '').replace(/~[a-z0-9]+$/, '');
  const path = `${base}~${stamp}${ext}`;
  await writeFile(path, file);
  const next: Asset = { ...a, path, size: file.size, proxyPath: undefined, createdAt: a.createdAt };
  try {
    if (kind === 'image') {
      const t = await makeImageThumb(file);
      next.width = t.width; next.height = t.height;
      next.thumbPath = `thumbs/user/${id}~${stamp}.jpg`;
      await writeFile(next.thumbPath, t.blob);
    } else if (kind === 'video') {
      const t = await makeVideoThumb(file);
      next.width = t.width; next.height = t.height; next.duration = t.duration;
      next.thumbPath = `thumbs/user/${id}~${stamp}.jpg`;
      await writeFile(next.thumbPath, t.blob);
    } else {
      const p = await probeAudio(file);
      next.duration = p.duration; next.peaks = p.peaks; next.bpm = undefined;
    }
  } catch (e) { console.warn('Vorschau beim Ersetzen fehlgeschlagen', e); }
  for (const p of [a.path, a.thumbPath !== next.thumbPath ? a.thumbPath : undefined, a.proxyPath]) if (p && p !== path) await deleteFile(p).catch(() => {});
  if (!next.peaks) await db.peaks.delete(id);
  await saveAsset(next);
  putAsset(next);
  return next;
}
