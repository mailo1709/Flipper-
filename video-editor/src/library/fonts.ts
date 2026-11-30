// Eigene Schriftarten: im OPFS gespeichert, beim Start als FontFace registriert
import { create } from 'zustand';
import { getSetting, setSetting } from '../db/db';
import { writeFile, readFile, deleteFile } from '../storage/files';
import { FONTS } from '../engine/text';

export interface CustomFont { family: string; path: string; file: string }
export const useFonts = create<{ custom: CustomFont[] }>(() => ({ custom: [] }));

async function register(f: CustomFont) {
  const buf = await (await readFile(f.path)).arrayBuffer();
  const face = new FontFace(f.family, buf);
  await face.load();
  (document as any).fonts.add(face);
}

export async function loadCustomFonts() {
  const list = await getSetting<CustomFont[]>('customFonts', []);
  const ok: CustomFont[] = [];
  for (const f of list) { try { await register(f); ok.push(f); } catch (e) { console.warn('Schrift fehlt', f.family, e); } }
  useFonts.setState({ custom: ok });
}

export async function importFont(file: File): Promise<CustomFont> {
  if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) throw new Error('Nur .ttf, .otf, .woff oder .woff2');
  const family = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  const f: CustomFont = { family, file: file.name, path: `fonts/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}` };
  await writeFile(f.path, file);
  await register(f); // wirft bei ungültiger Datei
  const list = [...useFonts.getState().custom.filter((x) => x.family !== family), f];
  await setSetting('customFonts', list);
  useFonts.setState({ custom: list });
  return f;
}

export async function removeFont(family: string) {
  const f = useFonts.getState().custom.find((x) => x.family === family);
  if (f) await deleteFile(f.path).catch(() => {});
  const list = useFonts.getState().custom.filter((x) => x.family !== family);
  await setSetting('customFonts', list);
  useFonts.setState({ custom: list });
}

/** Eingebaute + eigene Schriften */
export function useAllFonts() {
  const custom = useFonts((s) => s.custom);
  return [...FONTS, ...custom.map((c) => ({ family: c.family, label: c.family + ' (eigene)' }))];
}
