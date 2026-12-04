// Creator Memory: merkt sich (nur auf diesem Gerät), welche Stile du nutzt, und schlägt sie vor. Abschaltbar, einzeln löschbar.
import type { Project } from '../types';
import { db } from '../db/db';
import { getAsset } from '../engine/assets';
import { statsOf, merge, empty, type Category, type Stats } from '../ai/memory';

const SETTINGS = '_settings';
type Settings = { enabled: boolean; removed: Partial<Record<Category, string[]>> };

export async function memorySettings(): Promise<Settings> {
  const r = await db.memory.get(SETTINGS);
  return { enabled: r?.enabled ?? true, removed: (r?.removed as Settings['removed']) ?? {} };
}
async function saveSettings(s: Settings) { await db.memory.put({ id: SETTINGS, enabled: s.enabled, removed: s.removed, at: Date.now() }); }

export async function setMemoryEnabled(on: boolean) { await saveSettings({ ...(await memorySettings()), enabled: on }); }

/** Ein Projekt „lernen“ (ersetzt den früheren Stand dieses Projekts, zählt also nichts doppelt) */
export async function rememberProject(p: Project) {
  const s = await memorySettings();
  if (!s.enabled || !p.data?.clips?.length) return;
  await db.memory.put({ id: p.id, stats: statsOf(p.data, (id) => getAsset(id)?.sub), at: Date.now() });
}

/** Alle gespeicherten Projekte einmal durchgehen (z. B. beim ersten Einschalten) */
export async function learnAllProjects(): Promise<number> {
  const ps = await db.projects.toArray();
  for (const p of ps) await rememberProject(p);
  return ps.length;
}

export async function myStyle(): Promise<{ stats: Stats; projects: number; enabled: boolean }> {
  const s = await memorySettings();
  const rows = (await db.memory.toArray()).filter((r) => r.id !== SETTINGS && r.stats);
  return { stats: rows.length ? merge(rows.map((r) => r.stats!), s.removed) : empty(), projects: rows.length, enabled: s.enabled };
}

/** Einen Eintrag vergessen (bleibt auch beim weiteren Lernen vergessen) */
export async function forget(cat: Category, key: string) {
  const s = await memorySettings();
  await saveSettings({ ...s, removed: { ...s.removed, [cat]: [...(s.removed[cat] ?? []), key] } });
}

/** Alles löschen: gelernte Daten und Vergessen-Liste */
export async function wipeMemory() {
  const s = await memorySettings();
  await db.memory.clear();
  await saveSettings({ enabled: s.enabled, removed: {} });
}
