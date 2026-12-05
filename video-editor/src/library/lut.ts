// 3D-LUTs (.cube): Parser, eingebaute „Looks“ (berechnet, keine Dateien) und Import eigener LUTs
import { create } from 'zustand';
import { getSetting, setSetting } from '../db/db';
import { writeFile, readFile, deleteFile } from '../storage/files';

export interface LutData { size: number; /** RGBA8, r läuft am schnellsten (wie .cube) */ data: Uint8Array }
export interface LutInfo { id: string; name: string; builtin: boolean; path?: string; group?: string; pack?: string }

/** Parst eine .cube-Datei (Adobe/Resolve-Format, nur 3D) */
export function parseCube(text: string): LutData & { title?: string } {
  let size = 0, title: string | undefined;
  let min = [0, 0, 0], max = [1, 1, 1];
  const vals: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const up = line.toUpperCase();
    if (up.startsWith('TITLE')) { title = line.replace(/^TITLE\s*/i, '').replace(/^"|"$/g, ''); continue; }
    if (up.startsWith('LUT_3D_SIZE')) { size = parseInt(line.split(/\s+/)[1], 10); continue; }
    if (up.startsWith('LUT_1D_SIZE')) throw new Error('1D-LUTs werden nicht unterstützt (nur 3D)');
    if (up.startsWith('DOMAIN_MIN')) { min = line.split(/\s+/).slice(1, 4).map(Number); continue; }
    if (up.startsWith('DOMAIN_MAX')) { max = line.split(/\s+/).slice(1, 4).map(Number); continue; }
    if (/^[A-Z_]/.test(up)) continue; // unbekanntes Schlüsselwort
    const p = line.split(/\s+/);
    if (p.length < 3) continue;
    vals.push(+p[0], +p[1], +p[2]);
  }
  if (size < 2 || size > 128) throw new Error('Keine gültige 3D-LUT (LUT_3D_SIZE fehlt)');
  if (vals.length !== size ** 3 * 3) throw new Error(`LUT unvollständig: ${vals.length / 3} statt ${size ** 3} Einträge`);
  const data = new Uint8Array(size ** 3 * 4);
  for (let i = 0; i < size ** 3; i++) {
    for (let ch = 0; ch < 3; ch++) {
      const v = (vals[i * 3 + ch] - min[ch]) / (max[ch] - min[ch] || 1);
      data[i * 4 + ch] = Math.round(Math.max(0, Math.min(1, v)) * 255);
    }
    data[i * 4 + 3] = 255;
  }
  return { size, data, title };
}

/** Erzeugt eine LUT aus einer Farbfunktion */
export function makeLut(fn: (r: number, g: number, b: number) => [number, number, number], size = 17): LutData {
  const data = new Uint8Array(size ** 3 * 4);
  let i = 0;
  for (let bz = 0; bz < size; bz++) for (let gy = 0; gy < size; gy++) for (let rx = 0; rx < size; rx++) {
    const [r, g, b] = fn(rx / (size - 1), gy / (size - 1), bz / (size - 1));
    data[i++] = Math.round(clamp(r) * 255); data[i++] = Math.round(clamp(g) * 255); data[i++] = Math.round(clamp(b) * 255); data[i++] = 255;
  }
  return { size, data };
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const s = (x: number) => x * x * (3 - 2 * x); // S-Kurve
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sat = (r: number, g: number, b: number, k: number): [number, number, number] => { const l = luma(r, g, b); return [mix(l, r, k), mix(l, g, k), mix(l, b, k)]; };

/** Eingebaute Looks (auch Basis für das LUT-Paket des Generators) */
export const BUILTIN: { id: string; name: string; fn: (r: number, g: number, b: number) => [number, number, number] }[] = [
  { id: 'teal-orange', name: 'Teal & Orange', fn: (r, g, b) => { const l = luma(r, g, b); const w = s(l); return sat(mix(r * 0.85, r * 1.1 + 0.06, w), mix(g * 1.0 + 0.04, g * 0.98, w), mix(b * 1.12 + 0.06, b * 0.8, w), 1.15); } },
  { id: 'bleach', name: 'Bleach Bypass', fn: (r, g, b) => { const l = luma(r, g, b); const [x, y, z] = sat(r, g, b, 0.45); return [mix(x, s(l), 0.35), mix(y, s(l), 0.35), mix(z, s(l), 0.35)]; } },
  { id: 'warmfilm', name: 'Warmer Film', fn: (r, g, b) => sat(s(r) * 1.06 + 0.03, s(g) * 1.0 + 0.015, s(b) * 0.86 + 0.02, 0.95) },
  { id: 'coolfilm', name: 'Kühler Film', fn: (r, g, b) => sat(s(r) * 0.9 + 0.01, s(g) * 1.0 + 0.02, s(b) * 1.08 + 0.05, 0.9) },
  { id: 'noir', name: 'Noir', fn: (r, g, b) => { const l = s(s(luma(r, g, b))); return [l, l, l * 1.02]; } },
  { id: 'sunset', name: 'Sonnenuntergang', fn: (r, g, b) => sat(r * 1.1 + 0.08, g * 0.95 + 0.03, b * 0.8 + 0.05, 1.2) },
  { id: 'matrix', name: 'Matrix', fn: (r, g, b) => { const l = s(luma(r, g, b)); return [l * 0.65, mix(l, g, 0.4) * 1.1 + 0.03, l * 0.6]; } },
  { id: 'seventies', name: '70er Jahre', fn: (r, g, b) => { const [x, y, z] = sat(r, g, b, 0.75); return [x * 0.92 + 0.08, y * 0.88 + 0.07, z * 0.72 + 0.1]; } },
  { id: 'moonlight', name: 'Mondlicht', fn: (r, g, b) => { const [x, y, z] = sat(r, g, b, 0.5); return [x * 0.75, y * 0.88 + 0.02, z * 1.05 + 0.08]; } },
  { id: 'pastel', name: 'Pastell', fn: (r, g, b) => { const [x, y, z] = sat(r, g, b, 0.7); return [x * 0.8 + 0.18, y * 0.8 + 0.17, z * 0.8 + 0.19]; } },
  { id: 'crossprocess', name: 'Cross-Process', fn: (r, g, b) => [s(r) * 1.05, Math.pow(g, 0.85), b * 0.7 + 0.12] },
  { id: 'horror', name: 'Horror (grün-kalt)', fn: (r, g, b) => { const [x, y, z] = sat(r, g, b, 0.35); return [s(x) * 0.8, s(y) * 0.95 + 0.03, s(z) * 0.85 + 0.02]; } },
];

const cache = new Map<string, LutData>();
export const useLuts = create<{ list: LutInfo[] }>(() => ({ list: BUILTIN.map((b) => ({ id: b.id, name: b.name, builtin: true })) }));

const loading = new Map<string, Promise<LutData | undefined>>();
let onLoaded: (() => void) | null = null;
/** Wird aufgerufen, wenn eine nachgeladene LUT bereit ist (Renderer zeichnet neu) */
export function onLutLoaded(fn: () => void) { onLoaded = fn; }

/** LUT-Daten, synchron. Eigene LUTs werden bei Bedarf nachgeladen (dann zunächst undefined). */
export function getLut(id: string): LutData | undefined {
  let d = cache.get(id);
  if (!d) {
    const b = BUILTIN.find((x) => x.id === id);
    if (b) { d = makeLut(b.fn); cache.set(id, d); }
    else void ensureLut(id);
  }
  return d;
}

/** Eigene LUT aus dem Speicher laden (einmal; danach im Speicher) */
export function ensureLut(id: string): Promise<LutData | undefined> {
  const have = cache.get(id);
  if (have) return Promise.resolve(have);
  let p = loading.get(id);
  if (!p) {
    const info = useLuts.getState().list.find((x) => x.id === id);
    p = (async () => {
      if (!info?.path) return undefined;
      try { const d = parseCube(await (await readFile(info.path)).text()); cache.set(id, d); onLoaded?.(); return d; }
      catch (e) { console.warn('LUT fehlt', info.name, e); return undefined; }
    })();
    loading.set(id, p);
  }
  return p;
}

/** Liste eigener LUTs laden (Dateien selbst erst bei Bedarf) */
export async function loadCustomLuts() {
  const list = await getSetting<LutInfo[]>('customLuts', []);
  useLuts.setState((st) => ({ list: [...st.list.filter((x) => x.builtin), ...list] }));
}

/** Mehrere eigene LUTs auf einmal eintragen (Generator) */
export async function addLuts(infos: LutInfo[]) {
  const have = new Set(useLuts.getState().list.map((l) => l.id));
  const custom = [...useLuts.getState().list.filter((x) => !x.builtin), ...infos.filter((i) => !have.has(i.id))];
  await setSetting('customLuts', custom);
  useLuts.setState((st) => ({ list: [...st.list.filter((x) => x.builtin), ...custom] }));
}

/** Alle LUTs eines Pakets entfernen */
export async function removeLutPack(pack: string): Promise<number> {
  const gone = useLuts.getState().list.filter((x) => x.pack === pack);
  for (const l of gone) { try { await deleteFile(l.path!); } catch { /* weg */ } cache.delete(l.id); }
  const custom = useLuts.getState().list.filter((x) => !x.builtin && x.pack !== pack);
  await setSetting('customLuts', custom);
  useLuts.setState((st) => ({ list: [...st.list.filter((x) => x.builtin), ...custom] }));
  return gone.length;
}

/** .cube-Text aus einer Farbfunktion (Gleitkomma, 33er-Raster wie in Resolve/Premiere üblich) */
export function toCube(fn: (r: number, g: number, b: number) => [number, number, number], title: string, size = 33): string {
  const lines = [`TITLE "${title.replace(/"/g, "'")}"`, `LUT_3D_SIZE ${size}`, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    const o = fn(r / (size - 1), g / (size - 1), b / (size - 1));
    lines.push(`${clamp(o[0]).toFixed(5)} ${clamp(o[1]).toFixed(5)} ${clamp(o[2]).toFixed(5)}`);
  }
  return lines.join('\n') + '\n';
}

export async function importLut(file: File): Promise<LutInfo> {
  if (!/\.cube$/i.test(file.name)) throw new Error('Bitte eine .cube-Datei wählen');
  const text = await file.text();
  const parsed = parseCube(text); // prüft vor dem Speichern
  const id = 'lut-' + Date.now().toString(36);
  const info: LutInfo = { id, name: parsed.title || file.name.replace(/\.cube$/i, ''), builtin: false, path: `luts/${id}.cube` };
  await writeFile(info.path!, new Blob([text]));
  cache.set(id, parsed);
  const custom = [...useLuts.getState().list.filter((x) => !x.builtin), info];
  await setSetting('customLuts', custom);
  useLuts.setState((st) => ({ list: [...st.list.filter((x) => x.builtin), ...custom] }));
  return info;
}

export async function removeLut(id: string) {
  const l = useLuts.getState().list.find((x) => x.id === id);
  if (!l || l.builtin) return;
  try { await deleteFile(l.path!); } catch { /* schon weg */ }
  const custom = useLuts.getState().list.filter((x) => !x.builtin && x.id !== id);
  await setSetting('customLuts', custom);
  cache.delete(id);
  useLuts.setState((st) => ({ list: [...st.list.filter((x) => x.builtin), ...custom] }));
}

/** Eigene LUT umbenennen oder einer Kategorie zuordnen */
export async function updateLut(id: string, patch: Partial<Pick<LutInfo, 'name' | 'group'>>) {
  const custom = useLuts.getState().list.filter((x) => !x.builtin).map((x) => (x.id === id ? { ...x, ...patch } : x));
  await setSetting('customLuts', custom);
  useLuts.setState((st) => ({ list: [...st.list.filter((x) => x.builtin), ...custom] }));
}
