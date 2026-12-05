// Grading-Looks: 10 eingebaute Looks mit echten Werten, eigene Looks als Datei (ex-/importieren),
// und einzelne Korrektur-Schritte vorübergehend ausschalten (Bypass).
import type { Clip, ColorGrade, Wheel } from '../types';
import { COLOR_KEYS } from './grade';

export type ColorData = Partial<Pick<Clip, (typeof COLOR_KEYS)[number]>>;

/** Punkt im Farbrad aus Farbton (Grad, 0 = Rot, 30 = Orange, 200 = Blaugrün) und Stärke 0..1 */
const wh = (hue: number, s: number, l = 0): Wheel => ({ x: +(Math.cos((hue * Math.PI) / 180) * s).toFixed(3), y: +(Math.sin((hue * Math.PI) / 180) * s).toFixed(3), l });
const adj = (exposure = 0, contrast = 1, saturation = 1, temperature = 0) => ({ exposure, contrast, saturation, temperature });

export interface Look { id: string; label: string; hint: string; swatch: [string, string]; data: ColorData }

export const LOOKS: Look[] = [
  { id: 'kino', label: 'Kino Teal & Orange', hint: 'Tiefen blaugrün, Haut warm', swatch: ['#0f4c5c', '#f08a4b'],
    data: { adjust: adj(0, 1.12, 1, 0), grade: { lift: wh(195, 0.45), gain: wh(30, 0.4), vibrance: 0.15, highlights: -0.15, curves: { m: [[0, 0.03], [0.25, 0.2], [0.75, 0.82], [1, 0.98]] } } } },
  { id: 'urlaub', label: 'Urlaub warm', hint: 'sonnig, kräftig', swatch: ['#ffb347', '#ffd56b'],
    data: { adjust: adj(0.05, 1.05, 1.1, 0.25), grade: { gain: wh(45, 0.25), vibrance: 0.3, shadows: 0.1 } } },
  { id: 'meer', label: 'Meer & Himmel', hint: 'Blau und Türkis kräftiger', swatch: ['#0077b6', '#48cae4'],
    data: { adjust: adj(0, 1.05, 1, -0.05), grade: { vibrance: 0.2, hsl: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0.35, 0], [0, 0.4, -0.1], [0, 0, 0], [0, 0, 0]] } } },
  { id: 'sunset', label: 'Sonnenuntergang', hint: 'Gold in den Lichtern, Magenta-Tiefen', swatch: ['#ff6f3c', '#a23b72'],
    data: { adjust: adj(0, 1.08, 1.05, 0.35), grade: { lift: wh(300, 0.25), gain: wh(40, 0.45), highlights: -0.2 } } },
  { id: 'film', label: 'Analog-Film', hint: 'matte Tiefen, sanfte Farben', swatch: ['#c9b28a', '#6b705c'],
    data: { adjust: adj(0, 0.95, 0.85, 0.08), grade: { lift: wh(150, 0.15), curves: { m: [[0, 0.08], [0.3, 0.3], [0.7, 0.72], [1, 0.94]] }, tint: -0.05 } } },
  { id: 'kalt', label: 'Kühl & klar', hint: 'blaues Morgenlicht', swatch: ['#a9d6e5', '#2c7da0'],
    data: { adjust: adj(0, 1.08, 0.95, -0.35), grade: { gain: wh(210, 0.2), whites: 0.1 } } },
  { id: 'sw', label: 'Schwarz-Weiß kontrastreich', hint: 'starkes S, tiefes Schwarz', swatch: ['#111111', '#eeeeee'],
    data: { adjust: adj(0, 1.25, 0, 0), grade: { blacks: 0.15, curves: { m: [[0, 0], [0.25, 0.18], [0.75, 0.85], [1, 1]] } } } },
  { id: 'pastell', label: 'Pastell hell', hint: 'luftig, wenig Kontrast', swatch: ['#ffd6e0', '#c1e1ff'],
    data: { adjust: adj(0.12, 0.85, 0.8, 0.05), grade: { shadows: 0.25, curves: { m: [[0, 0.1], [1, 1]] }, tint: 0.05 } } },
  { id: 'dramatisch', label: 'Dramatisch dunkel', hint: 'tiefe Schatten, entsättigt', swatch: ['#1b263b', '#778da9'],
    data: { adjust: adj(-0.1, 1.2, 0.75, -0.1), grade: { lift: wh(220, 0.2), highlights: -0.25, blacks: 0.1, sharpen: 0.25 } } },
  { id: 'gruen', label: 'Natur satt', hint: 'Grün und Gelb lebendig', swatch: ['#2d6a4f', '#b7e4c7'],
    data: { adjust: adj(0, 1.05, 1.05, 0.05), grade: { vibrance: 0.2, hsl: [[0, 0, 0], [0, 0, 0], [-0.1, 0.25, 0], [0.05, 0.3, -0.05], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] } } },
];

// ───────── Datei-Format für eigene Looks ─────────
export const LOOK_FILE_TYPE = 'easycut-look';
export interface LookFile { type: typeof LOOK_FILE_TYPE; version: 1; name: string; data: ColorData }

export function lookToFile(name: string, data: ColorData): string {
  const f: LookFile = { type: LOOK_FILE_TYPE, version: 1, name, data: pickColor(data) };
  return JSON.stringify(f, null, 1);
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
/** Datei lesen und prüfen; nur bekannte Farb-Felder werden übernommen. Fehler → Meldung als Text. */
export function parseLookFile(text: string): { name: string; data: ColorData } | string {
  let j: any;
  try { j = JSON.parse(text); } catch { return 'Die Datei ist kein Look (kein gültiges JSON).'; }
  const list = Array.isArray(j) ? j : [j];
  const f = list[0];
  if (!f || f.type !== LOOK_FILE_TYPE || typeof f.data !== 'object' || !f.data) return 'Die Datei ist kein easyCut-Look.';
  const data = pickColor(f.data);
  const a = data.adjust as any;
  if (a && !(num(a.exposure) && num(a.contrast) && num(a.saturation) && num(a.temperature))) return 'Der Look enthält ungültige Werte.';
  if (data.grade && typeof data.grade !== 'object') return 'Der Look enthält ungültige Werte.';
  if (!Object.keys(data).length) return 'Der Look ist leer.';
  return { name: String(f.name || 'Importierter Look').slice(0, 60), data };
}

export function pickColor(src: Partial<Clip> | ColorData): ColorData {
  const out: Record<string, unknown> = {};
  for (const k of COLOR_KEYS) if ((src as any)[k] !== undefined) out[k] = JSON.parse(JSON.stringify((src as any)[k]));
  if (out.grade) delete (out.grade as ColorGrade).bypass;
  return out as ColorData;
}

// ───────── Schritte an/aus ─────────
export const STEPS: { id: string; label: string; has: (c: Clip) => boolean }[] = [
  { id: 'basis', label: 'Grundlagen', has: (c) => !!c.adjust || ['tint', 'vibrance', 'shadows', 'highlights', 'whites', 'blacks', 'hue', 'sharpen'].some((k) => !!(c.grade as any)?.[k]) },
  { id: 'raeder', label: 'Farbräder', has: (c) => ['lift', 'gamma', 'gain', 'offset'].some((k) => { const w = (c.grade as any)?.[k]; return !!w && (w.x || w.y || w.l); }) },
  { id: 'kurven', label: 'Kurven', has: (c) => !!c.grade?.curves && Object.keys(c.grade.curves).length > 0 },
  { id: 'hsl', label: 'Einzelne Farben', has: (c) => !!c.grade?.hsl?.some((v) => v?.some((x) => x)) },
  { id: 'auswahl', label: 'Auswahl', has: (c) => !!c.grade?.qual?.on },
  { id: 'look', label: 'Filter & LUT', has: (c) => (!!c.filter && c.filter !== 'none') || !!c.lut || !!c.lut2 },
  { id: 'fenster', label: 'Bereich', has: (c) => !!c.grade?.window },
];

/** Clip so, wie er gezeichnet wird: ausgeschaltete Schritte entfernt (Einstellungen bleiben im Projekt) */
export function activeColor(c: Clip): Clip {
  const off = c.grade?.bypass;
  if (!off?.length) return c;
  const g: ColorGrade = { ...c.grade };
  delete g.bypass;
  const out: Clip = { ...c, grade: g };
  if (off.includes('basis')) { delete out.adjust; for (const k of ['tint', 'vibrance', 'shadows', 'highlights', 'whites', 'blacks', 'hue', 'sharpen'] as const) delete g[k]; }
  if (off.includes('raeder')) { delete g.lift; delete g.gamma; delete g.gain; delete g.offset; }
  if (off.includes('kurven')) delete g.curves;
  if (off.includes('hsl')) delete g.hsl;
  if (off.includes('auswahl')) delete g.qual;
  if (off.includes('look')) { delete out.filter; delete out.lut; delete out.lut2; }
  if (off.includes('fenster')) delete g.window;
  return out;
}
