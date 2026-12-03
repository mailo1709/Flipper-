// Eigene Ordner für Medien: anlegen, umbenennen, löschen, Medien hinein-/herausnehmen
import { db, getSetting, setSetting } from '../db/db';
import { uid } from '../types';
import { putAsset, getAsset } from '../engine/assets';
import { toast } from '../store/uiStore';

export interface Folder { id: string; name: string }
const KEY = 'folders';
export const loadFolders = () => getSetting<Folder[]>(KEY, []);

export async function createFolder(name: string): Promise<Folder | null> {
  const n = name.trim();
  if (!n) return null;
  const f = { id: uid(), name: n };
  await setSetting(KEY, [...(await loadFolders()), f]);
  return f;
}
export async function renameFolder(id: string, name: string) {
  await setSetting(KEY, (await loadFolders()).map((f) => (f.id === id ? { ...f, name: name.trim() || f.name } : f)));
}
/** Ordner löschen – die Medien selbst bleiben erhalten */
export async function deleteFolder(id: string) {
  await setSetting(KEY, (await loadFolders()).filter((f) => f.id !== id));
  await db.assets.where('folders').equals(id).modify((a) => { a.folders = (a.folders ?? []).filter((x) => x !== id); });
}
export async function addToFolder(assetId: string, folderId: string) {
  const a = await db.assets.get(assetId);
  if (!a) return false;
  if (a.folders?.includes(folderId)) return false;
  const folders = [...(a.folders ?? []), folderId];
  await db.assets.update(assetId, { folders });
  const m = getAsset(assetId); if (m) putAsset({ ...m, folders });
  const f = (await loadFolders()).find((x) => x.id === folderId);
  toast(`In Ordner „${f?.name ?? ''}“ gelegt`, 'ok');
  return true;
}
export async function removeFromFolder(assetId: string, folderId: string) {
  const a = await db.assets.get(assetId);
  if (!a) return;
  const folders = (a.folders ?? []).filter((x) => x !== folderId);
  await db.assets.update(assetId, { folders });
  const m = getAsset(assetId); if (m) putAsset({ ...m, folders });
}
/** Alle Medien eines Ordners (alle Arten), Titel sortiert */
export async function folderKeys(folderId: string, text = ''): Promise<string[]> {
  const t = text.trim().toLowerCase();
  const rows = await db.assets.where('folders').equals(folderId).toArray();
  return rows.filter((a) => !t || a.title.toLowerCase().includes(t) || (a.words ?? []).some((w) => w.startsWith(t))).sort((a, b) => a.title.localeCompare(b.title)).map((a) => a.id);
}
